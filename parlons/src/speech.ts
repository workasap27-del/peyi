import { IS_ARTIFACT, runtime } from './runtime'

// Voix : synthèse (le personnage parle) et reconnaissance (le joueur parle).
// S'appuie sur la Web Speech API du navigateur ; tout est optionnel et dégradé proprement.

interface SpeechRecognitionLike {
  lang: string
  interimResults: boolean
  continuous: boolean
  maxAlternatives: number
  start(): void
  stop(): void
  abort(): void
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string; confidence: number }> & { isFinal: boolean }> }) => void) | null
  onerror: ((e: { error: string }) => void) | null
  onend: (() => void) | null
}

type RecognitionCtor = new () => SpeechRecognitionLike

function recognitionCtor(): RecognitionCtor | null {
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null
}

export const speechSupport = {
  get tts() {
    return typeof window !== 'undefined' && 'speechSynthesis' in window
  },
  get stt() {
    if (IS_ARTIFACT) return runtime.dictation !== null
    return typeof window !== 'undefined' && recognitionCtor() !== null
  },
}

function pickVoice(lang: string, gender: 'f' | 'm'): SpeechSynthesisVoice | undefined {
  const voices = window.speechSynthesis.getVoices()
  const base = lang.slice(0, 2)
  const exact = voices.filter((v) => v.lang.replace('_', '-').toLowerCase() === lang.toLowerCase())
  const pool = exact.length ? exact : voices.filter((v) => v.lang.toLowerCase().startsWith(base))
  if (!pool.length) return undefined
  // Heuristique : les noms de voix indiquent souvent le genre.
  const fem = /female|femme|amelie|amélie|audrey|marie|julie|samantha|karen|serena|monica|paulina|anna|alice|helena|elsa|google.*(fr|de|es|it)/i
  const masc = /male|homme|thomas|daniel|jorge|diego|luca|markus|yannick|paul|henri|oliver|google uk english male/i
  const preferred = pool.find((v) => (gender === 'f' ? fem.test(v.name) && !/\bmale\b/i.test(v.name) : masc.test(v.name)))
  return preferred ?? pool.find((v) => v.localService) ?? pool[0]
}

/** Retire les actions entre astérisques (« *sourit* ») avant de lire. */
export function speakableText(text: string): string {
  return text.replace(/\*[^*]{0,80}\*/g, ' ').replace(/\s+/g, ' ').trim()
}

export function speak(text: string, lang: string, opts: { rate?: number; gender?: 'f' | 'm'; pitch?: number } = {}): Promise<void> {
  return new Promise((resolve) => {
    if (!speechSupport.tts) return resolve()
    const clean = speakableText(text)
    if (!clean) return resolve()
    window.speechSynthesis.cancel()
    const u = new SpeechSynthesisUtterance(clean)
    u.lang = lang
    u.rate = opts.rate ?? 1
    u.pitch = opts.pitch ?? (opts.gender === 'f' ? 1.1 : 0.95)
    const voice = pickVoice(lang, opts.gender ?? 'f')
    if (voice) u.voice = voice
    u.onend = () => resolve()
    u.onerror = () => resolve()
    window.speechSynthesis.speak(u)
  })
}

export function stopSpeaking() {
  if (speechSupport.tts) window.speechSynthesis.cancel()
}

export interface ListenHandle {
  stop(): void
}

/**
 * Écoute le micro. `onPartial` reçoit la transcription en cours, `onFinal` la phrase finale.
 */
export function listen(
  lang: string,
  handlers: { onPartial?: (t: string) => void; onFinal: (t: string, confidence: number) => void; onError?: (e: string) => void; onEnd?: () => void },
): ListenHandle | null {
  if (IS_ARTIFACT) return listenDictation(lang, handlers)
  const Ctor = recognitionCtor()
  if (!Ctor) return null
  const rec = new Ctor()
  rec.lang = lang
  rec.interimResults = true
  rec.continuous = false
  rec.maxAlternatives = 1
  let finalSent = false
  rec.onresult = (e) => {
    let text = ''
    let conf = 0
    let isFinal = false
    for (let i = 0; i < e.results.length; i++) {
      const r = e.results[i]
      text += r[0].transcript
      conf = r[0].confidence
      if (r.isFinal) isFinal = true
    }
    if (isFinal && !finalSent) {
      finalSent = true
      handlers.onFinal(text.trim(), conf)
    } else handlers.onPartial?.(text)
  }
  rec.onerror = (e) => handlers.onError?.(e.error)
  rec.onend = () => handlers.onEnd?.()
  try {
    rec.start()
  } catch {
    return null
  }
  return { stop: () => rec.stop() }
}

/** Dictée de claude.ai : à appeler directement depuis le clic (pas d'await avant start). */
function listenDictation(
  lang: string,
  handlers: { onPartial?: (t: string) => void; onFinal: (t: string, confidence: number) => void; onError?: (e: string) => void; onEnd?: () => void },
): ListenHandle | null {
  const d = runtime.dictation
  if (!d) return null
  let finals = ''
  let done = false
  const offs: (() => void)[] = []
  const finish = (reason?: string) => {
    if (done) return
    done = true
    offs.forEach((off) => off())
    const text = finals.trim()
    if (text) handlers.onFinal(text, 1)
    else if (reason && !['stopped', 'viewer_stopped', 'hidden'].includes(reason)) handlers.onError?.(reason === 'not_granted' ? 'not-allowed' : reason)
    else handlers.onError?.('no-speech')
    handlers.onEnd?.()
  }
  offs.push(d.onPartial(({ text }) => handlers.onPartial?.((finals + text).trim())))
  offs.push(d.onFinal(({ text }) => {
    finals += text
    handlers.onPartial?.(finals.trim())
  }))
  offs.push(d.onState(({ state, reason }) => {
    if (state === 'idle') finish(reason)
  }))
  d.start({ language: lang.slice(0, 2) }).catch((e: { code?: string }) => finish(e?.code ?? 'upstream_error'))
  return { stop: () => void d.stop() }
}

// ---------------------------------------------------------------------------
// Prononciation : on compare ce que la reconnaissance vocale a compris avec la phrase visée.
// C'est une approximation (la reconnaissance « corrige » parfois le joueur), présentée comme telle.

export function normalizeWords(text: string): string[] {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[’']/g, ' ')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter(Boolean)
}

export interface PronunciationResult {
  score: number // 0–100
  words: { word: string; ok: boolean }[] // mots de la phrase visée
}

/** Alignement par plus longue sous-séquence commune entre phrase visée et transcription. */
export function pronunciationScore(target: string, heard: string): PronunciationResult {
  const original = speakableText(target).split(/\s+/).filter(Boolean)
  // Chaque mot affiché peut donner plusieurs jetons (« s’il » → « s », « il »).
  const t: string[] = []
  const owner: number[] = []
  original.forEach((w, k) => {
    for (const tok of normalizeWords(w)) {
      t.push(tok)
      owner.push(k)
    }
  })
  const h = normalizeWords(heard)
  const n = t.length
  const m = h.length
  const dp: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0))
  for (let i = n - 1; i >= 0; i--)
    for (let j = m - 1; j >= 0; j--) dp[i][j] = t[i] === h[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1])
  const ok = new Array<boolean>(n).fill(false)
  let i = 0
  let j = 0
  while (i < n && j < m) {
    if (t[i] === h[j]) {
      ok[i] = true
      i++
      j++
    } else if (dp[i + 1][j] >= dp[i][j + 1]) i++
    else j++
  }
  const matched = ok.filter(Boolean).length
  const extra = Math.max(0, m - matched)
  const score = n === 0 ? 0 : Math.round(Math.max(0, (matched - extra * 0.25) / n) * 100)
  const words = original.map((word, k) => {
    const idx = owner.map((o, q) => (o === k ? q : -1)).filter((q) => q >= 0)
    return { word, ok: idx.length === 0 || idx.every((q) => ok[q]) }
  })
  return { score: Math.min(100, score), words }
}
