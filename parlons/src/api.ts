import type { ChatRequest, ChatResponse } from './shared/protocol'

export async function postChat(req: ChatRequest, signal?: AbortSignal): Promise<ChatResponse> {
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
