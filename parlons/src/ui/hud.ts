// Interface en surimpression : suivi de situation, invite « Parler », mini-carte, carnet, réglages.
import { LEVELS, TARGET_LANGUAGES, type LearnerProfile } from '../content/languages'
import { getSituation } from '../content/situations'
import { BUILDINGS, NPCS, PLACES, WORLD_HALF } from '../content/world'
import { savePrefs, type Preferences, type Progress } from '../state'
import type { Conversation } from './dialogue'
import type { Game, NpcRuntime } from '../world/game'
import { h, modal } from './dom'
import { PERSONAS } from '../content/settings'

export class Hud {
  readonly el: HTMLDivElement
  private prompt: HTMLButtonElement
  private quest: HTMLDivElement
  private xp: HTMLSpanElement
  private map: HTMLCanvasElement
  private mapTimer = 0
  onTalk: (() => void) | null = null

  constructor(host: HTMLElement, private game: Game, private profile: LearnerProfile, private prefs: Preferences, private progress: Progress, private onChangeProfile: () => void) {
    this.prompt = h('button', { class: 'talk-prompt hidden' })
    this.prompt.addEventListener('click', () => this.onTalk?.())
    this.quest = h('div', { class: 'quest hidden' })
    this.xp = h('span', { class: 'xp' })
    this.map = h('canvas', { class: 'minimap', width: 200, height: 200, 'aria-label': 'Plan du quartier' })
    this.map.addEventListener('click', () => this.map.classList.toggle('big'))

    const level = LEVELS.find((l) => l.code === profile.level)!
    this.el = h(
      'div',
      { class: 'hud' },
      h('div', { class: 'hud-top' },
        h('div', { class: 'place-card' },
          h('strong', {}, game.setting.town),
          h('span', {}, `${TARGET_LANGUAGES[profile.targetLang].label} · ${level.code} ${level.label} · `, this.xp)),
        h('div', { class: 'hud-buttons' },
          h('button', { class: 'icon-btn', title: 'Carnet', 'aria-label': 'Carnet', onclick: (() => this.showNotebook()) as EventListener }, '📒'),
          h('button', { class: 'icon-btn', title: 'Réglages', 'aria-label': 'Réglages', onclick: (() => this.showSettings()) as EventListener }, '⚙️'),
          h('button', { class: 'icon-btn', title: 'Aide', 'aria-label': 'Aide', onclick: (() => this.showHelp()) as EventListener }, '?'))),
      this.quest,
      this.prompt,
      this.map,
    )
    host.append(this.el)
    this.refreshXp()
    void game.createVrButton().then((btn) => btn && this.el.querySelector('.hud-buttons')!.prepend(btn))
    this.mapTimer = window.setInterval(() => this.drawMap(), 120)
  }

  refreshXp() {
    const n = Object.keys(this.progress.completed).length
    this.xp.textContent = `${this.progress.xp} XP · ${n} situation${n > 1 ? 's' : ''}`
  }

  setNear(npc: NpcRuntime | null) {
    if (!npc) {
      this.prompt.classList.add('hidden')
      return
    }
    const touch = window.matchMedia('(pointer: coarse)').matches
    this.prompt.replaceChildren(h('span', {}, `💬 Parler à ${npc.name}`), h('small', {}, `${PERSONAS[npc.role].roleLabelFr}${touch ? '' : ' · touche E'}`))
    this.prompt.classList.remove('hidden')
  }

  setDialogueOpen(open: boolean) {
    this.el.classList.toggle('talking', open)
  }

  setQuest(conv: Conversation | null) {
    this.refreshXp()
    const s = conv && getSituation(conv.situationId)
    this.game.questNpcs = new Set()
    if (!s || !conv) {
      this.quest.classList.add('hidden')
      return
    }
    this.game.questNpcs.add(s.npc)
    this.quest.replaceChildren(
      h('strong', {}, `🎯 ${s.title}`),
      h('ul', {}, ...s.objectives.map((o) => h('li', { class: conv.completed.has(o.id) ? 'done' : '' }, `${conv.completed.has(o.id) ? '✓' : o.kind === 'reach' ? '📍' : '○'} ${o.label}`))),
    )
    this.quest.classList.remove('hidden')
  }

  private drawMap() {
    const c = this.map
    const ctx = c.getContext('2d')!
    const W = c.width
    const scale = W / (WORLD_HALF * 2)
    const px = (x: number) => (x + WORLD_HALF) * scale
    ctx.clearRect(0, 0, W, W)
    ctx.fillStyle = 'rgba(143,179,107,0.92)'
    ctx.fillRect(0, 0, W, W)
    ctx.fillStyle = '#c9c3b8'
    ctx.fillRect(0, px(-8), W, 16 * scale)
    ctx.fillRect(px(-8), 0, 16 * scale, W)
    ctx.fillStyle = '#d8cdbb'
    ctx.fillRect(px(-12), px(-12), 24 * scale, 24 * scale)
    for (const b of BUILDINGS) {
      ctx.fillStyle = b.place ? '#8d6e63' : '#a1938a'
      ctx.fillRect(px(b.center.x - b.size.w / 2), px(b.center.z - b.size.d / 2), b.size.w * scale, b.size.d * scale)
    }
    const icons: Record<string, string> = { cafe: '☕', bakery: '🥖', pharmacy: '➕', bookshop: '📚', gym: '🏋', coworking: '💼', jobcenter: '📋', market: '🍎', station: '🚉', park: '🌳', square: '⛲' }
    ctx.font = `${Math.round(W / 16)}px sans-serif`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    for (const p of PLACES) ctx.fillText(icons[p.id] ?? '•', px(p.pos.x), px(p.pos.z) - (p.id === 'square' ? 0 : 6 * scale))
    for (const n of this.game.npcs) {
      ctx.fillStyle = this.game.questNpcs.has(n.role) ? '#ffd166' : '#ffffff'
      ctx.beginPath()
      ctx.arc(px(n.pos.x), px(n.pos.z), 3, 0, Math.PI * 2)
      ctx.fill()
    }
    const p = this.game.player
    ctx.save()
    ctx.translate(px(p.pos.x), px(p.pos.z))
    ctx.rotate(-p.heading + Math.PI)
    ctx.fillStyle = '#e63946'
    ctx.beginPath()
    ctx.moveTo(0, -7)
    ctx.lineTo(5, 5)
    ctx.lineTo(-5, 5)
    ctx.closePath()
    ctx.fill()
    ctx.restore()
  }

  showNotebook() {
    const lang = this.profile.targetLang
    const words = this.progress.notebook.filter((n) => n.lang === lang).slice().reverse()
    const corr = this.progress.corrections.filter((c) => c.lang === lang).slice().reverse()
    const done = Object.entries(this.progress.completed).filter(([k]) => k.startsWith(`${lang}:`))
    modal(
      'Carnet',
      h('div', { class: 'notebook' },
        h('h3', {}, `Mots et expressions (${words.length})`),
        words.length ? h('ul', { class: 'vocab' }, ...words.map((w) => h('li', {}, h('strong', {}, w.term), ` — ${w.meaning}`))) : h('p', { class: 'muted' }, 'Les mots nouveaux rencontrés en conversation apparaîtront ici.'),
        h('h3', {}, `Corrections à revoir (${corr.length})`),
        corr.length ? h('ul', { class: 'corrections' }, ...corr.slice(0, 50).map((c) => h('li', {}, h('s', {}, c.said), h('br'), h('strong', {}, c.corrected), h('br'), h('span', { class: 'muted' }, c.explanation)))) : h('p', { class: 'muted' }, 'Rien pour l’instant.'),
        h('h3', {}, `Situations réussies (${done.length})`),
        done.length ? h('ul', {}, ...done.map(([k, n]) => h('li', {}, `${getSituation(k.split(':')[1])?.title ?? k} ×${n}`))) : h('p', { class: 'muted' }, 'Parle aux habitants marqués ❗ ou 💬 pour commencer.'),
      ),
    )
  }

  showSettings() {
    const toggle = (label: string, key: keyof Preferences) => {
      const input = h('input', { type: 'checkbox' })
      input.checked = this.prefs[key]
      input.addEventListener('change', () => {
        this.prefs[key] = input.checked
        savePrefs(this.prefs)
      })
      return h('label', { class: 'toggle' }, input, h('span', {}, label))
    }
    const change = h('button', { class: 'secondary' }, 'Changer de langue, de niveau ou de profil')
    change.addEventListener('click', () => this.onChangeProfile())
    modal('Réglages', h('div', { class: 'settings' },
      toggle('Afficher la traduction sous chaque réplique', 'autoTranslate'),
      toggle('Proposer des idées de réponses d’emblée', 'showSuggestions'),
      toggle('Les personnages parlent à voix haute', 'voiceReplies'),
      h('p', { class: 'fine' }, 'Par défaut, l’aide s’ajuste à ton niveau : très présente en A1, discrète en C1.'),
      change))
  }

  showHelp() {
    modal('Comment jouer', h('div', { class: 'help' },
      h('ul', {},
        h('li', {}, h('strong', {}, 'Se déplacer : '), 'ZQSD / WASD ou flèches (Maj pour courir). Sur mobile : glisse à gauche de l’écran.'),
        h('li', {}, h('strong', {}, 'Regarder : '), 'clic-glisser (ou glisser à droite sur mobile), molette pour zoomer.'),
        h('li', {}, h('strong', {}, 'Parler : '), 'approche-toi d’un habitant et appuie sur E (ou touche le bouton). ❗ = situation en cours.'),
        h('li', {}, h('strong', {}, 'Répondre : '), 'écris ou appuie sur 🎤. Formule comme tu veux : le personnage comprend et réagit.'),
        h('li', {}, h('strong', {}, 'Aides : '), '🔊 réécouter, 🐢 lentement, 🌐 traduire, ↺ plus simple, ? expliquer, 💡 idées et corrections, 🎯 prononciation.'),
        h('li', {}, h('strong', {}, 'Mini-carte : '), 'touche-la pour l’agrandir.'),
        h('li', {}, h('strong', {}, 'VR : '), 'si ton casque est détecté, un bouton « Enter VR » apparaît (expérimental).'),
      ),
      h('p', { class: 'muted' }, `${NPCS.length} habitants à rencontrer dans le quartier.`),
      h('p', { class: 'fine' }, 'Démo : ciel © Emil Persson (Humus), herbe « Dark grass » (OpenGameArt, CC BY 3.0), briques et personnage tirés des exemples Three.js. Détails dans CREDITS.md.')))
  }

  dispose() {
    clearInterval(this.mapTimer)
    this.el.remove()
  }
}
