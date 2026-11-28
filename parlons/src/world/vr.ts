// Panneau de texte flottant pour la VR : le DOM n'est pas visible dans le casque.
import * as THREE from 'three'
import { roundRect } from './character'

export class VrPanel {
  readonly mesh: THREE.Mesh
  private canvas = document.createElement('canvas')
  private tex: THREE.CanvasTexture

  constructor() {
    this.canvas.width = 1024
    this.canvas.height = 512
    this.tex = new THREE.CanvasTexture(this.canvas)
    this.tex.colorSpace = THREE.SRGBColorSpace
    this.mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(2.4, 1.2),
      new THREE.MeshBasicMaterial({ map: this.tex, transparent: true, depthTest: false }),
    )
    this.mesh.renderOrder = 20
    this.mesh.visible = false
  }

  show(text: string, sub: string, anchor: THREE.Vector3) {
    const ctx = this.canvas.getContext('2d')!
    ctx.clearRect(0, 0, 1024, 512)
    ctx.fillStyle = 'rgba(18,22,30,0.88)'
    roundRect(ctx, 8, 8, 1008, 496, 40)
    ctx.fill()
    ctx.fillStyle = '#fff'
    ctx.font = '44px system-ui, sans-serif'
    let y = wrap(ctx, text, 50, 80, 924, 54, 6)
    if (sub) {
      ctx.fillStyle = '#ffd166'
      ctx.font = 'italic 34px system-ui, sans-serif'
      wrap(ctx, sub, 50, y + 30, 924, 42, 3)
    }
    this.tex.needsUpdate = true
    this.mesh.position.set(anchor.x, 3.2, anchor.z)
    this.mesh.visible = true
  }

  hide() {
    this.mesh.visible = false
  }

  /** Le panneau fait toujours face au joueur. */
  face(camera: THREE.Camera) {
    if (this.mesh.visible) this.mesh.quaternion.copy(camera.quaternion)
  }
}

function wrap(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, maxW: number, lh: number, maxLines: number): number {
  const words = text.split(/\s+/)
  let line = ''
  let lines = 0
  for (const w of words) {
    const test = line ? `${line} ${w}` : w
    if (ctx.measureText(test).width > maxW && line) {
      ctx.fillText(line, x, y)
      y += lh
      line = w
      if (++lines >= maxLines - 1) break
    } else line = test
  }
  if (line) ctx.fillText(line, x, y)
  return y + lh
}
