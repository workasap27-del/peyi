// Mode « page claude.ai » : le dialogue passe par la capacité `sample` (compte Claude du joueur)
// et le micro par la capacité `dictation`. Aucune clé API ni serveur nécessaires.

interface SampleFn {
  json<T = unknown>(input: { role: 'user' | 'assistant'; content: string }[], opts?: Record<string, unknown>): Promise<T>
}
export interface DictationApi {
  start(o?: { language?: string }): Promise<void>
  stop(): Promise<void>
  onPartial(h: (e: { text: string }) => void): () => void
  onFinal(h: (e: { text: string }) => void): () => void
  onState(h: (e: { state: string; reason?: string }) => void): () => void
}

export const IS_ARTIFACT = import.meta.env.VITE_TARGET === 'artifact'

export const runtime: { sample: SampleFn | null; dictation: DictationApi | null; ready: Promise<void> } = {
  sample: null,
  dictation: null,
  ready: Promise.resolve(),
}

if (IS_ARTIFACT) {
  const claude = (window as unknown as { claude?: { use(name: string): Promise<unknown> } }).claude
  runtime.ready = (async () => {
    if (!claude) return
    const [s, d] = await Promise.all([claude.use('sample').catch(() => null), claude.use('dictation').catch(() => null)])
    runtime.sample = (s as SampleFn | null) ?? null
    runtime.dictation = (d as DictationApi | null) ?? null
  })()
}
