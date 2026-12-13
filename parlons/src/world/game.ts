// Boucle de jeu : joueur, caméra, personnages, proximité, VR.
import * as THREE from 'three'
import { VRButton } from 'three/examples/jsm/webxr/VRButton.js'
import type { LearnerProfile } from '../content/languages'
import { PERSONAS, SETTINGS, type LocalSetting } from '../content/settings'
import { NPCS, PLACES, WORLD_HALF, type NpcPlacement, type NpcRole, type PlaceId, type Vec2 } from '../content/world'
import type { Mood } from '../shared/protocol'
import type { WorldAssets } from './assets'
import { createCharacter, createGltfCharacter, createLabel, type Character } from './character'
import { dist, resolve, type Box } from './collision'
import { Controls } from './controls'
import { buildWorld, FEET_Y } from './scene'
import { VrPanel } from './vr'

export interface NpcRuntime {
  role: NpcRole
  name: string
  placement: NpcPlacement
  char: Character
  label: THREE.Sprite
  marker: THREE.Sprite
  pos: Vec2
  heading: number
  routeIdx: number
  talking: boolean
}

export interface GameCallbacks {
  onNearNpc(npc: NpcRuntime | null): void
  onTalk(npc: NpcRuntime): void
  onPlaceEnter(place: PlaceId): void
}

const TALK_RADIUS = 3.6
const PLAYER_RADIUS = 0.45

export class Game {
  readonly renderer: THREE.WebGLRenderer
  readonly camera: THREE.PerspectiveCamera
  readonly scene: THREE.Scene
  readonly setting: LocalSetting
  readonly controls: Controls
  readonly npcs: NpcRuntime[] = []
  readonly player: { pos: Vec2; heading: number; char: Character }
  private colliders: Box[]
  private animated: ((t: number) => void)[]
  private clock = new THREE.Clock()
  private near: NpcRuntime | null = null
  private talkingTo: NpcRuntime | null = null
  private insidePlaces = new Set<PlaceId>()
  private camPos = new THREE.Vector3()
  private camLook = new THREE.Vector3()
  private rig = new THREE.Group()
  private vrPanel: VrPanel
  private markerTex: { idle: THREE.Texture; quest: THREE.Texture }
  questNpcs = new Set<NpcRole>()

  constructor(private container: HTMLElement, profile: LearnerProfile, private cb: GameCallbacks, private assets: WorldAssets) {
    this.setting = SETTINGS[profile.targetLang]
    this.renderer = new THREE.WebGLRenderer({ antialias: true })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    this.renderer.setSize(container.clientWidth, container.clientHeight)
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.xr.enabled = true
    container.appendChild(this.renderer.domElement)

    const world = buildWorld(this.setting, assets)
    this.scene = world.scene
    if (assets.sky) {
      // Ciel photographique : sert de fond et d'éclairage ambiant (reflets dans les vitres, l'eau, les métaux).
      const pmrem = new THREE.PMREMGenerator(this.renderer)
      this.scene.environment = pmrem.fromCubemap(assets.sky).texture
      this.scene.environmentIntensity = 0.9
      this.scene.background = assets.sky
      this.scene.backgroundBlurriness = 0.02
      pmrem.dispose()
    }
    this.colliders = world.colliders
    this.animated = world.animated

    this.camera = new THREE.PerspectiveCamera(62, container.clientWidth / container.clientHeight, 0.1, 400)
    this.scene.add(this.rig)

    this.controls = new Controls(this.renderer.domElement)
    this.controls.onInteract = () => {
      if (this.near && !this.talkingTo) this.cb.onTalk(this.near)
    }

    const playerChar = createCharacter({ skin: '#e0ac69', shirt: '#2364aa', pants: '#3b3b58', hair: '#2b1d0e', height: 1 })
    this.scene.add(playerChar.root)
    this.player = { pos: { x: 0, z: 9 }, heading: Math.PI, char: playerChar }

    this.markerTex = { idle: emojiTexture('💬'), quest: emojiTexture('❗') }
    for (const p of NPCS) this.spawnNpc(p)
    this.vrPanel = new VrPanel()
    this.scene.add(this.vrPanel.mesh)

    window.addEventListener('resize', this.onResize)
    this.renderer.setAnimationLoop(this.tick)
  }

  /** Bouton « Entrer en VR » si le navigateur et le casque le permettent. */
  async createVrButton(): Promise<HTMLElement | null> {
    const xr = (navigator as Navigator & { xr?: { isSessionSupported(m: string): Promise<boolean> } }).xr
    if (!xr) return null
    try {
      if (!(await xr.isSessionSupported('immersive-vr'))) return null
    } catch {
      return null
    }
    const btn = VRButton.createButton(this.renderer)
    btn.classList.add('vr-button')
    this.renderer.xr.addEventListener('sessionstart', () => {
      this.rig.add(this.camera)
      this.camera.position.set(0, 0, 0)
      this.camera.rotation.set(0, 0, 0)
      this.player.char.root.visible = false
    })
    this.renderer.xr.addEventListener('sessionend', () => {
      this.rig.remove(this.camera)
      this.player.char.root.visible = true
      this.vrPanel.hide()
    })
    return btn
  }

  get inVr(): boolean {
    return this.renderer.xr.isPresenting
  }

  private spawnNpc(p: NpcPlacement) {
    const char = p.role === 'retiree' && this.assets.gentleman ? createGltfCharacter(this.assets.gentleman, 1.76) : createCharacter(p.look)
    const persona = PERSONAS[p.role]
    const name = this.setting.names[p.role]
    const label = createLabel(name, persona.roleLabelFr)
    label.position.y = 2.55 * p.look.height
    char.root.add(label)
    const marker = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.markerTex.idle, depthTest: false, transparent: true }))
    marker.scale.set(0.7, 0.7, 1)
    marker.position.y = 3.25 * p.look.height
    marker.renderOrder = 11
    char.root.add(marker)
    char.root.position.set(p.pos.x, FEET_Y, p.pos.z)
    char.root.rotation.y = p.facing
    this.scene.add(char.root)
    this.npcs.push({ role: p.role, name, placement: p, char, label, marker, pos: { ...p.pos }, heading: p.facing, routeIdx: 1, talking: false })
  }

  npc(role: NpcRole): NpcRuntime | undefined {
    return this.npcs.find((n) => n.role === role)
  }

  /** Démarre une conversation : le personnage s'arrête et se tourne vers le joueur. */
  beginTalk(npc: NpcRuntime) {
    this.talkingTo = npc
    npc.talking = true
    this.controls.enabled = false
    this.controls.release()
  }

  endTalk() {
    if (this.talkingTo) this.talkingTo.talking = false
    this.talkingTo?.char.setTalking(false)
    this.talkingTo = null
    this.controls.enabled = true
    this.vrPanel.hide()
  }

  npcSpeaking(on: boolean, mood?: Mood) {
    const n = this.talkingTo
    if (!n) return
    n.char.setTalking(on)
    if (mood) n.char.setMood(mood)
  }

  showVrLine(text: string, sub: string) {
    if (this.inVr && this.talkingTo) this.vrPanel.show(text, sub, this.talkingTo.char.root.position)
  }

  private onResize = () => {
    const w = this.container.clientWidth
    const h = this.container.clientHeight
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
    this.renderer.setSize(w, h)
  }

  private tick = () => {
    const dt = Math.min(0.05, this.clock.getDelta())
    const t = this.clock.elapsedTime
    this.controls.update(dt)
    if (this.inVr) this.updateVrLocomotion(dt)
    this.updatePlayer(dt)
    this.updateNpcs(dt, t)
    for (const a of this.animated) a(t)
    this.updateCamera(dt)
    if (this.inVr) this.vrPanel.face(this.renderer.xr.getCamera())
    this.renderer.render(this.scene, this.camera)
  }

  private updatePlayer(dt: number) {
    const s = this.controls.state
    const speed = (s.run ? 7.5 : 4) * Math.hypot(s.forward, s.strafe)
    const p = this.player
    if (speed > 0.01) {
      // Direction relative à la caméra (en VR : au regard).
      const yaw = this.inVr ? this.vrYaw() : s.yaw
      const fx = -Math.sin(yaw)
      const fz = -Math.cos(yaw)
      const rx = -fz
      const rz = fx
      const mx = fx * s.forward + rx * s.strafe
      const mz = fz * s.forward + rz * s.strafe
      const len = Math.hypot(mx, mz) || 1
      const next = { x: p.pos.x + (mx / len) * speed * dt, z: p.pos.z + (mz / len) * speed * dt }
      p.pos = resolve(next, PLAYER_RADIUS, this.colliders, WORLD_HALF)
      const target = Math.atan2(mx, mz)
      p.heading = lerpAngle(p.heading, target, Math.min(1, dt * 12))
    } else if (this.talkingTo) {
      const n = this.talkingTo
      p.heading = lerpAngle(p.heading, Math.atan2(n.pos.x - p.pos.x, n.pos.z - p.pos.z), Math.min(1, dt * 6))
    }
    p.char.setWalking(speed)
    p.char.root.position.set(p.pos.x, FEET_Y, p.pos.z)
    p.char.root.rotation.y = p.heading
    p.char.update(dt, this.clock.elapsedTime)
    this.rig.position.set(p.pos.x, 0, p.pos.z)

    // Arrivée dans un lieu (pour les objectifs « va jusqu'à… »)
    for (const place of PLACES) {
      const inside = dist(p.pos, place.pos) < place.radius
      if (inside && !this.insidePlaces.has(place.id)) {
        this.insidePlaces.add(place.id)
        this.cb.onPlaceEnter(place.id)
      } else if (!inside) this.insidePlaces.delete(place.id)
    }
  }

  private updateNpcs(dt: number, t: number) {
    let nearest: NpcRuntime | null = null
    let best = TALK_RADIUS
    for (const n of this.npcs) {
      const route = n.placement.route
      const dPlayer = dist(n.pos, this.player.pos)
      let speed = 0
      if (n.talking) {
        n.heading = lerpAngle(n.heading, Math.atan2(this.player.pos.x - n.pos.x, this.player.pos.z - n.pos.z), Math.min(1, dt * 6))
      } else if (route && dPlayer > 2.2) {
        const target = route[n.routeIdx]
        const dx = target.x - n.pos.x
        const dz = target.z - n.pos.z
        const d = Math.hypot(dx, dz)
        if (d < 0.3) n.routeIdx = (n.routeIdx + 1) % route.length
        else {
          speed = 1.4
          n.pos.x += (dx / d) * speed * dt
          n.pos.z += (dz / d) * speed * dt
          n.heading = lerpAngle(n.heading, Math.atan2(dx, dz), Math.min(1, dt * 5))
        }
      } else if (dPlayer < 5) {
        // Les personnages remarquent le joueur et le regardent.
        n.heading = lerpAngle(n.heading, Math.atan2(this.player.pos.x - n.pos.x, this.player.pos.z - n.pos.z), Math.min(1, dt * 3))
      } else if (!route) {
        n.heading = lerpAngle(n.heading, n.placement.facing, Math.min(1, dt * 1.5))
      }
      n.char.setWalking(speed)
      n.char.root.position.set(n.pos.x, FEET_Y, n.pos.z)
      n.char.root.rotation.y = n.heading
      n.char.update(dt, t)
      const quest = this.questNpcs.has(n.role)
      const mat = n.marker.material as THREE.SpriteMaterial
      const tex = quest ? this.markerTex.quest : this.markerTex.idle
      if (mat.map !== tex) {
        mat.map = tex
        mat.needsUpdate = true
      }
      n.marker.position.y = 3.25 * n.placement.look.height + Math.sin(t * 2.5 + n.pos.x) * 0.08
      n.marker.visible = !n.talking
      n.label.visible = dPlayer < 22
      if (dPlayer < best) {
        best = dPlayer
        nearest = n
      }
    }
    if (this.talkingTo) nearest = null
    if (nearest !== this.near) {
      this.near = nearest
      this.cb.onNearNpc(nearest)
    }
  }

  private updateCamera(dt: number) {
    if (this.inVr) return
    const s = this.controls.state
    const p = this.player.pos
    let yaw = s.yaw
    let pitch = s.pitch
    let zoom = s.zoom
    const look = new THREE.Vector3(p.x, 1.6, p.z)
    if (this.talkingTo) {
      // Cadrage « par-dessus l'épaule » pendant la conversation.
      const n = this.talkingTo
      yaw = Math.atan2(p.x - n.pos.x, p.z - n.pos.z) + 0.45
      pitch = 0.18
      zoom = 4.2
      look.set((p.x + n.pos.x) / 2, 1.55, (p.z + n.pos.z) / 2)
    }
    const desired = new THREE.Vector3(
      look.x + Math.sin(yaw) * Math.cos(pitch) * zoom,
      look.y + Math.sin(pitch) * zoom + 0.4,
      look.z + Math.cos(yaw) * Math.cos(pitch) * zoom,
    )
    const k = Math.min(1, dt * 6)
    if (this.camPos.lengthSq() === 0) this.camPos.copy(desired)
    this.camPos.lerp(desired, k)
    this.camLook.lerp(look, k)
    this.camera.position.copy(this.camPos)
    this.camera.lookAt(this.camLook)
  }

  private vrYaw(): number {
    const xrCam = this.renderer.xr.getCamera()
    const dir = new THREE.Vector3()
    xrCam.getWorldDirection(dir)
    return Math.atan2(-dir.x, -dir.z)
  }

  private snapCooldown = 0
  private vrTriggerWasDown = false

  /** Manettes VR : stick gauche = marcher, stick droit = rotation par crans, gâchette = parler. */
  private updateVrLocomotion(dt: number) {
    const session = this.renderer.xr.getSession()
    if (!session) return
    this.snapCooldown = Math.max(0, this.snapCooldown - dt)
    let trigger = false
    for (const src of session.inputSources) {
      const gp = src.gamepad
      if (!gp) continue
      const ax = gp.axes.length >= 4 ? [gp.axes[2], gp.axes[3]] : [gp.axes[0] ?? 0, gp.axes[1] ?? 0]
      if (src.handedness === 'left' && this.controls.enabled) {
        this.controls.state.forward = Math.abs(ax[1]) > 0.15 ? -ax[1] : 0
        this.controls.state.strafe = Math.abs(ax[0]) > 0.15 ? ax[0] : 0
      }
      if (src.handedness === 'right') {
        if (Math.abs(ax[0]) > 0.6 && this.snapCooldown === 0) {
          this.rig.rotation.y -= Math.sign(ax[0]) * (Math.PI / 6)
          this.snapCooldown = 0.3
        }
        if (gp.buttons[0]?.pressed) trigger = true
      }
    }
    if (trigger && !this.vrTriggerWasDown) this.controls.onInteract?.()
    this.vrTriggerWasDown = trigger
  }

  dispose() {
    this.renderer.setAnimationLoop(null)
    window.removeEventListener('resize', this.onResize)
    this.renderer.dispose()
    this.renderer.domElement.remove()
  }
}

function lerpAngle(a: number, b: number, k: number): number {
  let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI
  if (d < -Math.PI) d += Math.PI * 2
  return a + d * k
}

function emojiTexture(emoji: string): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const ctx = c.getContext('2d')!
  ctx.font = '96px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(emoji, 64, 70)
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}
