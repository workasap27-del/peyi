// Collisions simples cercle (joueur) contre boîtes alignées (bâtiments, étals…).
import type { Vec2 } from '../content/world'

export interface Box {
  minX: number
  maxX: number
  minZ: number
  maxZ: number
}

export function boxFrom(center: Vec2, w: number, d: number): Box {
  return { minX: center.x - w / 2, maxX: center.x + w / 2, minZ: center.z - d / 2, maxZ: center.z + d / 2 }
}

/** Repousse un cercle hors des boîtes et le garde dans les limites du monde. */
export function resolve(pos: Vec2, radius: number, boxes: Box[], half: number): Vec2 {
  let { x, z } = pos
  for (let pass = 0; pass < 2; pass++) {
    for (const b of boxes) {
      const cx = Math.max(b.minX, Math.min(x, b.maxX))
      const cz = Math.max(b.minZ, Math.min(z, b.maxZ))
      const dx = x - cx
      const dz = z - cz
      const d2 = dx * dx + dz * dz
      if (d2 >= radius * radius) continue
      if (d2 > 1e-8) {
        const d = Math.sqrt(d2)
        x = cx + (dx / d) * radius
        z = cz + (dz / d) * radius
      } else {
        // Centre à l'intérieur de la boîte : sortie par le côté le plus proche.
        const exits = [
          { v: x - b.minX, fx: b.minX - radius, fz: z },
          { v: b.maxX - x, fx: b.maxX + radius, fz: z },
          { v: z - b.minZ, fx: x, fz: b.minZ - radius },
          { v: b.maxZ - z, fx: x, fz: b.maxZ + radius },
        ].sort((a, c) => a.v - c.v)
        x = exits[0].fx
        z = exits[0].fz
      }
    }
  }
  const lim = half - radius
  return { x: Math.max(-lim, Math.min(lim, x)), z: Math.max(-lim, Math.min(lim, z)) }
}

export function dist(a: Vec2, b: Vec2): number {
  return Math.hypot(a.x - b.x, a.z - b.z)
}
