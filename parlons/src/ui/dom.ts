// Petit utilitaire de création d'éléments DOM (sans framework, pour rester léger sur mobile).
type Child = Node | string | null | undefined | false
type Attrs = Record<string, string | number | boolean | EventListener | undefined>

export function h<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Attrs = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag)
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === false) continue
    if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v)
    else if (k === 'class') el.className = String(v)
    else if (v === true) el.setAttribute(k, '')
    else el.setAttribute(k, String(v))
  }
  for (const c of children) if (c !== null && c !== undefined && c !== false) el.append(c)
  return el
}

export function clear(el: Element) {
  while (el.firstChild) el.removeChild(el.firstChild)
}

export function toast(text: string, kind: 'info' | 'success' | 'warn' = 'info', ms = 3200) {
  let box = document.querySelector<HTMLDivElement>('.toasts')
  if (!box) {
    box = h('div', { class: 'toasts', 'aria-live': 'polite' })
    document.body.append(box)
  }
  const t = h('div', { class: `toast toast-${kind}` }, text)
  box.append(t)
  setTimeout(() => t.classList.add('out'), ms)
  setTimeout(() => t.remove(), ms + 400)
}

export function modal(title: string, body: Node, opts: { onClose?: () => void; wide?: boolean } = {}): () => void {
  const close = () => {
    overlay.remove()
    document.removeEventListener('keydown', onKey)
    opts.onClose?.()
  }
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') close()
  }
  const overlay = h(
    'div',
    { class: 'modal-overlay', onclick: ((e: Event) => e.target === overlay && close()) as EventListener },
    h(
      'div',
      { class: `modal${opts.wide ? ' modal-wide' : ''}`, role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
      h('div', { class: 'modal-head' }, h('h2', {}, title), h('button', { class: 'icon-btn', 'aria-label': 'Fermer', onclick: (() => close()) as EventListener }, '✕')),
      h('div', { class: 'modal-body' }, body),
    ),
  )
  document.body.append(overlay)
  document.addEventListener('keydown', onKey)
  return close
}
