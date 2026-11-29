import { CORE_RULES, assistInstruction, buildContext, buildMessages, gameNoteFor } from '../server/prompt'
import { getSituation, isFreeSituation } from './content/situations'
import { ASSIST_SCHEMA, NPC_TURN_SCHEMA, sanitizeAssist, sanitizeTurn, type ChatRequest, type ChatResponse } from './shared/protocol'
import { IS_ARTIFACT, runtime } from './runtime'

export async function postChat(req: ChatRequest, signal?: AbortSignal): Promise<ChatResponse> {
  if (IS_ARTIFACT) return sampleChat(req, signal)
  try {
    const res = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(req),
      signal,
    })
    const json = (await res.json().catch(() => null)) as ChatResponse | null
    if (json && typeof json === 'object' && 'ok' in json) return json
    return { ok: false, error: 'upstream', message: `Réponse inattendue du serveur (${res.status}).` }
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e
    return { ok: false, error: 'upstream', message: 'Connexion impossible. Vérifie ta connexion internet.' }
  }
}

/** Même prompt que le serveur, envoyé via la capacité `sample` de claude.ai. */
async function sampleChat(req: ChatRequest, signal?: AbortSignal): Promise<ChatResponse> {
  await runtime.ready
  const sample = runtime.sample
  if (!sample) return { ok: false, error: 'no_api_key', message: 'Le dialogue IA n’est disponible que dans la page ouverte sur claude.ai, connecté à ton compte.' }
  const situation = isFreeSituation(req.situationId) ? undefined : getSituation(req.situationId)
  const allowed = situation ? situation.objectives.filter((o) => o.kind === 'talk' && !req.completed.includes(o.id)).map((o) => o.id) : []
  const assist = req.mode === 'assist'
  const messages = assist
    ? buildMessages(req.history, 'Help request.', null)
    : buildMessages(req.history, gameNoteFor(req.situationId, req.completed, req.mode === 'open'), req.mode === 'turn' ? req.message ?? '' : null)
  if (assist) messages[messages.length - 1].content = assistInstruction(req.assist!.kind, req.assist!.text, req.learner)
  const schema = JSON.stringify(assist ? ASSIST_SCHEMA : NPC_TURN_SCHEMA)
  const preamble = `${CORE_RULES}\n\n${buildContext(req.learner, req.npc, req.situationId)}\n\nOUTPUT: reply with ONLY one JSON object, no other text, matching this JSON schema exactly:\n${schema}\n\n--- conversation starts ---\n`
  messages[0].content = preamble + messages[0].content
  try {
    const raw = await sample.json(messages, { modelTier: 'quick', cache: false, signal })
    return assist ? { ok: true, kind: 'assist', assist: sanitizeAssist(raw) } : { ok: true, kind: 'turn', turn: sanitizeTurn(raw, allowed) }
  } catch (e) {
    const code = (e as { code?: string }).code
    if (code === 'cancelled') throw Object.assign(new Error('aborted'), { name: 'AbortError' })
    if (code === 'not_granted' || code === 'sampling_disabled' || code === 'not_declared')
      return { ok: false, error: 'no_api_key', message: 'Tu n’as pas autorisé cette page à utiliser Claude. Tu peux l’autoriser dans le menu Permissions de la page.' }
    if (code === 'rate_limited') return { ok: false, error: 'rate_limited', message: 'Trop de messages d’un coup, ou limite d’utilisation atteinte. Réessaie un peu plus tard.' }
    if (code === 'refused') return { ok: false, error: 'refused', message: 'Le personnage ne souhaite pas répondre à ça. Essaie de reformuler.' }
    return { ok: false, error: 'upstream', message: 'Le personnage n’a pas pu répondre. Renvoie ton message.' }
  }
}
