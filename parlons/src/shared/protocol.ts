// Contrat entre le client et /api/chat. Partagé par les deux côtés.
import type { LearnerProfile } from '../content/languages'
import type { NpcRole } from '../content/world'

export type ChatMode = 'open' | 'turn' | 'assist'
export type AssistKind = 'rephrase' | 'explain'

export interface HistoryLine {
  speaker: 'learner' | 'npc'
  text: string
}

export interface ChatRequest {
  mode: ChatMode
  learner: LearnerProfile
  npc: NpcRole
  situationId: string
  history: HistoryLine[]
  completed: string[]
  message?: string // mode « turn »
  assist?: { kind: AssistKind; text: string } // mode « assist »
}

export type Mood = 'neutral' | 'happy' | 'thinking' | 'surprised' | 'confused' | 'annoyed'

export interface Feedback {
  has_issue: boolean
  severity: 'none' | 'minor' | 'important'
  corrected: string // la phrase du joueur corrigée (langue cible)
  explanation: string // explication courte (langue d'aide)
}

export interface Suggestion {
  text: string // réponse possible (langue cible)
  translation: string // traduction (langue d'aide)
}

export interface VocabItem {
  term: string
  meaning: string
}

export interface NpcTurn {
  reply: string
  reply_translation: string
  mood: Mood
  objectives_completed: string[]
  feedback: Feedback
  suggestions: Suggestion[]
  vocabulary: VocabItem[]
}

export interface AssistResult {
  text: string // version reformulée (langue cible), ou phrase expliquée
  translation: string
  explanation: string // langue d'aide
}

export type ChatResponse =
  | { ok: true; kind: 'turn'; turn: NpcTurn }
  | { ok: true; kind: 'assist'; assist: AssistResult }
  | { ok: false; error: 'no_api_key' | 'bad_request' | 'rate_limited' | 'refused' | 'upstream'; message: string }

// ---------------------------------------------------------------------------
// Schémas JSON pour les sorties structurées de Claude

const str = { type: 'string' } as const

export const NPC_TURN_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['reply', 'reply_translation', 'mood', 'objectives_completed', 'feedback', 'suggestions', 'vocabulary'],
  properties: {
    reply: str,
    reply_translation: str,
    mood: { type: 'string', enum: ['neutral', 'happy', 'thinking', 'surprised', 'confused', 'annoyed'] },
    objectives_completed: { type: 'array', items: str },
    feedback: {
      type: 'object',
      additionalProperties: false,
      required: ['has_issue', 'severity', 'corrected', 'explanation'],
      properties: {
        has_issue: { type: 'boolean' },
        severity: { type: 'string', enum: ['none', 'minor', 'important'] },
        corrected: str,
        explanation: str,
      },
    },
    suggestions: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['text', 'translation'],
        properties: { text: str, translation: str },
      },
    },
    vocabulary: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['term', 'meaning'],
        properties: { term: str, meaning: str },
      },
    },
  },
} as const

export const ASSIST_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['text', 'translation', 'explanation'],
  properties: { text: str, translation: str, explanation: str },
} as const

// ---------------------------------------------------------------------------
// Nettoyage défensif : on ne fait jamais confiance aveuglément à une sortie de modèle.

const MOODS: Mood[] = ['neutral', 'happy', 'thinking', 'surprised', 'confused', 'annoyed']

function s(v: unknown, max = 800): string {
  return typeof v === 'string' ? v.slice(0, max) : ''
}

export function sanitizeTurn(raw: unknown, allowedObjectives: string[]): NpcTurn {
  const o = (raw ?? {}) as Record<string, unknown>
  const fb = (o.feedback ?? {}) as Record<string, unknown>
  const severity = fb.severity === 'minor' || fb.severity === 'important' ? fb.severity : 'none'
  const hasIssue = fb.has_issue === true && severity !== 'none' && s(fb.corrected).trim() !== ''
  const objectives = Array.isArray(o.objectives_completed)
    ? [...new Set(o.objectives_completed.filter((x): x is string => typeof x === 'string' && allowedObjectives.includes(x)))]
    : []
  const suggestions = Array.isArray(o.suggestions)
    ? o.suggestions
        .map((x) => x as Record<string, unknown>)
        .map((x) => ({ text: s(x.text, 200), translation: s(x.translation, 200) }))
        .filter((x) => x.text.trim() !== '')
        .slice(0, 3)
    : []
  const vocabulary = Array.isArray(o.vocabulary)
    ? o.vocabulary
        .map((x) => x as Record<string, unknown>)
        .map((x) => ({ term: s(x.term, 80), meaning: s(x.meaning, 160) }))
        .filter((x) => x.term.trim() !== '')
        .slice(0, 4)
    : []
  return {
    reply: s(o.reply, 1200).trim() || '…',
    reply_translation: s(o.reply_translation, 1200),
    mood: MOODS.includes(o.mood as Mood) ? (o.mood as Mood) : 'neutral',
    objectives_completed: objectives,
    feedback: {
      has_issue: hasIssue,
      severity: hasIssue ? severity : 'none',
      corrected: hasIssue ? s(fb.corrected, 400) : '',
      explanation: hasIssue ? s(fb.explanation, 500) : '',
    },
    suggestions,
    vocabulary,
  }
}

export function sanitizeAssist(raw: unknown): AssistResult {
  const o = (raw ?? {}) as Record<string, unknown>
  return { text: s(o.text, 1200), translation: s(o.translation, 1200), explanation: s(o.explanation, 1200) }
}

export const LIMITS = {
  messageChars: 500,
  historyLines: 30,
  historyLineChars: 1200,
  jobChars: 60,
  nameChars: 30,
}
