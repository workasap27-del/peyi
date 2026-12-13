// Personnages low-poly animés procéduralement (pas de modèles externes à charger).
import * as THREE from 'three'
import type { NpcLook } from '../content/world'
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js'
import type { Mood } from '../shared/protocol'

export interface Character {
  root: THREE.Group
  body: THREE.Group
  setWalking(speed: number): void
  setTalking(on: boolean): void
  setMood(m: Mood): void
  update(dt: number, t: number): void
}

const mat = (color: string) => new THREE.MeshStandardMaterial({ color, roughness: 0.85 })

export function createCharacter(look: NpcLook): Character {
  const root = new THREE.Group()
  const body = new THREE.Group()
  body.scale.setScalar(look.height)
  root.add(body)

  const skin = mat(look.skin)
  const shirt = mat(look.shirt)
  const pants = mat(look.pants)
  const hair = mat(look.hair)

  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 0.55, 4, 10), shirt)
  torso.position.y = 1.15
  torso.castShadow = true
  body.add(torso)

  const head = new THREE.Group()
  head.position.y = 1.72
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 12), skin)
  skull.castShadow = true
  head.add(skull)
  const hairCap = new THREE.Mesh(new THREE.SphereGeometry(0.212, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), hair)
  hairCap.rotation.x = -0.25
  head.add(hairCap)
  const eyeMat = mat('#1a1a1a')
  for (const sx of [-0.07, 0.07]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 6), eyeMat)
    eye.position.set(sx, 0.02, 0.18)
    head.add(eye)
  }
  const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.018, 0.02), mat('#7a2e2e'))
  mouth.position.set(0, -0.08, 0.185)
  head.add(mouth)
  body.add(head)

  const limb = (geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number) => {
    const pivot = new THREE.Group()
    pivot.position.set(x, y, 0)
    const mesh = new THREE.Mesh(geo, m)
    mesh.position.y = -0.3
    mesh.castShadow = true
    pivot.add(mesh)
    body.add(pivot)
    return pivot
  }
  const armGeo = new THREE.CapsuleGeometry(0.075, 0.45, 4, 8)
  const legGeo = new THREE.CapsuleGeometry(0.1, 0.55, 4, 8)
  const armL = limb(armGeo, shirt, -0.36, 1.42)
  const armR = limb(armGeo, shirt, 0.36, 1.42)
  const legL = limb(legGeo, pants, -0.13, 0.78)
  const legR = limb(legGeo, pants, 0.13, 0.78)
  for (const leg of [legL, legR]) (leg.children[0] as THREE.Mesh).position.y = -0.38

  let walk = 0
  let phase = Math.random() * 10
  let talking = false
  let mood: Mood = 'neutral'
  let moodTimer = 0

  return {
    root,
    body,
    setWalking(speed) {
      walk = speed
    },
    setTalking(on) {
      talking = on
    },
    setMood(m) {
      mood = m
      moodTimer = 2.5
    },
    update(dt, t) {
      phase += dt * (walk > 0.05 ? 9 * Math.min(1.4, walk / 4) : 0)
      const swing = walk > 0.05 ? Math.sin(phase) * 0.6 : 0
      legL.rotation.x = swing
      legR.rotation.x = -swing
      armL.rotation.x = -swing * 0.8
      armR.rotation.x = swing * 0.8
      // Respiration et petits gestes quand le personnage parle.
      const breathe = Math.sin(t * 2 + phase) * 0.01
      torso.scale.set(1, 1 + breathe, 1)
      if (talking && walk < 0.05) {
        armR.rotation.x = -0.4 + Math.sin(t * 3.1) * 0.25
        armR.rotation.z = 0.2
        mouth.scale.y = 1 + Math.abs(Math.sin(t * 14)) * 2.5
      } else {
        armR.rotation.z = 0
        mouth.scale.y = 1
      }
      moodTimer = Math.max(0, moodTimer - dt)
      const m = moodTimer > 0 ? mood : 'neutral'
      head.rotation.z = m === 'confused' ? Math.sin(t * 2) * 0.15 : m === 'thinking' ? 0.12 : 0
      head.rotation.x = m === 'happy' ? -0.08 + Math.sin(t * 6) * 0.05 : m === 'annoyed' ? 0.12 : 0
      body.position.y = m === 'surprised' ? Math.max(0, Math.sin(moodTimer * 6)) * 0.08 : 0
    },
  }
}

/**
 * Personnage issu d'un fichier glTF (modèle Ready Player Me : os nommés Hips, Spine, Head…,
 * formes de visage mouthOpen / mouthSmile). Le fichier n'a pas d'animation : on anime
 * légèrement le buste et la tête, et la bouche quand il parle.
 */
export function createGltfCharacter(gltf: GLTF, targetHeight: number): Character {
  const root = new THREE.Group()
  const body = new THREE.Group()
  root.add(body)
  const model = gltf.scene
  const size = new THREE.Box3().setFromObject(model).getSize(new THREE.Vector3())
  model.scale.setScalar(targetHeight / (size.y || 1))
  const feet = new THREE.Box3().setFromObject(model)
  model.position.y = -feet.min.y
  body.add(model)

  const bones: Record<string, THREE.Object3D | undefined> = {}
  const morphMeshes: THREE.Mesh[] = []
  model.traverse((o) => {
    if (o.name) bones[o.name] = o
    const m = o as THREE.Mesh
    if (m.isMesh) {
      m.castShadow = true
      m.receiveShadow = true
      m.frustumCulled = false
      if (m.morphTargetDictionary) morphMeshes.push(m)
    }
  })
  const rest = (n: string) => bones[n]?.rotation.clone()
  const base = { spine: rest('Spine'), spine2: rest('Spine2'), neck: rest('Neck'), head: rest('Head') }
  const setMorph = (name: string, v: number) => {
    for (const m of morphMeshes) {
      const i = m.morphTargetDictionary?.[name]
      if (i !== undefined && m.morphTargetInfluences) m.morphTargetInfluences[i] = v
    }
  }

  let talking = false
  let mood: Mood = 'neutral'
  let moodTimer = 0
  let phase = Math.random() * 10
  return {
    root,
    body,
    setWalking() {},
    setTalking(on) {
      talking = on
    },
    setMood(m) {
      mood = m
      moodTimer = 2.5
    },
    update(dt, t) {
      phase += dt
      moodTimer = Math.max(0, moodTimer - dt)
      const m = moodTimer > 0 ? mood : 'neutral'
      const spine = bones.Spine
      const spine2 = bones.Spine2
      const head = bones.Head
      if (spine && base.spine) spine.rotation.x = base.spine.x + Math.sin(t * 1.6 + phase) * 0.012
      if (spine2 && base.spine2) spine2.rotation.x = base.spine2.x + Math.sin(t * 1.6 + phase + 0.5) * 0.015
      if (head && base.head) {
        // Regard qui bouge doucement ; hochements quand il parle.
        head.rotation.y = base.head.y + Math.sin(t * 0.5 + phase) * 0.1
        head.rotation.x = base.head.x + (talking ? Math.sin(t * 3.2) * 0.05 : 0) + (m === 'thinking' ? 0.08 : 0)
        head.rotation.z = base.head.z + (m === 'confused' ? Math.sin(t * 2) * 0.1 : 0)
      }
      const open = talking ? 0.15 + Math.abs(Math.sin(t * 13)) * 0.5 : 0
      setMorph('mouthOpen', open)
      setMorph('mouthSmile', m === 'happy' ? 0.7 : 0.15 + Math.sin(t * 0.7) * 0.05)
    },
  }
}

/** Étiquette flottante (nom + rôle) dessinée sur un canvas. */
export function createLabel(title: string, subtitle: string): THREE.Sprite {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 160
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = 'rgba(20,24,33,0.78)'
  roundRect(ctx, 8, 8, 496, 144, 36)
  ctx.fill()
  ctx.fillStyle = '#ffffff'
  ctx.font = 'bold 54px system-ui, sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText(title, 256, 72)
  ctx.fillStyle = '#ffd166'
  ctx.font = '36px system-ui, sans-serif'
  ctx.fillText(subtitle, 256, 124)
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }))
  sprite.scale.set(2.4, 0.75, 1)
  sprite.renderOrder = 10
  return sprite
}

export function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}
