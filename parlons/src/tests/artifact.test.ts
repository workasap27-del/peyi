import { describe, expect, it, vi } from 'vitest'

describe('mode page claude.ai', () => {
  it('envoie le prompt complet via sample.json et nettoie la réponse', async () => {
    vi.stubEnv('VITE_TARGET', 'artifact')
    vi.resetModules()
    const json = vi.fn().mockResolvedValue({
      reply: 'Bonjour !', reply_translation: 'Hello!', mood: 'happy', objectives_completed: ['greet', 'x'],
      feedback: { has_issue: false, severity: 'none', corrected: '', explanation: '' }, suggestions: [], vocabulary: [],
    })
    ;(globalThis as unknown as { window: unknown }).window = { claude: { use: async (n: string) => (n === 'sample' ? { json } : null) } }
    const { postChat } = await import('../api')
    const res = await postChat({
      mode: 'turn', npc: 'waiter', situationId: 'cafe-order', history: [], completed: [], message: 'bonjour',
      learner: { targetLang: 'fr', helpLang: 'en', level: 'A1', profile: 'curieux', job: '', firstName: '' },
    })
    expect(res).toMatchObject({ ok: true, kind: 'turn' })
    if (res.ok && res.kind === 'turn') expect(res.turn.objectives_completed).toEqual(['greet'])
    const [msgs, opts] = json.mock.calls[0]
    expect(msgs[0].role).toBe('user')
    expect(msgs[0].content).toContain('Never say you are an AI')
    expect(msgs.at(-1).content).toContain('Learner: bonjour')
    expect(opts).toMatchObject({ modelTier: 'quick', cache: false })
    vi.unstubAllEnvs()
  })
})
