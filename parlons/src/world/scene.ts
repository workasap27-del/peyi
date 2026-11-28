// Construction du quartier en Three.js, entièrement procédurale (aucun asset à télécharger).
import * as THREE from 'three'
import type { LocalSetting } from '../content/settings'
import { BUILDINGS, STREETS, WORLD_HALF, type Building, type PlaceId } from '../content/world'
import { boxFrom, type Box } from './collision'
import { roundRect } from './character'

export interface WorldBuild {
  scene: THREE.Scene
  colliders: Box[]
  sun: THREE.DirectionalLight
  animated: ((t: number) => void)[]
}

const std = (color: string, rough = 0.9) => new THREE.MeshStandardMaterial({ color, roughness: rough })

function box(w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number, shadow = true) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m)
  mesh.position.set(x, y, z)
  mesh.castShadow = shadow
  mesh.receiveShadow = true
  return mesh
}

function facadeTexture(color: string, floors: number, cols: number): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 512
  const ctx = c.getContext('2d')!
  ctx.fillStyle = color
  ctx.fillRect(0, 0, 256, 512)
  // Léger grain pour casser l'aplat.
  for (let i = 0; i < 600; i++) {
    ctx.fillStyle = `rgba(0,0,0,${Math.random() * 0.04})`
    ctx.fillRect(Math.random() * 256, Math.random() * 512, 3, 3)
  }
  const fh = 512 / floors
  const cw = 256 / cols
  for (let f = 0; f < floors - 1; f++) {
    for (let k = 0; k < cols; k++) {
      const x = k * cw + cw * 0.22
      const y = f * fh + fh * 0.2
      ctx.fillStyle = '#f4f1ea'
      ctx.fillRect(x - 3, y - 3, cw * 0.56 + 6, fh * 0.58 + 6)
      ctx.fillStyle = Math.random() < 0.25 ? '#ffe7a3' : '#5d7387'
      ctx.fillRect(x, y, cw * 0.56, fh * 0.58)
      ctx.fillStyle = 'rgba(255,255,255,0.25)'
      ctx.fillRect(x, y, cw * 0.18, fh * 0.58)
      // Volets
      ctx.fillStyle = 'rgba(60,70,60,0.5)'
      ctx.fillRect(x - 10, y, 7, fh * 0.58)
      ctx.fillRect(x + cw * 0.56 + 3, y, 7, fh * 0.58)
    }
    ctx.fillStyle = 'rgba(0,0,0,0.12)'
    ctx.fillRect(0, (f + 1) * fh - 4, 256, 4)
  }
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

export function signTexture(text: string, bg: string, fg = '#ffffff', w = 1024, h = 192): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const ctx = c.getContext('2d')!
  ctx.fillStyle = bg
  roundRect(ctx, 4, 4, w - 8, h - 8, 28)
  ctx.fill()
  ctx.strokeStyle = 'rgba(255,255,255,0.6)'
  ctx.lineWidth = 6
  ctx.stroke()
  ctx.fillStyle = fg
  let size = 92
  ctx.font = `bold ${size}px Georgia, serif`
  while (ctx.measureText(text).width > w - 60 && size > 30) {
    size -= 4
    ctx.font = `bold ${size}px Georgia, serif`
  }
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(text, w / 2, h / 2 + 4)
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

const SIGN_COLORS: Partial<Record<PlaceId, string>> = {
  cafe: '#7a2e1f', bakery: '#a0522d', pharmacy: '#1b8a4b', bookshop: '#2b3a67', gym: '#c1121f',
  coworking: '#333d4a', jobcenter: '#1d6f7a', station: '#1d4e89',
}

const AWNING_COLORS: Partial<Record<PlaceId, string>> = {
  cafe: '#b23a2c', bakery: '#d9a441', pharmacy: '#2e9e5b', bookshop: '#3c4f8a', gym: '#222831', coworking: '#566573', jobcenter: '#2a9d8f',
}

function addBuilding(scene: THREE.Scene, b: Building, setting: LocalSetting) {
  const { w, d, h } = b.size
  const floors = Math.max(3, Math.round(h / 3.2))
  const sideTex = facadeTexture(b.color, floors, Math.max(2, Math.round(d / 4)))
  const frontTex = facadeTexture(b.color, floors, Math.max(2, Math.round(w / 4)))
  const side = new THREE.MeshStandardMaterial({ map: sideTex, roughness: 0.95 })
  const front = new THREE.MeshStandardMaterial({ map: frontTex, roughness: 0.95 })
  const roof = std('#6b5d52')
  // Ordre des faces BoxGeometry : +x, -x, +y, -y, +z, -z
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), [side, side, roof, roof, front, front])
  mesh.position.set(b.center.x, h / 2, b.center.z)
  mesh.castShadow = true
  mesh.receiveShadow = true
  scene.add(mesh)
  // Corniche
  scene.add(box(w + 0.6, 0.5, d + 0.6, std('#efe8dc'), b.center.x, h + 0.25, b.center.z))

  const dir = b.doorSide === 'south' ? 1 : -1
  const faceZ = b.center.z + dir * (d / 2)
  const rotY = b.doorSide === 'south' ? 0 : Math.PI

  // Rez-de-chaussée : vitrine + porte
  const glass = new THREE.MeshStandardMaterial({ color: '#9fc3d6', roughness: 0.15, metalness: 0.4, emissive: '#2a3b44', emissiveIntensity: 0.3 })
  const shop = new THREE.Group()
  shop.position.set(b.center.x, 0, faceZ + dir * 0.05)
  shop.rotation.y = rotY
  scene.add(shop)
  shop.add(box(w * 0.9, 3.2, 0.12, std('#3a3a3a'), 0, 1.6, 0.02, false))
  shop.add(box(w * 0.55, 2.4, 0.14, glass, -w * 0.15, 1.6, 0.04, false))
  shop.add(box(1.6, 2.6, 0.16, std('#4a2f22'), w * 0.3, 1.3, 0.05, false))

  if (b.place) {
    const color = SIGN_COLORS[b.place] ?? '#333'
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(Math.min(w * 0.85, 11), Math.min(w * 0.85, 11) * (192 / 1024)),
      new THREE.MeshStandardMaterial({ map: signTexture(setting.places[b.place], color), roughness: 0.6 }),
    )
    sign.position.set(0, 3.9, 0.16)
    shop.add(sign)
    const awningColor = AWNING_COLORS[b.place]
    if (awningColor) {
      const awning = box(w * 0.9, 0.12, 2.2, std(awningColor, 0.7), 0, 3.25, 1.1)
      awning.rotation.x = 0.22
      shop.add(awning)
    }
    if (b.place === 'pharmacy') {
      const cross = new THREE.Group()
      const green = new THREE.MeshStandardMaterial({ color: '#1fd16b', emissive: '#14a052', emissiveIntensity: 0.9 })
      cross.add(box(1.2, 0.4, 0.15, green, 0, 0, 0, false))
      cross.add(box(0.4, 1.2, 0.15, green, 0, 0, 0, false))
      cross.position.set(w / 2 - 0.4, 5.2, 0.9)
      cross.rotation.y = Math.PI / 2
      shop.add(cross)
    }
  }
}

function tree(x: number, z: number, s = 1): THREE.Group {
  const g = new THREE.Group()
  g.add(box(0.35 * s, 2.4 * s, 0.35 * s, std('#6b4a2f'), 0, 1.2 * s, 0))
  const leaves = std('#4f8a3c', 0.8)
  for (const [dx, dy, dz, r] of [[0, 3.2, 0, 1.5], [0.7, 2.8, 0.3, 1.1], [-0.6, 2.9, -0.4, 1.1], [0.1, 3.9, 0.2, 1.0]]) {
    const m = new THREE.Mesh(new THREE.IcosahedronGeometry(r * s, 0), leaves)
    m.position.set(dx * s, dy * s, dz * s)
    m.castShadow = true
    g.add(m)
  }
  g.position.set(x, 0, z)
  return g
}

function bench(x: number, z: number, rot: number): THREE.Group {
  const g = new THREE.Group()
  const wood = std('#8b5a2b')
  const iron = std('#2f2f2f')
  g.add(box(2, 0.1, 0.5, wood, 0, 0.5, 0))
  g.add(box(2, 0.5, 0.08, wood, 0, 0.85, -0.25))
  for (const sx of [-0.85, 0.85]) g.add(box(0.08, 0.5, 0.5, iron, sx, 0.25, 0))
  g.position.set(x, 0, z)
  g.rotation.y = rot
  return g
}

function lamp(x: number, z: number): THREE.Group {
  const g = new THREE.Group()
  g.add(box(0.12, 4.2, 0.12, std('#2b2b2b'), 0, 2.1, 0))
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.25, 10, 8), new THREE.MeshStandardMaterial({ color: '#fff4cc', emissive: '#ffd27a', emissiveIntensity: 0.6 }))
  bulb.position.y = 4.3
  g.add(bulb)
  g.position.set(x, 0, z)
  return g
}

function cafeTable(x: number, z: number): THREE.Group {
  const g = new THREE.Group()
  const metal = std('#3d3d3d', 0.5)
  g.add(box(0.08, 0.75, 0.08, metal, 0, 0.37, 0))
  const top = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.05, 16), std('#e9e4da', 0.4))
  top.position.y = 0.76
  top.castShadow = true
  g.add(top)
  for (const [cx, cz] of [[0.65, 0], [-0.65, 0]]) {
    const chair = new THREE.Group()
    chair.add(box(0.42, 0.05, 0.42, std('#8c2f1f'), 0, 0.45, 0))
    chair.add(box(0.42, 0.45, 0.05, std('#8c2f1f'), 0, 0.68, cx > 0 ? 0.2 : -0.2))
    chair.position.set(cx, 0, cz)
    chair.rotation.y = Math.PI / 2
    g.add(chair)
  }
  const pole = box(0.05, 2.3, 0.05, metal, 0, 1.15, 0)
  g.add(pole)
  const umbrella = new THREE.Mesh(new THREE.ConeGeometry(1.4, 0.5, 8), std('#f2efe6', 0.8))
  umbrella.position.y = 2.4
  umbrella.castShadow = true
  g.add(umbrella)
  g.position.set(x, 0, z)
  return g
}

function stall(x: number, z: number, color: string): THREE.Group {
  const g = new THREE.Group()
  g.add(box(3, 0.9, 1.4, std('#8b6b4a'), 0, 0.45, 0))
  const produce = ['#e63946', '#f4a261', '#90be6d', '#f9c74f', '#7b2cbf', '#43aa8b']
  for (let i = 0; i < 6; i++) {
    const crate = box(0.9, 0.25, 0.6, std('#c8a27a'), -1 + (i % 3), 1.02, i < 3 ? -0.3 : 0.3)
    g.add(crate)
    for (let k = 0; k < 5; k++) {
      const fruit = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), std(produce[(i + k) % produce.length], 0.6))
      fruit.position.set(-1 + (i % 3) + (k - 2) * 0.16, 1.2, (i < 3 ? -0.3 : 0.3) + ((k % 2) - 0.5) * 0.15)
      g.add(fruit)
    }
  }
  for (const [sx, sz] of [[-1.4, -0.6], [1.4, -0.6], [-1.4, 0.6], [1.4, 0.6]]) g.add(box(0.08, 2.6, 0.08, std('#555'), sx, 1.3, sz))
  const roof = box(3.4, 0.08, 1.9, std(color, 0.7), 0, 2.6, 0)
  g.add(roof)
  g.position.set(x, 0, z)
  return g
}

function fountain(): { group: THREE.Group; water: THREE.Mesh } {
  const g = new THREE.Group()
  const stone = std('#cfc6b8', 0.8)
  const basin = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.4, 0.7, 24), stone)
  basin.position.y = 0.35
  basin.castShadow = true
  basin.receiveShadow = true
  g.add(basin)
  const water = new THREE.Mesh(new THREE.CylinderGeometry(2.9, 2.9, 0.1, 24), new THREE.MeshStandardMaterial({ color: '#5aa9d6', roughness: 0.1, metalness: 0.2, transparent: true, opacity: 0.85 }))
  water.position.y = 0.62
  g.add(water)
  const column = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.5, 2.2, 12), stone)
  column.position.y = 1.4
  column.castShadow = true
  g.add(column)
  const top = new THREE.Mesh(new THREE.CylinderGeometry(1, 0.6, 0.3, 16), stone)
  top.position.y = 2.5
  g.add(top)
  return { group: g, water }
}

export function buildWorld(setting: LocalSetting): WorldBuild {
  const scene = new THREE.Scene()
  scene.background = new THREE.Color('#bcdff5')
  scene.fog = new THREE.Fog('#cfe6f5', 60, 150)
  const colliders: Box[] = []
  const animated: ((t: number) => void)[] = []

  scene.add(new THREE.HemisphereLight('#ffffff', '#7a8a6a', 1.1))
  const sun = new THREE.DirectionalLight('#fff3dc', 2.2)
  sun.position.set(40, 60, 25)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  const sc = sun.shadow.camera
  sc.left = -70
  sc.right = 70
  sc.top = 70
  sc.bottom = -70
  sc.far = 200
  sun.shadow.bias = -0.0005
  scene.add(sun)

  // Sol
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(WORLD_HALF * 4, WORLD_HALF * 4), std('#8fb36b'))
  ground.rotation.x = -Math.PI / 2
  ground.receiveShadow = true
  scene.add(ground)

  const asphalt = std('#4b4f54', 0.95)
  const sidewalk = std('#c9c3b8', 0.95)
  const paving = std('#d8cdbb', 0.9)
  const L = WORLD_HALF * 2
  const hw = STREETS.main.halfWidth
  // Trottoirs (bandes larges) puis chaussées
  scene.add(box(L, 0.04, hw * 2 + 6, sidewalk, 0, 0.02, 0, false))
  scene.add(box(hw * 2 + 6, 0.04, L, sidewalk, 0, 0.02, 0, false))
  scene.add(box(L, 0.05, hw * 2 - 2, asphalt, 0, 0.04, 0, false))
  scene.add(box(hw * 2 - 2, 0.05, L, asphalt, 0, 0.04, 0, false))
  // Place pavée
  const sq = STREETS.squareHalf
  scene.add(box(sq * 2, 0.08, sq * 2, paving, 0, 0.06, 0, false))
  // Passages piétons
  const white = std('#f2f2f2', 0.8)
  for (const off of [-sq - 2, sq + 2]) {
    for (let k = -3; k <= 3; k++) {
      scene.add(box(0.6, 0.06, 2.5, white, off, 0.07, k * 1.1, false))
      scene.add(box(2.5, 0.06, 0.6, white, k * 1.1, 0.07, off, false))
    }
  }
  // Allée de la gare et parvis
  scene.add(box(34, 0.06, 10, paving, 0, 0.05, -44, false))

  for (const b of BUILDINGS) {
    addBuilding(scene, b, setting)
    colliders.push(boxFrom(b.center, b.size.w, b.size.d))
  }

  // Place : fontaine, bancs, arbres
  const f = fountain()
  scene.add(f.group)
  colliders.push(boxFrom({ x: 0, z: 0 }, 6.4, 6.4))
  animated.push((t) => {
    f.water.position.y = 0.62 + Math.sin(t * 2) * 0.015
  })
  for (const [x, z, r] of [[-8, -8, Math.PI / 4], [8, -8, -Math.PI / 4], [-8, 8, (3 * Math.PI) / 4], [8, 8, (-3 * Math.PI) / 4]] as const) {
    scene.add(bench(x, z, r))
  }
  for (const [x, z] of [[-10.5, -10.5], [10.5, -10.5], [-10.5, 10.5], [10.5, 10.5]]) {
    scene.add(tree(x, z, 0.9))
    colliders.push(boxFrom({ x, z }, 0.6, 0.6))
  }

  // Arbres d'alignement et lampadaires le long des rues
  for (let x = -54; x <= 54; x += 12) {
    if (Math.abs(x) < 14) continue
    for (const z of [-7.2, 7.2]) {
      scene.add(lamp(x + 6, z))
    }
  }
  for (let z = -40; z <= 40; z += 12) {
    if (Math.abs(z) < 14) continue
    for (const x of [-7.2, 7.2]) {
      scene.add(tree(x, z, 0.8))
      colliders.push(boxFrom({ x, z }, 0.6, 0.6))
    }
  }

  // Terrasse du café
  for (const [x, z] of [[14, -7.4], [23, -7.4], [26.5, -9.5]]) {
    scene.add(cafeTable(x, z))
    colliders.push(boxFrom({ x, z }, 1, 1))
  }

  // Marché
  const stallColors = ['#e76f51', '#2a9d8f', '#e9c46a', '#264653']
  ;[[-46, 13.5], [-40, 18.5], [-34, 13.5], [-52, 18.5]].forEach(([x, z], i) => {
    scene.add(stall(x, z, stallColors[i]))
    colliders.push(boxFrom({ x, z }, 3, 1.4))
  })

  // Abri de bus devant la gare
  const shelter = new THREE.Group()
  shelter.add(box(4, 0.1, 1.6, std('#3c6e9e', 0.4), 0, 2.6, 0))
  shelter.add(box(4, 2.5, 0.06, new THREE.MeshStandardMaterial({ color: '#cde3f0', transparent: true, opacity: 0.45 }), 0, 1.3, -0.75))
  shelter.add(box(1.8, 0.1, 0.5, std('#8b5a2b'), 0, 0.5, -0.4))
  const busSign = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.3), new THREE.MeshStandardMaterial({ map: signTexture('BUS', '#1d4e89') }))
  busSign.position.set(0, 2.9, 0.82)
  shelter.add(busSign)
  shelter.position.set(-9, 0, -41)
  scene.add(shelter)
  colliders.push(boxFrom({ x: -9, z: -41.6 }, 4, 0.6))
  const clock = new THREE.Mesh(new THREE.CircleGeometry(1.6, 24), new THREE.MeshStandardMaterial({ map: clockTexture() }))
  clock.position.set(0, 11.5, -47.9)
  scene.add(clock)

  // Parc
  const lawn = box(46, 0.05, 30, std('#6fa357', 0.95), 0, 0.03, 48, false)
  scene.add(lawn)
  const path = std('#d9c9a8')
  scene.add(box(4, 0.07, 30, path, 0, 0.05, 48, false))
  scene.add(box(40, 0.07, 3, path, 0, 0.05, 46, false))
  const parkTrees: [number, number, number][] = [[-14, 40, 1.2], [-20, 50, 1.4], [-9, 55, 1.1], [12, 41, 1.3], [19, 52, 1.2], [9, 56, 1.4], [-18, 58, 1], [22, 58, 1.1], [-24, 44, 1.2], [26, 44, 1]]
  for (const [x, z, s] of parkTrees) {
    scene.add(tree(x, z, s))
    colliders.push(boxFrom({ x, z }, 0.8, 0.8))
  }
  scene.add(bench(-4, 42.5, Math.PI))
  scene.add(bench(4, 42.5, Math.PI))
  scene.add(bench(-4, 50, 0))
  // Haies en bordure du monde
  const hedge = std('#3f6e32')
  scene.add(box(L, 1.6, 1.2, hedge, 0, 0.8, WORLD_HALF))
  scene.add(box(L, 1.6, 1.2, hedge, 0, 0.8, -WORLD_HALF))
  scene.add(box(1.2, 1.6, L, hedge, WORLD_HALF, 0.8, 0))
  scene.add(box(1.2, 1.6, L, hedge, -WORLD_HALF, 0.8, 0))

  // Plaques de rue
  const plate = (text: string, x: number, z: number, rot: number) => {
    const g = new THREE.Group()
    g.add(box(0.1, 3, 0.1, std('#333'), 0, 1.5, 0))
    const p = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.5), new THREE.MeshStandardMaterial({ map: signTexture(text, '#20407a', '#ffffff', 1024, 200), side: THREE.DoubleSide }))
    p.position.y = 3
    g.add(p)
    g.position.set(x, 0, z)
    g.rotation.y = rot
    scene.add(g)
  }
  plate(setting.streets.main, 14, 7, 0)
  plate(setting.streets.avenue, 7, -14, Math.PI / 2)
  plate(setting.places.square, -12.5, -12.5, Math.PI / 4)

  return { scene, colliders, sun, animated }
}

function clockTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = c.height = 256
  const ctx = c.getContext('2d')!
  ctx.fillStyle = '#f7f3e8'
  ctx.beginPath()
  ctx.arc(128, 128, 124, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = '#222'
  ctx.lineWidth = 8
  ctx.stroke()
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2
    ctx.fillStyle = '#222'
    ctx.fillRect(128 + Math.sin(a) * 100 - 4, 128 - Math.cos(a) * 100 - 4, 8, 8)
  }
  const now = new Date()
  const hand = (a: number, len: number, w: number) => {
    ctx.lineWidth = w
    ctx.beginPath()
    ctx.moveTo(128, 128)
    ctx.lineTo(128 + Math.sin(a) * len, 128 - Math.cos(a) * len)
    ctx.stroke()
  }
  hand(((now.getHours() % 12) / 12) * Math.PI * 2 + (now.getMinutes() / 720) * Math.PI * 2, 60, 10)
  hand((now.getMinutes() / 60) * Math.PI * 2, 90, 6)
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}
