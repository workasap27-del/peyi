// Plan du quartier, indépendant de la langue.
// Repère : x vers l'est, z vers le sud (z négatif = nord). Unité ≈ 1 mètre.
//
//                     [ Gare ]            (nord, z≈-55)
//                        |
//   Librairie  Pharmacie | Café   Boulangerie        (côté nord de la rue principale)
//   ======== rue principale ===== PLACE ===========  (axe est-ouest, z≈0)
//   Marché    Agence emploi | Salle de sport  Coworking (côté sud)
//                        |
//                     [ Parc ]            (sud, z≈45)

export type PlaceId =
  | 'cafe'
  | 'bakery'
  | 'pharmacy'
  | 'bookshop'
  | 'gym'
  | 'coworking'
  | 'jobcenter'
  | 'market'
  | 'station'
  | 'park'
  | 'square'

export interface Vec2 {
  x: number
  z: number
}

export interface Building {
  id: string
  place?: PlaceId // undefined = immeuble d'habitation
  center: Vec2
  size: { w: number; d: number; h: number } // w sur x, d sur z
  color: string
  doorSide: 'north' | 'south' // façade avec l'enseigne
}

export interface PlaceSpot {
  id: PlaceId
  pos: Vec2 // point d'arrivée (devant l'entrée)
  radius: number // rayon pour valider « tu es arrivé »
}

export const WORLD_HALF = 62

export const STREETS = {
  main: { axis: 'x' as const, halfWidth: 5 }, // rue principale, z ∈ [-5, 5]
  avenue: { axis: 'z' as const, halfWidth: 5 }, // avenue nord-sud, x ∈ [-5, 5]
  squareHalf: 12, // place centrale 24×24
}

export const BUILDINGS: Building[] = [
  // Côté nord de la rue principale (enseigne au sud)
  { id: 'b-cafe', place: 'cafe', center: { x: 20, z: -18 }, size: { w: 13, d: 12, h: 11 }, color: '#d9a066', doorSide: 'south' },
  { id: 'b-bakery', place: 'bakery', center: { x: 37, z: -18 }, size: { w: 12, d: 12, h: 10 }, color: '#e8d3a9', doorSide: 'south' },
  { id: 'b-pharmacy', place: 'pharmacy', center: { x: -20, z: -18 }, size: { w: 13, d: 12, h: 12 }, color: '#cfe3d4', doorSide: 'south' },
  { id: 'b-bookshop', place: 'bookshop', center: { x: -37, z: -18 }, size: { w: 12, d: 12, h: 13 }, color: '#b9c4de', doorSide: 'south' },
  // Côté sud (enseigne au nord)
  { id: 'b-gym', place: 'gym', center: { x: 21, z: 18 }, size: { w: 15, d: 12, h: 9 }, color: '#9fb7c9', doorSide: 'north' },
  { id: 'b-cowork', place: 'coworking', center: { x: 39, z: 18 }, size: { w: 12, d: 12, h: 16 }, color: '#c9c9c9', doorSide: 'north' },
  { id: 'b-jobs', place: 'jobcenter', center: { x: -21, z: 18 }, size: { w: 14, d: 12, h: 12 }, color: '#e3c4b5', doorSide: 'north' },
  // Gare au nord de l'avenue
  { id: 'b-station', place: 'station', center: { x: 0, z: -54 }, size: { w: 30, d: 12, h: 14 }, color: '#d8c7a5', doorSide: 'south' },
  // Immeubles d'habitation (arrière-plan, collisions)
  { id: 'h1', center: { x: 20, z: -37 }, size: { w: 13, d: 14, h: 18 }, color: '#e6ddd0', doorSide: 'south' },
  { id: 'h2', center: { x: 38, z: -37 }, size: { w: 12, d: 14, h: 15 }, color: '#d6cabb', doorSide: 'south' },
  { id: 'h3', center: { x: -20, z: -37 }, size: { w: 13, d: 14, h: 16 }, color: '#dcd2c3', doorSide: 'south' },
  { id: 'h4', center: { x: -38, z: -37 }, size: { w: 12, d: 14, h: 20 }, color: '#cfc4b4', doorSide: 'south' },
  { id: 'h5', center: { x: 20, z: 37 }, size: { w: 13, d: 14, h: 14 }, color: '#e0d5c6', doorSide: 'north' },
  { id: 'h6', center: { x: 38, z: 37 }, size: { w: 12, d: 14, h: 19 }, color: '#d3c8b9', doorSide: 'north' },
  { id: 'h7', center: { x: -21, z: 37 }, size: { w: 14, d: 14, h: 15 }, color: '#e4d9ca', doorSide: 'north' },
  { id: 'h8', center: { x: 54, z: -18 }, size: { w: 10, d: 12, h: 12 }, color: '#dacfbf', doorSide: 'south' },
  { id: 'h9', center: { x: 54, z: 18 }, size: { w: 10, d: 12, h: 13 }, color: '#d1c6b6', doorSide: 'north' },
  { id: 'h10', center: { x: -54, z: -18 }, size: { w: 10, d: 12, h: 14 }, color: '#e1d6c7', doorSide: 'south' },
]

export const PLACES: PlaceSpot[] = [
  { id: 'cafe', pos: { x: 20, z: -9 }, radius: 6 },
  { id: 'bakery', pos: { x: 37, z: -9 }, radius: 5 },
  { id: 'pharmacy', pos: { x: -20, z: -9 }, radius: 5 },
  { id: 'bookshop', pos: { x: -37, z: -9 }, radius: 5 },
  { id: 'gym', pos: { x: 21, z: 9 }, radius: 6 },
  { id: 'coworking', pos: { x: 39, z: 9 }, radius: 5 },
  { id: 'jobcenter', pos: { x: -21, z: 9 }, radius: 5 },
  { id: 'market', pos: { x: -40, z: 13 }, radius: 7 },
  { id: 'station', pos: { x: 0, z: -44 }, radius: 7 },
  { id: 'park', pos: { x: 0, z: 44 }, radius: 10 },
  { id: 'square', pos: { x: 0, z: 0 }, radius: 10 },
]

export function placeSpot(id: PlaceId): PlaceSpot {
  const p = PLACES.find((s) => s.id === id)
  if (!p) throw new Error(`Lieu inconnu : ${id}`)
  return p
}

export type NpcRole =
  | 'waiter'
  | 'baker'
  | 'pharmacist'
  | 'bookseller'
  | 'coach'
  | 'colleague'
  | 'recruiter'
  | 'vendor'
  | 'stationAgent'
  | 'retiree'
  | 'passerbyA'
  | 'passerbyB'
  | 'passerbyC'

export interface NpcLook {
  skin: string
  shirt: string
  pants: string
  hair: string
  height: number // 0.9 – 1.1
}

export interface NpcPlacement {
  role: NpcRole
  place: PlaceId | null
  pos: Vec2
  facing: number // angle en radians (0 = regarde vers +z / sud)
  route?: Vec2[] // pour les passants qui marchent
  look: NpcLook
}

export const NPCS: NpcPlacement[] = [
  { role: 'waiter', place: 'cafe', pos: { x: 17, z: -8.5 }, facing: 0, look: { skin: '#c58c63', shirt: '#222222', pants: '#2b2b2b', hair: '#1b1b1b', height: 1.02 } },
  { role: 'baker', place: 'bakery', pos: { x: 37, z: -9 }, facing: 0, look: { skin: '#f0c8a0', shirt: '#f5f5f0', pants: '#5a5a5a', hair: '#8a5a2b', height: 0.97 } },
  { role: 'pharmacist', place: 'pharmacy', pos: { x: -20, z: -9 }, facing: 0, look: { skin: '#8d5a3b', shirt: '#ffffff', pants: '#2f4f6f', hair: '#111111', height: 1.0 } },
  { role: 'bookseller', place: 'bookshop', pos: { x: -37, z: -9 }, facing: 0, look: { skin: '#f3d1b5', shirt: '#7b4ea3', pants: '#33334d', hair: '#d24f2a', height: 0.95 } },
  { role: 'coach', place: 'gym', pos: { x: 21, z: 9 }, facing: Math.PI, look: { skin: '#a46b45', shirt: '#e63946', pants: '#1d3557', hair: '#141414', height: 1.08 } },
  { role: 'colleague', place: 'coworking', pos: { x: 39, z: 9 }, facing: Math.PI, look: { skin: '#e9c2a0', shirt: '#4a7bb7', pants: '#3a3a3a', hair: '#4b3621', height: 1.0 } },
  { role: 'recruiter', place: 'jobcenter', pos: { x: -21, z: 9 }, facing: Math.PI, look: { skin: '#d7a77f', shirt: '#2a9d8f', pants: '#264653', hair: '#2c1b10', height: 0.98 } },
  { role: 'vendor', place: 'market', pos: { x: -40, z: 15.5 }, facing: Math.PI, look: { skin: '#b97b54', shirt: '#f4a261', pants: '#5c4033', hair: '#3b2a1a', height: 1.03 } },
  { role: 'stationAgent', place: 'station', pos: { x: 6, z: -45 }, facing: 0, look: { skin: '#f1c9a5', shirt: '#1d4e89', pants: '#1d4e89', hair: '#9a9a9a', height: 1.01 } },
  { role: 'retiree', place: 'park', pos: { x: -4, z: 41 }, facing: Math.PI, look: { skin: '#e8bfa0', shirt: '#8fa37a', pants: '#6b5b4b', hair: '#e8e8e8', height: 0.93 } },
  {
    role: 'passerbyA', place: null, pos: { x: -8, z: 2 }, facing: 0,
    route: [{ x: -8, z: 2 }, { x: -50, z: 2 }, { x: -50, z: -3 }, { x: -8, z: -3 }],
    look: { skin: '#c98e66', shirt: '#ffb703', pants: '#023047', hair: '#1a1a1a', height: 1.0 },
  },
  {
    role: 'passerbyB', place: null, pos: { x: 8, z: -2 }, facing: 0,
    route: [{ x: 8, z: -2 }, { x: 52, z: -2 }, { x: 52, z: 3 }, { x: 8, z: 3 }],
    look: { skin: '#f2d0b5', shirt: '#8ecae6', pants: '#3d405b', hair: '#c9a36b', height: 0.96 },
  },
  {
    role: 'passerbyC', place: null, pos: { x: 2, z: 14 }, facing: 0,
    route: [{ x: 2, z: 14 }, { x: 2, z: 36 }, { x: -2, z: 36 }, { x: -2, z: -36 }, { x: 2, z: -36 }],
    look: { skin: '#7a4b31', shirt: '#9b5de5', pants: '#22223b', hair: '#0f0f0f', height: 1.05 },
  },
]

/** Description textuelle du plan, injectée dans le prompt pour que les indications de chemin soient justes. */
export function describeLayout(names: Record<PlaceId, string>, streets: { main: string; avenue: string }): string {
  return [
    `The neighbourhood is a cross of two streets meeting at ${names.square} (a square with a fountain, in the centre).`,
    `${streets.main} runs east–west through the square. ${streets.avenue} runs north–south through the square.`,
    `North side of ${streets.main}, east of the square: ${names.cafe} (first, with a terrace), then ${names.bakery} further east.`,
    `North side of ${streets.main}, west of the square: ${names.pharmacy} (first, green cross), then ${names.bookshop} further west.`,
    `South side of ${streets.main}, east of the square: ${names.gym} (first), then ${names.coworking} further east.`,
    `South side of ${streets.main}, west of the square: ${names.jobcenter} (first), then ${names.market} (open-air stalls) further west.`,
    `Going north up ${streets.avenue} from the square (about 2 minutes on foot) you reach ${names.station} with the bus stop in front.`,
    `Going south down ${streets.avenue} from the square (about 2 minutes) you reach ${names.park}, with benches and trees.`,
    'Distances are short: every place is within 3 minutes on foot of the square.',
  ].join('\n')
}
