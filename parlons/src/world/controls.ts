// Entrées : clavier + souris sur ordinateur, joystick virtuel + glisser sur écran tactile.

export interface InputState {
  forward: number // -1..1
  strafe: number // -1..1
  run: boolean
  yaw: number // angle caméra (radians)
  pitch: number
  zoom: number
}

export class Controls {
  readonly state: InputState = { forward: 0, strafe: 0, run: false, yaw: 0, pitch: 0.38, zoom: 7 }
  enabled = true
  onInteract: (() => void) | null = null

  private keys = new Set<string>()
  private joy = { id: -1, ox: 0, oy: 0, x: 0, y: 0 }
  private look = { id: -1, x: 0, y: 0 }
  private mouseDrag = false
  private joyEl: HTMLDivElement
  private knobEl: HTMLDivElement

  constructor(surface: HTMLElement) {
    this.joyEl = document.createElement('div')
    this.joyEl.className = 'joystick'
    this.knobEl = document.createElement('div')
    this.knobEl.className = 'joystick-knob'
    this.joyEl.appendChild(this.knobEl)
    document.body.appendChild(this.joyEl)

    window.addEventListener('keydown', this.onKeyDown)
    window.addEventListener('keyup', this.onKeyUp)
    window.addEventListener('blur', () => this.keys.clear())
    surface.addEventListener('pointerdown', this.onPointerDown)
    window.addEventListener('pointermove', this.onPointerMove)
    window.addEventListener('pointerup', this.onPointerUp)
    window.addEventListener('pointercancel', this.onPointerUp)
    surface.addEventListener('wheel', (e) => {
      this.state.zoom = Math.max(3.5, Math.min(14, this.state.zoom + Math.sign(e.deltaY) * 0.8))
    }, { passive: true })
    surface.addEventListener('contextmenu', (e) => e.preventDefault())
  }

  private isTyping(e: KeyboardEvent): boolean {
    const t = e.target as HTMLElement | null
    return !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)
  }

  private onKeyDown = (e: KeyboardEvent) => {
    if (this.isTyping(e)) return
    const k = e.key.toLowerCase()
    if (this.enabled && (k === 'e' || k === 'enter') && !e.repeat) {
      this.onInteract?.()
      e.preventDefault()
      return
    }
    this.keys.add(k)
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault()
  }
  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.key.toLowerCase())
  }

  private onPointerDown = (e: PointerEvent) => {
    if (!this.enabled) return
    if (e.pointerType === 'mouse') {
      this.mouseDrag = true
      this.look = { id: e.pointerId, x: e.clientX, y: e.clientY }
      return
    }
    // Tactile : moitié gauche = déplacement, moitié droite = caméra
    if (e.clientX < window.innerWidth * 0.5 && this.joy.id === -1) {
      this.joy = { id: e.pointerId, ox: e.clientX, oy: e.clientY, x: e.clientX, y: e.clientY }
      this.joyEl.style.display = 'block'
      this.joyEl.style.left = `${e.clientX - 60}px`
      this.joyEl.style.top = `${e.clientY - 60}px`
      this.knobEl.style.transform = 'translate(0px, 0px)'
    } else if (this.look.id === -1) {
      this.look = { id: e.pointerId, x: e.clientX, y: e.clientY }
    }
  }
  private onPointerMove = (e: PointerEvent) => {
    if (e.pointerId === this.joy.id) {
      this.joy.x = e.clientX
      this.joy.y = e.clientY
      const dx = Math.max(-50, Math.min(50, this.joy.x - this.joy.ox))
      const dy = Math.max(-50, Math.min(50, this.joy.y - this.joy.oy))
      this.knobEl.style.transform = `translate(${dx}px, ${dy}px)`
    } else if (e.pointerId === this.look.id && (this.mouseDrag || e.pointerType !== 'mouse')) {
      const dx = e.clientX - this.look.x
      const dy = e.clientY - this.look.y
      this.look.x = e.clientX
      this.look.y = e.clientY
      this.state.yaw -= dx * 0.006
      this.state.pitch = Math.max(0.08, Math.min(1.2, this.state.pitch + dy * 0.004))
    }
  }
  private onPointerUp = (e: PointerEvent) => {
    if (e.pointerId === this.joy.id) {
      this.joy.id = -1
      this.joyEl.style.display = 'none'
    }
    if (e.pointerId === this.look.id) {
      this.look.id = -1
      this.mouseDrag = false
    }
  }

  /** À appeler à chaque image : calcule l'intention de déplacement. */
  update(dt: number) {
    const s = this.state
    if (!this.enabled) {
      s.forward = 0
      s.strafe = 0
      return
    }
    let f = 0
    let r = 0
    const k = this.keys
    if (k.has('z') || k.has('w') || k.has('arrowup')) f += 1
    if (k.has('s') || k.has('arrowdown')) f -= 1
    if (k.has('q') || k.has('a')) r -= 1
    if (k.has('d')) r += 1
    if (k.has('arrowleft')) s.yaw += dt * 2.2
    if (k.has('arrowright')) s.yaw -= dt * 2.2
    s.run = k.has('shift')
    if (this.joy.id !== -1) {
      const dx = (this.joy.x - this.joy.ox) / 50
      const dy = (this.joy.y - this.joy.oy) / 50
      const len = Math.hypot(dx, dy)
      if (len > 0.15) {
        const n = Math.min(1, len)
        f = (-dy / len) * n
        r = (dx / len) * n
        s.run = len > 1.2
      }
    }
    const len = Math.hypot(f, r)
    s.forward = len > 1 ? f / len : f
    s.strafe = len > 1 ? r / len : r
  }

  release() {
    this.keys.clear()
    this.joy.id = -1
    this.look.id = -1
    this.joyEl.style.display = 'none'
  }
}
