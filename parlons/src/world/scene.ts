// Construction du quartier en Three.js. Matériaux physiques (PBR), vraies fenêtres en relief,
// textures de brique et d'herbe quand elles sont chargées, sinon textures dessinées par code.
import * as THREE from 'three'
import type { LocalSetting } from '../content/settings'
import { BUILDINGS, STREETS, WORLD_HALF, type Building, type PlaceId } from '../content/world'
import type { WorldAssets } from './assets'
import { boxFrom, type Box } from './collision'
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { roundRect } from './character'

export interface WorldBuild {
  scene: THREE.Scene
  colliders: Box[]
  sun: THREE.DirectionalLight
  animated: ((t: number) => void)[]
}

/** Hauteur de la surface où marchent les personnages (trottoirs et place). */
export const FEET_Y = 0.05

const std = (color: string, rough = 0.9, metal = 0) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal })

function box(w: number, h: number, d: number, m: THREE.Material | THREE.Material[], x: number, y: number, z: number, shadow = true) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m)
  mesh.position.set(x, y, z)
  mesh.castShadow = shadow
  mesh.receiveShadow = true
  return mesh
}

// ---------------------------------------------------------------------------
// Textures dessinées par code (utilisées quand un fichier manque, et pour le bitume, les dalles, le crépi)

function canvasTexture(size: number, draw: (ctx: CanvasRenderingContext2D, size: number) => void, srgb = true): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = c.height = size
  draw(c.getContext('2d')!, size)
  const t = new THREE.CanvasTexture(c)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.anisotropy = 8
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace
  return t
}

function speckle(ctx: CanvasRenderingContext2D, size: number, count: number, maxAlpha: number, light: number) {
  for (let i = 0; i < count; i++) {
    const v = Math.random() < 0.5 ? 0 : light
    ctx.fillStyle = `rgba(${v},${v},${v},${Math.random() * maxAlpha})`
    const s = 1 + Math.random() * 2.2
    ctx.fillRect(Math.random() * size, Math.random() * size, s, s)
  }
}

const plasterTexture = () =>
  canvasTexture(256, (ctx, s) => {
    ctx.fillStyle = '#f3f0ea'
    ctx.fillRect(0, 0, s, s)
    speckle(ctx, s, 2600, 0.1, 255)
    for (let i = 0; i < 14; i++) {
      ctx.fillStyle = `rgba(120,110,95,${Math.random() * 0.05})`
      ctx.fillRect(Math.random() * s, 0, 6 + Math.random() * 24, s)
    }
  })

const asphaltTexture = () =>
  canvasTexture(512, (ctx, s) => {
    ctx.fillStyle = '#44474b'
    ctx.fillRect(0, 0, s, s)
    speckle(ctx, s, 9000, 0.35, 200)
    ctx.strokeStyle = 'rgba(20,20,20,0.35)'
    for (let i = 0; i < 5; i++) {
      ctx.beginPath()
      let x = Math.random() * s
      let y = Math.random() * s
      ctx.moveTo(x, y)
      for (let k = 0; k < 7; k++) {
        x += (Math.random() - 0.5) * 70
        y += (Math.random() - 0.3) * 60
        ctx.lineTo(x, y)
      }
      ctx.lineWidth = 1 + Math.random()
      ctx.stroke()
    }
  })

/** Dalles de 1 m avec joints, chaque dalle de teinte légèrement différente. */
const slabTexture = (base = 205) =>
  canvasTexture(256, (ctx, s) => {
    const n = 2
    const step = s / n
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++) {
        const v = base + (Math.random() - 0.5) * 22
        ctx.fillStyle = `rgb(${v},${v - 4},${v - 12})`
        ctx.fillRect(i * step, j * step, step, step)
      }
    speckle(ctx, s, 3000, 0.12, 255)
    ctx.fillStyle = 'rgba(40,36,30,0.55)'
    for (let i = 0; i < n; i++) {
      ctx.fillRect(i * step, 0, 3, s)
      ctx.fillRect(0, i * step, s, 3)
    }
  })

function tiledMaterial(base: THREE.Texture, w: number, d: number, meters: number, extra: THREE.MeshStandardMaterialParameters & { noBump?: boolean } = {}) {
  const { noBump, ...params } = extra
  const t = base.clone()
  t.repeat.set(w / meters, d / meters)
  t.needsUpdate = true
  return new THREE.MeshStandardMaterial({ map: t, ...(noBump ? {} : { bumpMap: t, bumpScale: 0.5 }), roughness: 0.92, ...params })
}

// ---------------------------------------------------------------------------
// Bâtiments

const BRICK_TINTS = ['#ffffff', '#e9cdb0', '#cdbfae', '#f2d8c4']

interface WindowSpot {
  x: number
  y: number
  z: number
  rotY: number
}

function wallMaterials(b: Building, index: number, assets: WorldAssets, plaster: THREE.Texture) {
  const { w, d, h } = b.size
  const useBrick = !b.place && !!assets.brick
  const make = (horizontal: number): THREE.Material => {
    if (useBrick && assets.brick) {
      const clone = (t: THREE.Texture) => {
        const c = t.clone()
        c.repeat.set(horizontal / 2.6, h / 2.6)
        c.needsUpdate = true
        return c
      }
      return new THREE.MeshStandardMaterial({
        map: clone(assets.brick.map),
        bumpMap: clone(assets.brick.bump),
        bumpScale: 2.2,
        roughnessMap: clone(assets.brick.rough),
        roughness: 1,
        color: BRICK_TINTS[index % BRICK_TINTS.length],
      })
    }
    return tiledMaterial(plaster, horizontal, h, 3.2, { color: b.color, bumpScale: 0.35, roughness: 0.88 })
  }
  const side = make(d)
  const front = make(w)
  const roof = std('#5d5853', 0.85)
  // Ordre des faces de BoxGeometry : +x, -x, +y, -y, +z, -z
  return [side, side, roof, roof, front, front]
}

function collectWindows(b: Building, out: WindowSpot[]) {
  const { w, d, h } = b.size
  const floors = Math.max(3, Math.round(h / 3.2))
  const fh = h / floors
  const startFloor = b.place ? 1 : 0 // les commerces ont une vitrine au rez-de-chaussée
  const dir = b.doorSide === 'south' ? 1 : -1
  const faces = [
    { len: w, cx: b.center.x, cz: b.center.z + dir * (d / 2), nx: 0, nz: dir, ax: 1, az: 0 }, // façade
    { len: d, cx: b.center.x + w / 2, cz: b.center.z, nx: 1, nz: 0, ax: 0, az: 1 }, // côté est
    { len: d, cx: b.center.x - w / 2, cz: b.center.z, nx: -1, nz: 0, ax: 0, az: 1 }, // côté ouest
  ]
  for (const f of faces) {
    const cols = Math.max(2, Math.floor(f.len / 3.4))
    const step = f.len / cols
    for (let fl = startFloor; fl < floors; fl++) {
      const y = fl * fh + fh * 0.55 + (fl === 0 ? 0.6 : 0)
      if (y + 1 > h) continue
      for (let c = 0; c < cols; c++) {
        const off = -f.len / 2 + step * (c + 0.5)
        out.push({ x: f.cx + f.ax * off, y, z: f.cz + f.az * off, rotY: Math.atan2(f.nx, f.nz) })
      }
    }
  }
}

function buildWindows(scene: THREE.Scene, spots: WindowSpot[]) {
  const n = spots.length
  if (!n) return
  const glassMat = new THREE.MeshPhysicalMaterial({ color: '#ffffff', metalness: 0.85, roughness: 0.06, envMapIntensity: 1.3, clearcoat: 0.6 })
  const glass = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.25, 1.7), glassMat, n)
  const frames = new THREE.InstancedMesh(new THREE.BoxGeometry(1.55, 2.0, 0.12), std('#f4f1ea', 0.6), n)
  const sills = new THREE.InstancedMesh(new THREE.BoxGeometry(1.9, 0.12, 0.34), std('#d8d2c6', 0.8), n)
  frames.castShadow = sills.castShadow = true
  frames.receiveShadow = sills.receiveShadow = true
  const m = new THREE.Matrix4()
  const q = new THREE.Quaternion()
  const up = new THREE.Vector3(0, 1, 0)
  const tint = new THREE.Color()
  const palette = ['#7f9bb0', '#6f8ba1', '#8aa6b8', '#5f7d93', '#ffdca0']
  spots.forEach((s, i) => {
    q.setFromAxisAngle(up, s.rotY)
    const nx = Math.sin(s.rotY)
    const nz = Math.cos(s.rotY)
    const put = (mesh: THREE.InstancedMesh, off: number, dy = 0) => {
      m.compose(new THREE.Vector3(s.x + nx * off, s.y + dy, s.z + nz * off), q, new THREE.Vector3(1, 1, 1))
      mesh.setMatrixAt(i, m)
    }
    put(frames, 0.05)
    put(glass, 0.115)
    put(sills, 0.17, -1.06)
    tint.set(Math.random() < 0.14 ? palette[4] : palette[i % 4])
    glass.setColorAt(i, tint)
  })
  scene.add(frames, sills, glass)
}

function addBuilding(scene: THREE.Scene, b: Building, index: number, setting: LocalSetting, assets: WorldAssets, plaster: THREE.Texture) {
  const { w, d, h } = b.size
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMaterials(b, index, assets, plaster))
  mesh.position.set(b.center.x, h / 2, b.center.z)
  mesh.castShadow = true
  mesh.receiveShadow = true
  scene.add(mesh)
  scene.add(box(w + 0.6, 0.5, d + 0.6, std('#efe8dc', 0.8), b.center.x, h + 0.25, b.center.z))
  // Plinthe en pierre
  scene.add(box(w + 0.12, 0.7, d + 0.12, std('#8f887d', 0.95), b.center.x, 0.35, b.center.z))

  const dir = b.doorSide === 'south' ? 1 : -1
  const faceZ = b.center.z + dir * (d / 2)
  const rotY = b.doorSide === 'south' ? 0 : Math.PI

  if (!b.place) return
  const glass = new THREE.MeshPhysicalMaterial({ color: '#9fc3d6', roughness: 0.05, metalness: 0.7, envMapIntensity: 1.4, clearcoat: 0.5 })
  const shop = new THREE.Group()
  shop.position.set(b.center.x, 0, faceZ + dir * 0.05)
  shop.rotation.y = rotY
  scene.add(shop)
  shop.add(box(w * 0.9, 3.2, 0.12, std('#3a3a3a', 0.5, 0.3), 0, 1.6, 0.02, false))
  shop.add(box(w * 0.55, 2.4, 0.14, glass, -w * 0.15, 1.6, 0.04, false))
  shop.add(box(1.6, 2.6, 0.16, std('#4a2f22', 0.6), w * 0.3, 1.3, 0.05, false))

  const color = SIGN_COLORS[b.place] ?? '#333'
  const signW = Math.min(w * 0.85, 11)
  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(signW, signW * (192 / 1024)),
    new THREE.MeshStandardMaterial({ map: signTexture(setting.places[b.place], color), roughness: 0.5 }),
  )
  sign.position.set(0, 3.9, 0.16)
  shop.add(sign)
  const awningColor = AWNING_COLORS[b.place]
  if (awningColor) {
    const awning = box(w * 0.9, 0.12, 2.2, std(awningColor, 0.75), 0, 3.25, 1.1)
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
  tex.anisotropy = 8
  return tex
}

const SIGN_COLORS: Partial<Record<PlaceId, string>> = {
  cafe: '#7a2e1f', bakery: '#a0522d', pharmacy: '#1b8a4b', bookshop: '#2b3a67', gym: '#c1121f',
  coworking: '#333d4a', jobcenter: '#1d6f7a', station: '#1d4e89',
}

const AWNING_COLORS: Partial<Record<PlaceId, string>> = {
  cafe: '#b23a2c', bakery: '#d9a441', pharmacy: '#2e9e5b', bookshop: '#3c4f8a', gym: '#222831', coworking: '#566573', jobcenter: '#2a9d8f',
}

// ---------------------------------------------------------------------------
// Végétation et mobilier

/** Feuillage : icosaèdre déformé pour un volume organique plutôt que facetté. */
function canopyGeometry(): THREE.BufferGeometry {
  // Icosaèdre non indexé : on soude les sommets pour obtenir des normales lisses.
  const raw = new THREE.IcosahedronGeometry(1, 3)
  raw.deleteAttribute('normal')
  raw.deleteAttribute('uv')
  const g = mergeVertices(raw)
  const p = g.attributes.position
  const v = new THREE.Vector3()
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i)
    const n = Math.sin(v.x * 3.1 + v.y * 2.3) * Math.cos(v.z * 2.7 - v.y * 1.9) * 0.16 + Math.sin(v.x * 7.3 + v.z * 5.1) * 0.05
    v.multiplyScalar(1 + n)
    p.setXYZ(i, v.x, v.y * 0.85, v.z)
  }
  g.computeVertexNormals()
  return g
}

const SHARED = {
  canopy: null as THREE.BufferGeometry | null,
  trunk: null as THREE.BufferGeometry | null,
  leaves: [] as THREE.Material[],
  bark: null as THREE.Material | null,
}

function tree(x: number, z: number, s = 1): THREE.Group {
  const canopy = (SHARED.canopy ??= canopyGeometry())
  SHARED.trunk ??= new THREE.CylinderGeometry(0.16, 0.26, 1, 8)
  SHARED.bark ??= std('#5e4631', 0.95)
  if (!SHARED.leaves.length) SHARED.leaves = ['#4f8a3c', '#5b9444', '#44782f', '#6a9c4a'].map((c) => std(c, 0.8))
  const g = new THREE.Group()
  const trunk = new THREE.Mesh(SHARED.trunk, SHARED.bark)
  trunk.scale.set(s, 2.8 * s, s)
  trunk.position.y = 1.4 * s
  trunk.castShadow = true
  g.add(trunk)
  const blobs: [number, number, number, number][] = [[0, 3.5, 0, 1.7], [0.9, 3.0, 0.3, 1.2], [-0.8, 3.1, -0.5, 1.25], [0.1, 4.3, 0.2, 1.15]]
  blobs.forEach(([dx, dy, dz, r], i) => {
    const m = new THREE.Mesh(canopy, SHARED.leaves[(Math.floor(Math.abs(x * 7 + z * 3)) + i) % SHARED.leaves.length])
    m.scale.setScalar(r * s)
    m.rotation.y = i * 1.7 + x
    m.position.set(dx * s, dy * s, dz * s)
    m.castShadow = true
    m.receiveShadow = true
    g.add(m)
  })
  g.position.set(x, 0, z)
  return g
}

function bench(x: number, z: number, rot: number): THREE.Group {
  const g = new THREE.Group()
  const wood = std('#8b5a2b', 0.7)
  const iron = std('#2f2f2f', 0.4, 0.7)
  for (let i = 0; i < 4; i++) g.add(box(2, 0.04, 0.1, wood, 0, 0.5, -0.17 + i * 0.12))
  for (let i = 0; i < 3; i++) g.add(box(2, 0.1, 0.03, wood, 0, 0.72 + i * 0.14, -0.27))
  for (const sx of [-0.85, 0.85]) {
    g.add(box(0.06, 0.5, 0.5, iron, sx, 0.25, 0))
    g.add(box(0.06, 0.55, 0.05, iron, sx, 0.78, -0.27))
  }
  g.position.set(x, 0.05, z)
  g.rotation.y = rot
  return g
}

function lamp(x: number, z: number): THREE.Group {
  const g = new THREE.Group()
  g.add(box(0.12, 4.2, 0.12, std('#2b2b2b', 0.4, 0.8), 0, 2.1, 0))
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.25, 12, 10), new THREE.MeshStandardMaterial({ color: '#fff4cc', emissive: '#ffd27a', emissiveIntensity: 0.5 }))
  bulb.position.y = 4.3
  g.add(bulb)
  g.position.set(x, 0.05, z)
  return g
}

function cafeTable(x: number, z: number): THREE.Group {
  const g = new THREE.Group()
  const metal = std('#3d3d3d', 0.4, 0.8)
  g.add(box(0.08, 0.75, 0.08, metal, 0, 0.37, 0))
  const top = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.05, 20), std('#e9e4da', 0.35))
  top.position.y = 0.76
  top.castShadow = true
  g.add(top)
  for (const [cx, cz] of [[0.65, 0], [-0.65, 0]]) {
    const chair = new THREE.Group()
    chair.add(box(0.42, 0.05, 0.42, std('#8c2f1f', 0.6), 0, 0.45, 0))
    chair.add(box(0.42, 0.45, 0.05, std('#8c2f1f', 0.6), 0, 0.68, cx > 0 ? 0.2 : -0.2))
    for (const [lx, lz] of [[-0.17, -0.17], [0.17, -0.17], [-0.17, 0.17], [0.17, 0.17]]) chair.add(box(0.03, 0.45, 0.03, metal, lx, 0.22, lz, false))
    chair.position.set(cx, 0, cz)
    chair.rotation.y = Math.PI / 2
    g.add(chair)
  }
  g.add(box(0.05, 2.3, 0.05, metal, 0, 1.15, 0))
  const umbrella = new THREE.Mesh(new THREE.ConeGeometry(1.4, 0.5, 12), std('#f2efe6', 0.8))
  umbrella.position.y = 2.4
  umbrella.castShadow = true
  g.add(umbrella)
  g.position.set(x, FEET_Y, z)
  return g
}

function stall(x: number, z: number, color: string): THREE.Group {
  const g = new THREE.Group()
  g.add(box(3, 0.9, 1.4, std('#8b6b4a', 0.8), 0, 0.45, 0))
  const produce = ['#e63946', '#f4a261', '#90be6d', '#f9c74f', '#7b2cbf', '#43aa8b']
  const fruitGeo = new THREE.SphereGeometry(0.11, 10, 8)
  for (let i = 0; i < 6; i++) {
    g.add(box(0.9, 0.25, 0.6, std('#c8a27a', 0.85), -1 + (i % 3), 1.02, i < 3 ? -0.3 : 0.3))
    for (let k = 0; k < 5; k++) {
      const fruit = new THREE.Mesh(fruitGeo, std(produce[(i + k) % produce.length], 0.45))
      fruit.position.set(-1 + (i % 3) + (k - 2) * 0.16, 1.2, (i < 3 ? -0.3 : 0.3) + ((k % 2) - 0.5) * 0.15)
      g.add(fruit)
    }
  }
  for (const [sx, sz] of [[-1.4, -0.6], [1.4, -0.6], [-1.4, 0.6], [1.4, 0.6]]) g.add(box(0.08, 2.6, 0.08, std('#555', 0.4, 0.7), sx, 1.3, sz))
  g.add(box(3.4, 0.08, 1.9, std(color, 0.75), 0, 2.6, 0))
  g.position.set(x, 0, z)
  return g
}

function fountain(): { group: THREE.Group; water: THREE.Mesh } {
  const g = new THREE.Group()
  const stone = std('#cfc6b8', 0.7)
  const basin = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.4, 0.7, 32), stone)
  basin.position.y = 0.4
  basin.castShadow = true
  basin.receiveShadow = true
  g.add(basin)
  const water = new THREE.Mesh(
    new THREE.CylinderGeometry(2.9, 2.9, 0.1, 32),
    new THREE.MeshPhysicalMaterial({ color: '#4c9fcf', roughness: 0.03, metalness: 0.1, transparent: true, opacity: 0.88, envMapIntensity: 1.6 }),
  )
  water.position.y = 0.68
  g.add(water)
  const column = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.5, 2.2, 16), stone)
  column.position.y = 1.45
  column.castShadow = true
  g.add(column)
  const top = new THREE.Mesh(new THREE.CylinderGeometry(1, 0.6, 0.3, 20), stone)
  top.position.y = 2.55
  g.add(top)
  return { group: g, water }
}

// ---------------------------------------------------------------------------

export function buildWorld(setting: LocalSetting, assets: WorldAssets): WorldBuild {
  const scene = new THREE.Scene()
  scene.background = new THREE.Color('#bcdff5')
  scene.fog = new THREE.Fog('#cfdde8', 90, 230)
  const colliders: Box[] = []
  const animated: ((t: number) => void)[] = []

  // L'éclairage ambiant vient de l'environnement (ciel photographique) ; un peu de fond pour les ombres.
  scene.add(new THREE.HemisphereLight('#dfeaff', '#8a8a70', assets.sky ? 0.35 : 1.1))
  const sun = new THREE.DirectionalLight('#fff1d6', assets.sky ? 3.0 : 2.2)
  sun.position.set(40, 60, 25)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  const sc = sun.shadow.camera
  sc.left = -70
  sc.right = 70
  sc.top = 70
  sc.bottom = -70
  sc.far = 200
  sun.shadow.bias = -0.0004
  sun.shadow.normalBias = 0.04
  scene.add(sun)

  const L = WORLD_HALF * 2
  const hw = STREETS.main.halfWidth
  const sq = STREETS.squareHalf
  const plaster = plasterTexture()
  const asphalt = asphaltTexture()
  const slabs = slabTexture()

  // Sol : herbe
  const grassMat = assets.grass
    ? tiledMaterial(assets.grass, WORLD_HALF * 4, WORLD_HALF * 4, 7, { noBump: true, roughness: 0.95 })
    : std('#8fb36b')
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(WORLD_HALF * 4, WORLD_HALF * 4), grassMat)
  ground.rotation.x = -Math.PI / 2
  ground.receiveShadow = true
  scene.add(ground)

  // Chaussées (bitume) sans recouvrement, puis trottoirs légèrement surélevés, puis place pavée.
  const roadMat = (w: number, d: number) => tiledMaterial(asphalt, w, d, 6, { roughness: 0.96, bumpScale: 0.7 })
  const road = (w: number, d: number, x: number, z: number) => scene.add(box(w, 0.04, d, roadMat(w, d), x, 0.02, z, false))
  const PARK_Z = 33 // début du parc (sud)
  const STATION_Z = 39 // parvis de la gare (nord)
  road(L, hw * 2 - 2, 0, 0) // rue principale
  road(hw * 2 - 2, STATION_Z - 4, 0, -(STATION_Z + 4) / 2) // avenue vers la gare
  road(hw * 2 - 2, PARK_Z - 4, 0, (PARK_Z + 4) / 2) // avenue vers le parc

  const curb = std('#b9b3a8', 0.9)
  const walk = (w: number, d: number, x: number, z: number) => {
    const top = tiledMaterial(slabs, w, d, 2, { roughness: 0.9, bumpScale: 0.6 })
    scene.add(box(w, FEET_Y, d, [curb, curb, top, curb, curb, curb], x, FEET_Y / 2, z, false))
  }
  const edge = sq // les trottoirs commencent au bord de la place
  const lenX = WORLD_HALF - edge
  for (const s of [-1, 1]) {
    for (const t of [-1, 1]) walk(lenX, 8, t * (edge + lenX / 2), s * 8) // le long de la rue principale
    walk(8, STATION_Z - edge, s * 8, -(edge + STATION_Z) / 2) // avenue, côté gare
    walk(8, PARK_Z - edge, s * 8, (edge + PARK_Z) / 2) // avenue, côté parc
  }
  // Place pavée et parvis de la gare
  scene.add(box(sq * 2, FEET_Y, sq * 2, [curb, curb, tiledMaterial(slabs, sq * 2, sq * 2, 2, { roughness: 0.85, bumpScale: 0.6 }), curb, curb, curb], 0, FEET_Y / 2 + 0.002, 0, false))
  scene.add(box(34, FEET_Y, 10, [curb, curb, tiledMaterial(slabs, 34, 10, 2, { roughness: 0.85, bumpScale: 0.6 }), curb, curb, curb], 0, FEET_Y / 2 + 0.002, -44, false))

  // Passages piétons (bandes alignées avec le sens de la circulation)
  const white = std('#ececec', 0.7)
  for (const off of [-sq - 2, sq + 2]) {
    for (let k = -3; k <= 3; k++) {
      scene.add(box(2.6, 0.01, 0.55, white, off, 0.043, k * 1.1, false))
      scene.add(box(0.55, 0.01, 2.6, white, k * 1.1, 0.043, off, false))
    }
  }
  const dash = std('#e8d44a', 0.7)
  for (let x = -WORLD_HALF + 2; x < WORLD_HALF; x += 5) {
    if (Math.abs(x) < sq + 4) continue
    scene.add(box(2.4, 0.01, 0.12, dash, x, 0.043, 0, false))
  }

  // Bâtiments, puis leurs fenêtres en une seule passe d'instances
  const windows: WindowSpot[] = []
  BUILDINGS.forEach((b, i) => {
    addBuilding(scene, b, i, setting, assets, plaster)
    collectWindows(b, windows)
    colliders.push(boxFrom(b.center, b.size.w, b.size.d))
  })
  buildWindows(scene, windows)

  // Place : fontaine, bancs, arbres
  const f = fountain()
  f.group.position.y = 0.05
  scene.add(f.group)
  colliders.push(boxFrom({ x: 0, z: 0 }, 6.4, 6.4))
  animated.push((t) => {
    f.water.position.y = 0.68 + Math.sin(t * 2) * 0.012
  })
  for (const [x, z, r] of [[-8, -8, Math.PI / 4], [8, -8, -Math.PI / 4], [-8, 8, (3 * Math.PI) / 4], [8, 8, (-3 * Math.PI) / 4]] as const) {
    scene.add(bench(x, z, r))
  }
  for (const [x, z] of [[-10.5, -10.5], [10.5, -10.5], [-10.5, 10.5], [10.5, 10.5]]) {
    const t = tree(x, z, 0.9)
    t.position.y = FEET_Y
    scene.add(t)
    colliders.push(boxFrom({ x, z }, 0.6, 0.6))
  }

  // Arbres d'alignement et lampadaires le long des rues
  for (let x = -54; x <= 54; x += 12) {
    if (Math.abs(x) < 14) continue
    for (const z of [-5.2, 5.2]) scene.add(lamp(x + 6, z))
  }
  for (let z = -40; z <= 40; z += 12) {
    if (Math.abs(z) < 14) continue
    for (const x of [-5.2, 5.2]) {
      const t = tree(x, z, 0.8)
      t.position.y = FEET_Y
      scene.add(t)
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
    const s = stall(x, z, stallColors[i])
    s.position.y = FEET_Y
    scene.add(s)
    colliders.push(boxFrom({ x, z }, 3, 1.4))
  })

  // Abri de bus devant la gare
  const shelter = new THREE.Group()
  shelter.add(box(4, 0.1, 1.6, std('#3c6e9e', 0.4, 0.4), 0, 2.6, 0))
  shelter.add(box(4, 2.5, 0.06, new THREE.MeshPhysicalMaterial({ color: '#cde3f0', transparent: true, opacity: 0.4, roughness: 0.05, metalness: 0.3 }), 0, 1.3, -0.75))
  shelter.add(box(1.8, 0.1, 0.5, std('#8b5a2b', 0.7), 0, 0.5, -0.4))
  const busSign = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.3), new THREE.MeshStandardMaterial({ map: signTexture('BUS', '#1d4e89') }))
  busSign.position.set(0, 2.9, 0.82)
  shelter.add(busSign)
  shelter.position.set(-9, FEET_Y, -41)
  scene.add(shelter)
  colliders.push(boxFrom({ x: -9, z: -41.6 }, 4, 0.6))
  const clock = new THREE.Mesh(new THREE.CircleGeometry(1.6, 32), new THREE.MeshStandardMaterial({ map: clockTexture(), roughness: 0.4 }))
  clock.position.set(0, 11.5, -47.9)
  scene.add(clock)

  // Parc
  scene.add(box(46, 0.05, 30, assets.grass ? tiledMaterial(assets.grass, 46, 30, 7, { noBump: true, roughness: 0.95, color: '#d7e8c2' }) : std('#6fa357', 0.95), 0, 0.03, 48, false))
  const path = tiledMaterial(slabTexture(214), 4, 30, 2, { roughness: 0.95 })
  scene.add(box(4, 0.07, 30, path, 0, 0.05, 48, false))
  scene.add(box(40, 0.07, 3, tiledMaterial(slabTexture(214), 40, 3, 2, { roughness: 0.95 }), 0, 0.05, 46, false))
  const parkTrees: [number, number, number][] = [[-14, 40, 1.2], [-20, 50, 1.4], [-9, 55, 1.1], [12, 41, 1.3], [19, 52, 1.2], [9, 56, 1.4], [-18, 58, 1], [22, 58, 1.1], [-24, 44, 1.2], [26, 44, 1]]
  for (const [x, z, s] of parkTrees) {
    scene.add(tree(x, z, s))
    colliders.push(boxFrom({ x, z }, 0.8, 0.8))
  }
  scene.add(bench(-4, 42.5, Math.PI))
  scene.add(bench(4, 42.5, Math.PI))
  scene.add(bench(-4, 50, 0))

  // Haies en bordure du monde
  const hedge = std('#3f6e32', 0.95)
  scene.add(box(L, 1.8, 1.2, hedge, 0, 0.9, WORLD_HALF))
  scene.add(box(L, 1.8, 1.2, hedge, 0, 0.9, -WORLD_HALF))
  scene.add(box(1.2, 1.8, L, hedge, WORLD_HALF, 0.9, 0))
  scene.add(box(1.2, 1.8, L, hedge, -WORLD_HALF, 0.9, 0))

  // Plaques de rue
  const plate = (text: string, x: number, z: number, rot: number) => {
    const g = new THREE.Group()
    g.add(box(0.1, 3, 0.1, std('#333', 0.4, 0.8), 0, 1.5, 0))
    const p = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.5), new THREE.MeshStandardMaterial({ map: signTexture(text, '#20407a', '#ffffff', 1024, 200), side: THREE.DoubleSide, roughness: 0.4 }))
    p.position.y = 3
    g.add(p)
    g.position.set(x, FEET_Y, z)
    g.rotation.y = rot
    scene.add(g)
  }
  plate(setting.streets.main, 14, 4.6, 0)
  plate(setting.streets.avenue, 4.6, -14, Math.PI / 2)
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
