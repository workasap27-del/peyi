// Logique serveur de /api/chat, partagée entre la fonction Vercel et le serveur de dev Vite.
import Anthropic from '@anthropic-ai/sdk'
import { isHelpLang, isLevel, isProfileKind, isTargetLang, type LearnerProfile } from '../src/content/languages'
import { getSituation, isFreeSituation, freeSituationId } from '../src/content/situations'
import { NPCS, type NpcRole } from '../src/content/world'
import {
  ASSIST_SCHEMA,
  LIMITS,
  NPC_TURN_SCHEMA,
  sanitizeAssist,
  sanitizeTurn,
  type ChatRequest,
  type ChatResponse,
  type HistoryLine,
} from '../src/shared/protocol'
import { CORE_RULES, assistInstruction, buildContext, buildMessages, gameNoteFor } from './prompt'

export const MODEL = process.env.PARLONS_MODEL || 'claude-opus-5-5'

/** Interface minimale du client, pour pouvoir le remplacer en test. */
export interface MessagesClient {
  beta: { messages: { create: Anthropic['beta']['messages']['create'] } }
}

let defaultClient: MessagesClient | null = null
function getClient(): MessagesClient | null {
  if (!process.env.ANTHROPIC_API_KEY) return null
  defaultClient ??= new Anthropic()
  return defaultClient
}

// --- Limitation de débit (au mieux : mémoire d'une instance) ---------------
const hits = new Map<string, number[]>()
export function rateLimited(key: string, now = Date.now(), max = 40, windowMs = 60_000): boolean {
  const list = (hits.get(key) ?? []).filter((t) => now - t < windowMs)
  list.push(now)
  hits.set(key, list)
  if (hits.size > 5000) hits.clear()
  return list.length > max
}

// --- Validation ------------------------------------------------------------
const ROLES = new Set<string>(NPCS.map((n) => n.role))

export function parseRequest(body: unknown): ChatRequest | null {
  if (!body || typeof body !== 'object') return null
  const b = body as Record<string, unknown>
  const l = (b.learner ?? {}) as Record<string, unknown>
  if (b.mode !== 'open' && b.mode !== 'turn' && b.mode !== 'assist') return null
  if (!isTargetLang(l.targetLang) || !isHelpLang(l.helpLang) || !isLevel(l.level) || !isProfileKind(l.profile)) return null
  if (typeof b.npc !== 'string' || !ROLES.has(b.npc)) return null
  const npc = b.npc as NpcRole
  const situationId = typeof b.situationId === 'string' ? b.situationId : ''
  if (isFreeSituation(situationId)) {
    if (situationId !== freeSituationId(npc)) return null
  } else {
    const s = getSituation(situationId)
    if (!s || s.npc !== npc) return null
  }
  const learner: LearnerProfile = {
    targetLang: l.targetLang,
    helpLang: l.helpLang,
    level: l.level,
    profile: l.profile,
    job: typeof l.job === 'string' ? l.job.slice(0, LIMITS.jobChars) : '',
    firstName: typeof l.firstName === 'string' ? l.firstName.slice(0, LIMITS.nameChars) : '',
  }
  const history: HistoryLine[] = Array.isArray(b.history)
    ? b.history
        .filter((h): h is HistoryLine => !!h && typeof h === 'object' && (h.speaker === 'learner' || h.speaker === 'npc') && typeof h.text === 'string')
        .slice(-LIMITS.historyLines)
        .map((h) => ({ speaker: h.speaker, text: h.text.slice(0, LIMITS.historyLineChars) }))
    : []
  const completed = Array.isArray(b.completed) ? b.completed.filter((x): x is string => typeof x === 'string').slice(0, 20) : []
  const req: ChatRequest = { mode: b.mode, learner, npc, situationId, history, completed }
  if (b.mode === 'turn') {
    if (typeof b.message !== 'string' || !b.message.trim()) return null
    req.message = b.message.trim().slice(0, LIMITS.messageChars)
  }
  if (b.mode === 'assist') {
    const a = (b.assist ?? {}) as Record<string, unknown>
    if ((a.kind !== 'rephrase' && a.kind !== 'explain') || typeof a.text !== 'string' || !a.text.trim()) return null
    req.assist = { kind: a.kind, text: a.text.slice(0, LIMITS.historyLineChars) }
  }
  return req
}

// --- Appel au modèle ---------------------------------------------------------
export async function handleChat(body: unknown, clientKey: string, client: MessagesClient | null = getClient()): Promise<{ status: number; json: ChatResponse }> {
  const req = parseRequest(body)
  if (!req) return { status: 400, json: { ok: false, error: 'bad_request', message: 'Requête invalide.' } }
  if (rateLimited(clientKey)) return { status: 429, json: { ok: false, error: 'rate_limited', message: 'Trop de messages en peu de temps. Patiente quelques secondes.' } }
  if (!client) {
    return {
      status: 503,
      json: { ok: false, error: 'no_api_key', message: 'Le dialogue IA n’est pas configuré sur ce serveur (variable ANTHROPIC_API_KEY manquante).' },
    }
  }

  const situation = isFreeSituation(req.situationId) ? undefined : getSituation(req.situationId)
  const allowed = situation ? situation.objectives.filter((o) => o.kind === 'talk' && !req.completed.includes(o.id)).map((o) => o.id) : []

  const system: Anthropic.Beta.BetaTextBlockParam[] = [
    { type: 'text', text: CORE_RULES, cache_control: { type: 'ephemeral' } },
    { type: 'text', text: buildContext(req.learner, req.npc, req.situationId) },
  ]

  let messages: Anthropic.Beta.BetaMessageParam[]
  let schema: Record<string, unknown>
  if (req.mode === 'assist') {
    messages = buildMessages(req.history, 'Help request.', null)
    const last = messages[messages.length - 1]
    last.content = assistInstruction(req.assist!.kind, req.assist!.text, req.learner)
    schema = ASSIST_SCHEMA
  } else {
    const note = gameNoteFor(req.situationId, req.completed, req.mode === 'open')
    messages = buildMessages(req.history, note, req.mode === 'turn' ? req.message! : null)
    schema = NPC_TURN_SCHEMA
  }

  try {
    const response = await client.beta.messages.create({
      model: MODEL,
      max_tokens: 16000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      // Conversation en temps réel : effort bas pour la latence, qualité suffisante pour du dialogue.
      output_config: { effort: 'low', format: { type: 'json_schema', schema } },
      system,
      messages,
    })
    if (response.stop_reason === 'refusal') {
      return { status: 200, json: { ok: false, error: 'refused', message: 'Le personnage ne souhaite pas répondre à ça. Essaie de reformuler.' } }
    }
    const text = response.content.find((b): b is Anthropic.Beta.BetaTextBlock => b.type === 'text')?.text ?? ''
    let parsed: unknown
    try {
      parsed = JSON.parse(text)
    } catch {
      return { status: 502, json: { ok: false, error: 'upstream', message: 'Réponse illisible du modèle. Réessaie.' } }
    }
    if (req.mode === 'assist') return { status: 200, json: { ok: true, kind: 'assist', assist: sanitizeAssist(parsed) } }
    return { status: 200, json: { ok: true, kind: 'turn', turn: sanitizeTurn(parsed, allowed) } }
  } catch (error) {
    if (error instanceof Anthropic.RateLimitError) {
      return { status: 429, json: { ok: false, error: 'rate_limited', message: 'Le service est très sollicité. Réessaie dans un instant.' } }
    }
    if (error instanceof Anthropic.AuthenticationError) {
      return { status: 503, json: { ok: false, error: 'no_api_key', message: 'Clé API invalide côté serveur.' } }
    }
    if (error instanceof Anthropic.APIError) {
      console.error('[parlons] API error', error.status, error.message)
      return { status: 502, json: { ok: false, error: 'upstream', message: 'Le service de dialogue est indisponible. Réessaie.' } }
    }
    console.error('[parlons] unexpected error', error)
    return { status: 500, json: { ok: false, error: 'upstream', message: 'Erreur inattendue.' } }
  }
}
