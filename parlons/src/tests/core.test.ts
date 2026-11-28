import { describe, expect, it, vi } from 'vitest'
import type { LearnerProfile } from '../content/languages'
import { SITUATIONS, freeSituationId, situationsFor } from '../content/situations'
import { BUILDINGS, NPCS, PLACES } from '../content/world'
import { SETTINGS } from '../content/settings'
import { sanitizeTurn } from '../shared/protocol'
import { pronunciationScore } from '../speech'
import { resolve, boxFrom } from '../world/collision'
import { buildContext, buildMessages, CORE_RULES, gameNoteFor } from '../../server/prompt'
import { handleChat, parseRequest, type MessagesClient } from '../../server/chat'

const learner: LearnerProfile = { targetLang: 'fr', helpLang: 'en', level: 'A1', profile: 'sportif', job: '', firstName: 'Sam' }

describe('contenu', () => {
  it('chaque situation cible un personnage existant et a des objectifs uniques', () => {
    const roles = new Set(NPCS.map((n) => n.role))
    for (const s of SITUATIONS) {
      expect(roles.has(s.npc)).toBe(true)
      const ids = s.objectives.map((o) => o.id)
      expect(new Set(ids).size).toBe(ids.length)
      for (const o of s.objectives) {
        if (o.kind === 'talk') expect(o.check).toBeTruthy()
        else expect(PLACES.some((p) => p.id === o.place)).toBe(true)
      }
    }
  })

  it('chaque langue nomme tous les lieux et tous les habitants', () => {
    for (const setting of Object.values(SETTINGS)) {
      for (const p of PLACES) expect(setting.places[p.id]).toBeTruthy()
      for (const n of NPCS) expect(setting.names[n.role]).toBeTruthy()
    }
  })

  it('les habitants ne sont pas coincés dans un bâtiment', () => {
    const boxes = BUILDINGS.map((b) => boxFrom(b.center, b.size.w, b.size.d))
    for (const n of NPCS) {
      const r = resolve(n.pos, 0.4, boxes, 62)
      expect(Math.hypot(r.x - n.pos.x, r.z - n.pos.z)).toBeLessThan(0.01)
    }
  })

  it('met en avant les situations du profil et du niveau', () => {
    const list = situationsFor('waiter', 'sportif', 'A1')
    expect(list[0].recommended).toBe(true)
    const coach = situationsFor('coach', 'curieux', 'A1')
    expect(coach.find((x) => x.situation.id === 'gym-coach')?.recommended).toBe(false)
  })
})

describe('collisions', () => {
  it('repousse le joueur hors d’un mur', () => {
    const box = boxFrom({ x: 0, z: 0 }, 4, 4)
    const r = resolve({ x: 2.1, z: 0 }, 0.5, [box], 50)
    expect(r.x).toBeCloseTo(2.5)
  })
  it('garde le joueur dans le monde', () => {
    const r = resolve({ x: 100, z: -100 }, 0.5, [], 50)
    expect(r).toEqual({ x: 49.5, z: -49.5 })
  })
})

describe('prononciation', () => {
  it('donne 100 % pour une phrase identique (accents et ponctuation ignorés)', () => {
    expect(pronunciationScore('Je voudrais un café, s’il vous plaît.', 'je voudrais un cafe s il vous plait').score).toBe(100)
  })
  it('signale les mots manqués', () => {
    const r = pronunciationScore('Je voudrais un croissant', 'je voudrais un')
    expect(r.score).toBe(75)
    expect(r.words.find((w) => w.word === 'croissant')?.ok).toBe(false)
  })
  it('ignore les didascalies', () => {
    expect(pronunciationScore('*sourit* Bonjour !', 'bonjour').score).toBe(100)
  })
})

describe('prompt', () => {
  it('construit un contexte complet et adapté', () => {
    const ctx = buildContext(learner, 'waiter', 'cafe-order')
    expect(ctx).toContain('TARGET LANGUAGE: French')
    expect(ctx).toContain('Karim')
    expect(ctx).toContain('CEFR A1')
    expect(ctx).toContain('greet —')
    expect(ctx).toContain('Café du Commerce')
    expect(CORE_RULES).toContain('Never say you are an AI')
  })

  it('traite le métier comme une donnée, nettoyée', () => {
    const ctx = buildContext({ ...learner, profile: 'professionnel', job: 'dev <script>{x}</script>' }, 'colleague', freeSituationId('colleague'))
    expect(ctx).not.toContain('<script>')
    expect(ctx).toContain('free conversation')
  })

  it('alterne les rôles et commence par l’utilisateur', () => {
    const msgs = buildMessages(
      [{ speaker: 'npc', text: 'Bonjour !' }, { speaker: 'learner', text: 'Salut' }, { speaker: 'learner', text: 'un café' }],
      gameNoteFor('cafe-order', ['greet'], false),
      'merci',
    )
    expect(msgs[0].role).toBe('user')
    for (let i = 1; i < msgs.length; i++) expect(msgs[i].role).not.toBe(msgs[i - 1].role)
    expect(msgs.at(-1)!.content).toContain('Objectives still open: order, bill')
    expect(msgs.at(-1)!.content).toContain('Learner: merci')
  })
})

describe('protocole', () => {
  it('filtre les objectifs inconnus et les corrections vides', () => {
    const t = sanitizeTurn(
      {
        reply: 'Bonjour ! Qu’est-ce que je vous sers ?',
        reply_translation: 'Hello!',
        mood: 'joyful',
        objectives_completed: ['greet', 'hack', 'greet'],
        feedback: { has_issue: true, severity: 'minor', corrected: '', explanation: 'x' },
        suggestions: [{ text: 'Un café', translation: 'A coffee' }, { text: '' }],
        vocabulary: 'nope',
      },
      ['greet', 'order'],
    )
    expect(t.objectives_completed).toEqual(['greet'])
    expect(t.mood).toBe('neutral')
    expect(t.feedback.has_issue).toBe(false)
    expect(t.suggestions).toHaveLength(1)
    expect(t.vocabulary).toEqual([])
  })

  it('rejette les requêtes incohérentes', () => {
    const base = { mode: 'turn', learner, npc: 'waiter', situationId: 'cafe-order', history: [], completed: [], message: 'Bonjour' }
    expect(parseRequest(base)).not.toBeNull()
    expect(parseRequest({ ...base, situationId: 'gym-signup' })).toBeNull() // pas la bonne situation pour ce personnage
    expect(parseRequest({ ...base, npc: 'ghost' })).toBeNull()
    expect(parseRequest({ ...base, message: '   ' })).toBeNull()
    expect(parseRequest({ ...base, learner: { ...learner, level: 'Z9' } })).toBeNull()
    expect(parseRequest({ ...base, situationId: 'free:baker' })).toBeNull()
  })
})

describe('handleChat', () => {
  const body = { mode: 'turn', learner, npc: 'waiter', situationId: 'cafe-order', history: [{ speaker: 'npc', text: 'Bonjour !' }], completed: [], message: 'bonjour, un cafe' }

  it('appelle le modèle avec sortie structurée et renvoie un tour nettoyé', async () => {
    const create = vi.fn().mockResolvedValue({
      stop_reason: 'end_turn',
      content: [{ type: 'text', text: JSON.stringify({
        reply: 'Un café, très bien. Autre chose ?', reply_translation: 'A coffee, very good. Anything else?', mood: 'happy',
        objectives_completed: ['greet'], feedback: { has_issue: true, severity: 'minor', corrected: 'Bonjour, un café, s’il vous plaît.', explanation: 'Add “s’il vous plaît” to be polite.' },
        suggestions: [{ text: 'Et un croissant.', translation: 'And a croissant.' }], vocabulary: [{ term: 'autre chose', meaning: 'anything else' }],
      }) }],
    })
    const client = { beta: { messages: { create } } } as unknown as MessagesClient
    const res = await handleChat(body, 'test-1', client)
    expect(res.status).toBe(200)
    expect(res.json.ok).toBe(true)
    if (res.json.ok && res.json.kind === 'turn') {
      expect(res.json.turn.objectives_completed).toEqual(['greet'])
      expect(res.json.turn.feedback.has_issue).toBe(true)
    }
    const params = create.mock.calls[0][0]
    expect(params.model).toBe('claude-opus-5-5')
    expect(params.output_config.format.type).toBe('json_schema')
    expect(params.fallbacks).toBe('default')
    expect(params.messages.at(-1).content).toContain('bonjour, un cafe')
    expect(params.system[0].cache_control).toEqual({ type: 'ephemeral' })
  })

  it('signale un refus sans planter', async () => {
    const client = { beta: { messages: { create: vi.fn().mockResolvedValue({ stop_reason: 'refusal', content: [] }) } } } as unknown as MessagesClient
    const res = await handleChat(body, 'test-2', client)
    expect(res.json).toMatchObject({ ok: false, error: 'refused' })
  })

  it('indique clairement l’absence de clé API', async () => {
    const res = await handleChat(body, 'test-3', null)
    expect(res.status).toBe(503)
    expect(res.json).toMatchObject({ ok: false, error: 'no_api_key' })
  })
})
