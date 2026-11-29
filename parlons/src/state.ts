// État persistant du joueur (navigateur uniquement).
import { HELP_POLICY, type LearnerProfile } from './content/languages'
import type { VocabItem } from './shared/protocol'

export interface Preferences {
  autoTranslate: boolean
  showSuggestions: boolean
  voiceReplies: boolean // le personnage parle à voix haute
}

export interface NotebookEntry extends VocabItem {
  lang: string
  at: number
}

export interface CorrectionEntry {
  said: string
  corrected: string
  explanation: string
  lang: string
  at: number
}

export interface Progress {
  xp: number
  completed: Record<string, number> // situationId (+langue) → nombre de réussites
  notebook: NotebookEntry[]
  corrections: CorrectionEntry[]
}

const KEY_PROFILE = 'parlons.profile.v1'
const KEY_PREFS = 'parlons.prefs.v1'
const KEY_PROGRESS = 'parlons.progress.v1'

function read<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : null
  } catch {
    return null
  }
}
function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    /* stockage indisponible (navigation privée) : on continue sans */
  }
}

export function loadProfile(): LearnerProfile | null {
  return read<LearnerProfile>(KEY_PROFILE)
}
export function saveProfile(p: LearnerProfile) {
  write(KEY_PROFILE, p)
}

export function defaultPrefs(p: LearnerProfile): Preferences {
  const policy = HELP_POLICY[p.level]
  return { autoTranslate: policy.autoTranslate, showSuggestions: policy.showSuggestions, voiceReplies: true }
}
export function loadPrefs(p: LearnerProfile): Preferences {
  return { ...defaultPrefs(p), ...(read<Partial<Preferences>>(KEY_PREFS) ?? {}) }
}
export function savePrefs(prefs: Preferences) {
  write(KEY_PREFS, prefs)
}
export function resetPrefs() {
  try {
    localStorage.removeItem(KEY_PREFS)
  } catch {
    /* ignore */
  }
}

export function loadProgress(): Progress {
  return { xp: 0, completed: {}, notebook: [], corrections: [], ...(read<Partial<Progress>>(KEY_PROGRESS) ?? {}) }
}
export function saveProgress(p: Progress) {
  p.notebook = p.notebook.slice(-300)
  p.corrections = p.corrections.slice(-200)
  write(KEY_PROGRESS, p)
}

export function addVocab(progress: Progress, items: VocabItem[], lang: string) {
  for (const v of items) {
    const exists = progress.notebook.some((n) => n.lang === lang && n.term.toLowerCase() === v.term.toLowerCase())
    if (!exists) progress.notebook.push({ ...v, lang, at: Date.now() })
  }
}
