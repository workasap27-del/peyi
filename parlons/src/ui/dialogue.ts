// Panneau de conversation : choix de situation, échange avec le personnage, aides.
import { postChat } from '../api'
import { IS_ARTIFACT } from '../runtime'
import { HELP_POLICY, TARGET_LANGUAGES, type LearnerProfile } from '../content/languages'
import { PERSONAS } from '../content/settings'
import { freeSituationId, getSituation, isFreeSituation, situationsFor, type Situation } from '../content/situations'
import type { NpcRole, PlaceId } from '../content/world'
import type { AssistKind, ChatRequest, HistoryLine, NpcTurn, Suggestion, VocabItem } from '../shared/protocol'
import { listen, pronunciationScore, speak, speechSupport, stopSpeaking, type ListenHandle } from '../speech'
import { addVocab, saveProgress, type CorrectionEntry, type Preferences, type Progress } from '../state'
import type { Game, NpcRuntime } from '../world/game'
import { clear, h, modal, toast } from './dom'

export interface Conversation {
  npc: NpcRole
  situationId: string
  history: HistoryLine[]
  completed: Set<string>
  corrections: CorrectionEntry[]
  vocab: VocabItem[]
  suggestions: Suggestion[]
  finished: boolean
}

export interface DialogueContext {
  profile: LearnerProfile
  prefs: Preferences
  progress: Progress
  game: Game
  onQuestChange(): void
}

export class DialogueUI {
  readonly el: HTMLDivElement
  private convs = new Map<string, Conversation>()
  private current: Conversation | null = null
  private npc: NpcRuntime | null = null
  private busy = false
  private listening: ListenHandle | null = null
  private abort: AbortController | null = null
  /** Situation suivie dans le HUD (la dernière commencée et non terminée). */
  activeQuest: Conversation | null = null

  // éléments de la vue conversation
  private log!: HTMLDivElement
  private objectivesEl!: HTMLUListElement
  private suggestionsEl!: HTMLDivElement
  private input!: HTMLInputElement
  private micBtn!: HTMLButtonElement
  private sendBtn!: HTMLButtonElement

  constructor(host: HTMLElement, private ctx: DialogueContext) {
    this.el = h('div', { class: 'dialogue hidden', role: 'dialog', 'aria-label': 'Conversation' })
    host.append(this.el)
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && this.npc && !document.querySelector('.modal-overlay')) this.close()
    })
  }

  get isOpen(): boolean {
    return this.npc !== null
  }

  private get speechLang(): string {
    return TARGET_LANGUAGES[this.ctx.profile.targetLang].speechCode
  }

  private key(npc: NpcRole, situationId: string) {
    return `${npc}|${situationId}`
  }

  // -------------------------------------------------------------------------
  open(npc: NpcRuntime) {
    this.npc = npc
    this.ctx.game.beginTalk(npc)
    this.el.classList.remove('hidden')
    // Reprendre directement une situation en cours avec ce personnage.
    const ongoing = [...this.convs.values()].find((c) => c.npc === npc.role && !c.finished && c.history.length > 0 && !isFreeSituation(c.situationId))
    if (ongoing) this.startConversation(ongoing.situationId)
    else this.renderChooser()
  }

  close() {
    if (!this.npc) return
    this.abort?.abort()
    this.listening?.stop()
    stopSpeaking()
    this.ctx.game.endTalk()
    this.npc = null
    this.current = null
    this.busy = false
    this.el.classList.add('hidden')
    clear(this.el)
    this.ctx.onQuestChange()
  }

  private header(title: string, sub: string, back?: () => void): HTMLElement {
    const persona = PERSONAS[this.npc!.role]
    return h(
      'div',
      { class: 'dlg-head' },
      back ? h('button', { class: 'icon-btn', 'aria-label': 'Retour', onclick: back as EventListener }, '←') : null,
      h('div', { class: 'dlg-title' }, h('strong', {}, `${this.npc!.name} · ${persona.roleLabelFr}`), h('span', {}, title || sub)),
      h('button', { class: 'icon-btn', 'aria-label': 'Fermer la conversation (Échap)', onclick: (() => this.close()) as EventListener }, '✕'),
    )
  }

  private renderChooser() {
    const npc = this.npc!
    const { profile, level } = this.ctx.profile
    const list = situationsFor(npc.role, profile, level)
    const done = this.ctx.progress.completed
    clear(this.el)
    this.el.append(
      this.header('', 'Que veux-tu faire ?'),
      h(
        'div',
        { class: 'chooser' },
        h('p', { class: 'muted' }, 'Choisis une situation, ou parle librement : tu peux changer à tout moment.'),
        ...list.map(({ situation, recommended, tooHard }) =>
          h(
            'button',
            { class: `situation${recommended ? ' rec' : ''}`, onclick: (() => this.startConversation(situation.id)) as EventListener },
            h('div', { class: 'sit-top' },
              h('strong', {}, situation.title),
              h('span', { class: 'badges' },
                recommended ? h('span', { class: 'badge rec' }, 'Pour toi') : null,
                tooHard ? h('span', { class: 'badge warn' }, `Niveau ${situation.minLevel}+`) : h('span', { class: 'badge' }, situation.minLevel),
                done[this.doneKey(situation.id)] ? h('span', { class: 'badge ok' }, '✓ réussie') : null)),
            h('span', { class: 'sit-brief' }, situation.brief),
          ),
        ),
        h(
          'button',
          { class: 'situation free', onclick: (() => this.startConversation(freeSituationId(npc.role))) as EventListener },
          h('strong', {}, '💬 Discussion libre'),
          h('span', { class: 'sit-brief' }, 'Pas d’objectif : parle de ce que tu veux, le personnage réagit à ce que tu dis.'),
        ),
      ),
    )
  }

  private doneKey(situationId: string) {
    return `${this.ctx.profile.targetLang}:${situationId}`
  }

  // -------------------------------------------------------------------------
  private startConversation(situationId: string) {
    const npc = this.npc!
    const k = this.key(npc.role, situationId)
    let conv = this.convs.get(k)
    if (!conv || conv.finished) {
      conv = { npc: npc.role, situationId, history: [], completed: new Set(), corrections: [], vocab: [], suggestions: [], finished: false }
      this.convs.set(k, conv)
    }
    this.current = conv
    const situation = getSituation(situationId)
    if (situation) {
      this.activeQuest = conv
      this.ctx.onQuestChange()
    }
    this.renderConversation(situation)
    if (conv.history.length === 0) void this.request({ mode: 'open' })
    else {
      for (const line of conv.history) {
        if (line.speaker === 'npc') this.appendNpc({ reply: line.text } as NpcTurn, false)
        else this.appendLearner(line.text)
      }
      this.renderSuggestions(conv.suggestions)
    }
  }

  private renderConversation(situation: Situation | undefined) {
    const policy = HELP_POLICY[this.ctx.profile.level]
    clear(this.el)
    this.objectivesEl = h('ul', { class: 'objectives' })
    this.log = h('div', { class: 'log', 'aria-live': 'polite' })
    this.suggestionsEl = h('div', { class: 'suggestions' })
    this.input = h('input', {
      type: 'text', maxlength: 500, enterkeyhint: 'send', autocomplete: 'off',
      placeholder: `Réponds en ${TARGET_LANGUAGES[this.ctx.profile.targetLang].native}…`,
      'aria-label': 'Ta réponse',
    })
    this.input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.isComposing) {
        e.preventDefault()
        this.send()
      }
    })
    this.micBtn = h('button', { class: 'icon-btn mic', 'aria-label': 'Parler (micro)', title: speechSupport.stt ? 'Parler' : 'Reconnaissance vocale non disponible dans ce navigateur' }, '🎤')
    if (!speechSupport.stt) this.micBtn.disabled = true
    this.micBtn.addEventListener('click', () => this.toggleMic())
    this.sendBtn = h('button', { class: 'primary send', 'aria-label': 'Envoyer' }, '➤')
    this.sendBtn.addEventListener('click', () => this.send())

    const parts: Node[] = []
    parts.push(
      this.header(situation?.title ?? 'Discussion libre', '', () => {
        this.abort?.abort()
        stopSpeaking()
        this.busy = false
        this.renderChooser()
      }),
    )
    if (situation) parts.push(h('details', { class: 'brief', open: this.current!.history.length === 0 }, h('summary', {}, 'Objectifs'), h('p', {}, situation.brief), this.objectivesEl))
    parts.push(
      this.log,
      this.suggestionsEl,
      h('div', { class: 'composer' }, this.micBtn, this.input, this.sendBtn),
      h('div', { class: 'help-hint muted' }, policy.correctionMode === 'end' ? 'Les corrections t’attendent à la fin de la situation.' : 'Sous chaque réplique : écouter, traduire, simplifier, expliquer.'),
    )
    this.el.append(...parts)
    this.renderObjectives()
    if (!window.matchMedia('(pointer: coarse)').matches) setTimeout(() => this.input.focus(), 50)
  }

  private renderObjectives() {
    const conv = this.current
    const s = conv && getSituation(conv.situationId)
    if (!s || !this.objectivesEl) return
    this.objectivesEl.replaceChildren(
      ...s.objectives.map((o) =>
        h('li', { class: conv.completed.has(o.id) ? 'done' : '' }, h('span', { class: 'check' }, conv.completed.has(o.id) ? '✓' : o.kind === 'reach' ? '📍' : '○'), o.label),
      ),
    )
  }

  // -------------------------------------------------------------------------
  private send(text?: string) {
    const msg = (text ?? this.input.value).trim()
    if (!msg || this.busy || !this.current) return
    this.input.value = ''
    const bubble = this.appendLearner(msg)
    void this.request({ mode: 'turn', message: msg }, bubble)
  }

  private baseRequest(): Omit<ChatRequest, 'mode'> {
    const c = this.current!
    return { learner: this.ctx.profile, npc: c.npc, situationId: c.situationId, history: c.history.slice(-30), completed: [...c.completed] }
  }

  private async request(partial: Pick<ChatRequest, 'mode' | 'message'>, learnerBubble?: HTMLElement) {
    const conv = this.current!
    this.busy = true
    this.setComposerEnabled(false)
    const typing = h('div', { class: 'msg npc typing' }, h('span', {}, '•'), h('span', {}, '•'), h('span', {}, '•'))
    this.log.append(typing)
    this.scroll()
    this.ctx.game.npcSpeaking(false, 'thinking')
    this.abort = new AbortController()
    const req: ChatRequest = { ...this.baseRequest(), ...partial }
    try {
      const res = await postChat(req, this.abort.signal)
      typing.remove()
      if (this.current !== conv) return
      if (!res.ok) {
        this.appendSystem(res.message, res.error === 'no_api_key')
        return
      }
      if (res.kind !== 'turn') return
      const turn = res.turn
      if (partial.message) conv.history.push({ speaker: 'learner', text: partial.message })
      conv.history.push({ speaker: 'npc', text: turn.reply })
      this.applyTurn(conv, turn, partial.message, learnerBubble)
    } catch {
      typing.remove()
    } finally {
      if (this.current === conv) {
        this.busy = false
        this.setComposerEnabled(true)
      }
    }
  }

  private applyTurn(conv: Conversation, turn: NpcTurn, said: string | undefined, learnerBubble?: HTMLElement) {
    const policy = HELP_POLICY[this.ctx.profile.level]
    // Correction discrète sur la bulle du joueur
    if (said && turn.feedback.has_issue) {
      conv.corrections.push({ said, corrected: turn.feedback.corrected, explanation: turn.feedback.explanation, lang: this.ctx.profile.targetLang, at: Date.now() })
      if (learnerBubble && policy.correctionMode !== 'end') this.attachFeedback(learnerBubble, turn)
    }
    this.appendNpc(turn, true)
    // Une fois l'échange lancé, on replie la consigne pour laisser la place au dialogue.
    if (said) this.el.querySelector<HTMLDetailsElement>('details.brief')?.removeAttribute('open')
    // Objectifs
    const newly = turn.objectives_completed.filter((id) => !conv.completed.has(id))
    for (const id of newly) conv.completed.add(id)
    if (newly.length) {
      const s = getSituation(conv.situationId)
      for (const id of newly) toast(`✓ ${s?.objectives.find((o) => o.id === id)?.label ?? id}`, 'success')
      this.renderObjectives()
      this.ctx.onQuestChange()
    }
    conv.vocab.push(...turn.vocabulary)
    addVocab(this.ctx.progress, turn.vocabulary, this.ctx.profile.targetLang)
    saveProgress(this.ctx.progress)
    conv.suggestions = turn.suggestions
    this.renderSuggestions(turn.suggestions)
    // Voix du personnage
    this.ctx.game.npcSpeaking(true, turn.mood)
    this.ctx.game.showVrLine(turn.reply, this.ctx.prefs.autoTranslate ? turn.reply_translation : '')
    if (this.ctx.prefs.voiceReplies) {
      void speak(turn.reply, this.speechLang, { rate: policy.ttsRate, gender: PERSONAS[conv.npc].gender }).then(() => this.ctx.game.npcSpeaking(false))
    } else setTimeout(() => this.ctx.game.npcSpeaking(false), 1500)
    this.checkFinished(conv)
  }

  /** Appelé par le jeu quand le joueur entre dans un lieu. */
  placeEntered(place: PlaceId) {
    for (const conv of this.convs.values()) {
      if (conv.finished) continue
      const s = getSituation(conv.situationId)
      if (!s) continue
      for (const o of s.objectives) {
        if (o.kind !== 'reach' || o.place !== place || conv.completed.has(o.id)) continue
        // On n'accepte l'arrivée que si on a d'abord demandé le chemin.
        const talkDone = s.objectives.filter((x) => x.kind === 'talk').every((x) => conv.completed.has(x.id))
        if (!talkDone && conv.history.length < 2) continue
        conv.completed.add(o.id)
        toast(`📍 ${o.label} — bien joué !`, 'success')
        if (this.current === conv) this.renderObjectives()
        this.ctx.onQuestChange()
        this.checkFinished(conv)
      }
    }
  }

  private checkFinished(conv: Conversation) {
    const s = getSituation(conv.situationId)
    if (!s || conv.finished) return
    if (!s.objectives.every((o) => conv.completed.has(o.id))) return
    conv.finished = true
    const key = this.doneKey(s.id)
    const first = !this.ctx.progress.completed[key]
    this.ctx.progress.completed[key] = (this.ctx.progress.completed[key] ?? 0) + 1
    const xp = (first ? 100 : 40) + Math.max(0, 30 - conv.corrections.filter((c) => c.explanation).length * 5)
    this.ctx.progress.xp += xp
    this.ctx.progress.corrections.push(...conv.corrections)
    saveProgress(this.ctx.progress)
    if (this.activeQuest === conv) this.activeQuest = null
    this.ctx.onQuestChange()
    setTimeout(() => this.showDebrief(s, conv, xp), 1200)
  }

  private showDebrief(s: Situation, conv: Conversation, xp: number) {
    const body = h(
      'div',
      { class: 'debrief' } as Record<string, string>,
      h('p', { class: 'big-ok' }, `🎉 Situation réussie · +${xp} XP`),
      h('h3', {}, 'Ce que tu peux améliorer'),
      conv.corrections.length
        ? h('ul', { class: 'corrections' }, ...conv.corrections.map((c) => h('li', {}, h('s', {}, c.said), h('br'), h('strong', {}, c.corrected), h('br'), h('span', { class: 'muted' }, c.explanation))))
        : h('p', {}, 'Aucune erreur notable relevée. Essaie la situation au niveau au-dessus !'),
      conv.vocab.length ? h('h3', {}, 'Mots rencontrés (ajoutés au carnet)') : null,
      conv.vocab.length ? h('ul', { class: 'vocab' }, ...conv.vocab.map((v) => h('li', {}, h('strong', {}, v.term), ` — ${v.meaning}`))) : null,
    )
    modal(s.title, body)
  }

  // -------------------------------------------------------------------------
  private appendLearner(text: string): HTMLElement {
    const el = h('div', { class: 'msg learner' }, h('div', { class: 'text' }, text))
    this.log.append(el)
    this.scroll()
    return el
  }

  private attachFeedback(bubble: HTMLElement, turn: NpcTurn) {
    const fb = turn.feedback
    const detail = h('div', { class: 'fb-detail hidden' }, h('strong', {}, fb.corrected), h('span', {}, fb.explanation),
      h('button', { class: 'link', onclick: (() => this.practice(fb.corrected)) as EventListener }, '🎯 S’entraîner à le dire'))
    const dot = h('button', { class: `fb-dot ${fb.severity}`, title: 'Suggestion de correction', 'aria-label': 'Voir la suggestion de correction' }, '💡')
    dot.addEventListener('click', () => detail.classList.toggle('hidden'))
    bubble.append(dot, detail)
  }

  private appendNpc(turn: NpcTurn, fresh: boolean) {
    const auto = this.ctx.prefs.autoTranslate
    const translation = h('div', { class: `translation${auto && turn.reply_translation ? '' : ' hidden'}` }, turn.reply_translation ?? '')
    const assistBox = h('div', { class: 'assist hidden' })
    const textEl = h('div', { class: 'text' }, turn.reply)
    const actions = h(
      'div',
      { class: 'actions' },
      speechSupport.tts ? this.action('🔊', 'Réécouter', () => speak(turn.reply, this.speechLang, { rate: HELP_POLICY[this.ctx.profile.level].ttsRate, gender: PERSONAS[this.current!.npc].gender })) : null,
      speechSupport.tts ? this.action('🐢', 'Écouter lentement', () => speak(turn.reply, this.speechLang, { rate: 0.6, gender: PERSONAS[this.current!.npc].gender })) : null,
      turn.reply_translation ? this.action('🌐', 'Traduire', () => translation.classList.toggle('hidden')) : this.action('🌐', 'Traduire', () => this.assist('explain', turn.reply, assistBox)),
      this.action('↺', 'Plus simple', () => this.assist('rephrase', turn.reply, assistBox)),
      this.action('?', 'Expliquer', () => this.assist('explain', turn.reply, assistBox)),
    )
    const vocab = fresh && turn.vocabulary?.length
      ? h('div', { class: 'vocab-chips' }, ...turn.vocabulary.map((v) => h('span', { class: 'chip', title: v.meaning }, `📘 ${v.term} — ${v.meaning}`)))
      : null
    const el = h('div', { class: 'msg npc' }, textEl, translation, vocab, actions, assistBox)
    this.log.append(el)
    this.scroll()
  }

  private action(icon: string, label: string, fn: () => unknown): HTMLButtonElement {
    const b = h('button', { class: 'act', title: label, 'aria-label': label }, icon)
    b.addEventListener('click', (e) => {
      e.stopPropagation()
      void fn()
    })
    return b
  }

  private async assist(kind: AssistKind, text: string, box: HTMLElement) {
    if (!this.current) return
    box.classList.remove('hidden')
    box.replaceChildren(h('span', { class: 'muted' }, kind === 'rephrase' ? 'Je reformule…' : 'J’explique…'))
    const res = await postChat({ ...this.baseRequest(), mode: 'assist', assist: { kind, text } }).catch(() => null)
    if (!res || !res.ok || res.kind !== 'assist') {
      box.replaceChildren(h('span', { class: 'muted' }, res && !res.ok ? res.message : 'Aide indisponible.'))
      return
    }
    const a = res.assist
    const parts: Node[] = []
    if (kind === 'rephrase') parts.push(h('div', { class: 'text' }, a.text))
    if (a.translation) parts.push(h('div', { class: 'translation' }, a.translation))
    if (a.explanation) parts.push(h('div', { class: 'explanation' }, a.explanation))
    if (kind === 'rephrase' && speechSupport.tts) parts.push(this.action('🔊', 'Écouter', () => speak(a.text, this.speechLang, { rate: 0.8, gender: PERSONAS[this.current!.npc].gender })))
    box.replaceChildren(...parts)
    this.scroll()
  }

  private renderSuggestions(list: Suggestion[]) {
    const show = this.ctx.prefs.showSuggestions
    const chips = list.map((s) => {
      const chip = h('div', { class: 'sugg' })
      const use = h('button', { class: 'sugg-text', title: s.translation }, s.text, h('small', {}, s.translation))
      use.addEventListener('click', () => {
        this.input.value = s.text
        this.input.focus()
      })
      chip.append(use)
      if (speechSupport.stt) chip.append(this.action('🎯', 'S’entraîner à le prononcer', () => this.practice(s.text)))
      return chip
    })
    if (!list.length) {
      this.suggestionsEl.replaceChildren()
      return
    }
    if (show) this.suggestionsEl.replaceChildren(...chips)
    else {
      const btn = h('button', { class: 'link' }, '💡 Besoin d’idées ?')
      btn.addEventListener('click', () => this.suggestionsEl.replaceChildren(...chips))
      this.suggestionsEl.replaceChildren(btn)
    }
  }

  // -------------------------------------------------------------------------
  private toggleMic() {
    if (this.listening) {
      this.listening.stop()
      return
    }
    if (this.busy) return
    stopSpeaking()
    this.micBtn.classList.add('on')
    this.input.placeholder = 'Je t’écoute…'
    this.listening = listen(this.speechLang, {
      onPartial: (t) => (this.input.value = t),
      onFinal: (t) => {
        this.input.value = t
        if (t) this.send(t)
      },
      onError: (err) => {
        if (err === 'not-allowed') toast('Micro refusé : autorise-le dans ton navigateur.', 'warn')
        else if (err !== 'no-speech' && err !== 'aborted') toast('La reconnaissance vocale a échoué. Réessaie ou écris.', 'warn')
      },
      onEnd: () => {
        this.listening = null
        this.micBtn.classList.remove('on')
        this.input.placeholder = `Réponds en ${TARGET_LANGUAGES[this.ctx.profile.targetLang].native}…`
      },
    })
    if (!this.listening) {
      this.micBtn.classList.remove('on')
      toast('Reconnaissance vocale indisponible ici. Essaie Chrome, Edge ou Safari.', 'warn')
    }
  }

  /** Entraînement de prononciation : écouter le modèle, le répéter, voir les mots reconnus. */
  private practice(target: string) {
    const lang = this.speechLang
    const result = h('div', { class: 'pron-result' }, h('p', { class: 'muted' }, 'Écoute, puis appuie sur « Je répète ».'))
    const listenBtn = h('button', { class: 'secondary' }, '🔊 Écouter')
    listenBtn.addEventListener('click', () => speak(target, lang, { rate: 0.8 }))
    const repeatBtn = h('button', { class: 'primary' }, '🎤 Je répète')
    repeatBtn.addEventListener('click', () => {
      repeatBtn.disabled = true
      result.replaceChildren(h('p', { class: 'muted' }, 'Je t’écoute…'))
      const handle = listen(lang, {
        onFinal: (heard) => {
          const r = pronunciationScore(target, heard)
          result.replaceChildren(
            h('p', { class: 'score' }, `${r.score} %`),
            h('p', { class: 'words' }, ...r.words.map((w) => h('span', { class: w.ok ? 'ok' : 'ko' }, `${w.word} `))),
            h('p', { class: 'muted' }, `Compris : « ${heard} »`),
            h('p', { class: 'fine' }, 'Score indicatif, basé sur ce que la reconnaissance vocale a compris : les mots en rouge sont à retravailler.'),
          )
        },
        onError: () => result.replaceChildren(h('p', { class: 'muted' }, 'Je n’ai rien entendu. Réessaie.')),
        onEnd: () => (repeatBtn.disabled = false),
      })
      if (!handle) {
        repeatBtn.disabled = false
        result.replaceChildren(h('p', { class: 'muted' }, 'Reconnaissance vocale indisponible dans ce navigateur.'))
      }
    })
    void speak(target, lang, { rate: 0.8 })
    modal('Prononciation', h('div', { class: 'practice' }, h('p', { class: 'target' }, target), h('div', { class: 'row' }, listenBtn, repeatBtn), result))
  }

  private appendSystem(text: string, setup = false) {
    const el = h('div', { class: 'msg system' }, text)
    if (setup && !IS_ARTIFACT) el.append(h('div', { class: 'fine' }, 'Le monde reste explorable. Pour activer les conversations, voir le README (clé ANTHROPIC_API_KEY côté serveur).'))
    this.log.append(el)
    this.scroll()
  }

  private setComposerEnabled(on: boolean) {
    this.input.disabled = !on
    this.sendBtn.disabled = !on
    if (on && !window.matchMedia('(pointer: coarse)').matches) this.input.focus()
  }

  private scroll() {
    requestAnimationFrame(() => (this.log.scrollTop = this.log.scrollHeight))
  }
}
