// Écran de départ : langue, niveau, profil.
import {
  HELP_LANGUAGES,
  LEVELS,
  PROFILES,
  TARGET_LANGUAGES,
  type HelpLang,
  type LearnerProfile,
  type Level,
  type ProfileKind,
  type TargetLang,
} from '../content/languages'
import { SETTINGS } from '../content/settings'
import { h } from './dom'

export function showSetup(root: HTMLElement, initial: LearnerProfile | null): Promise<LearnerProfile> {
  return new Promise((resolve) => {
    const p: LearnerProfile = initial ?? { targetLang: 'fr', helpLang: 'en', level: 'A2', profile: 'curieux', job: '', firstName: '' }

    const cardGroup = <T extends string>(name: string, items: { value: T; title: string; sub: string }[], current: T, onPick: (v: T) => void) => {
      const wrap = h('div', { class: 'cards', role: 'radiogroup', 'aria-label': name })
      const render = (sel: T) => {
        wrap.replaceChildren(
          ...items.map((it) =>
            h(
              'button',
              {
                type: 'button',
                class: `card${it.value === sel ? ' selected' : ''}`,
                role: 'radio',
                'aria-checked': String(it.value === sel),
                onclick: (() => {
                  onPick(it.value)
                  render(it.value)
                }) as EventListener,
              },
              h('strong', {}, it.title),
              h('span', {}, it.sub),
            ),
          ),
        )
      }
      render(current)
      return wrap
    }

    const jobField = h('input', { type: 'text', maxlength: 60, placeholder: 'ex. infirmière, développeur, cuisinier…', value: p.job })
    const jobLabel = h('label', { class: 'field' }, h('span', {}, 'Ton métier ou tes études (pour adapter les situations)'), jobField)
    const nameField = h('input', { type: 'text', maxlength: 30, placeholder: 'Facultatif', value: p.firstName, autocomplete: 'given-name' })
    const helpSelect = h(
      'select',
      { 'aria-label': 'Langue d’aide' },
      ...(Object.entries(HELP_LANGUAGES) as [HelpLang, string][]).map(([code, label]) => {
        const o = h('option', { value: code }, label)
        if (code === p.helpLang) o.selected = true
        return o
      }),
    )
    const updateJob = () => {
      jobLabel.style.display = p.profile === 'professionnel' || p.profile === 'etudiant' ? '' : 'none'
    }

    const start = h('button', { type: 'submit', class: 'primary big' }, 'Entrer dans le quartier →')
    const form = h(
      'form',
      { class: 'setup' },
      h('header', { class: 'setup-head' }, h('h1', {}, 'Parlons'), h('p', {}, 'Explore un quartier, parle à ses habitants, apprends en vivant de vraies situations.')),
      h('section', {}, h('h2', {}, '1. Quelle langue veux-tu pratiquer ?'),
        cardGroup('Langue cible', (Object.keys(TARGET_LANGUAGES) as TargetLang[]).map((c) => ({ value: c, title: TARGET_LANGUAGES[c].label, sub: SETTINGS[c].town })), p.targetLang, (v) => (p.targetLang = v))),
      h('section', {}, h('h2', {}, '2. Ton niveau'),
        cardGroup('Niveau', LEVELS.map((l) => ({ value: l.code, title: `${l.code} · ${l.label}`, sub: l.canDo })), p.level, (v: Level) => (p.level = v))),
      h('section', {}, h('h2', {}, '3. Ce qui te concerne'),
        cardGroup('Profil', PROFILES.map((x) => ({ value: x.kind, title: x.label, sub: x.description })), p.profile, (v: ProfileKind) => {
          p.profile = v
          updateJob()
        }),
        jobLabel),
      h('section', { class: 'row' },
        h('label', { class: 'field' }, h('span', {}, 'Ton prénom'), nameField),
        h('label', { class: 'field' }, h('span', {}, 'Langue des traductions et explications'), helpSelect)),
      start,
      h('p', { class: 'fine' }, 'Le dialogue est généré par une IA : les personnages peuvent se tromper. Tes réglages restent dans ce navigateur.'),
    )
    form.addEventListener('submit', (e) => {
      e.preventDefault()
      p.job = jobField.value.trim()
      p.firstName = nameField.value.trim()
      p.helpLang = helpSelect.value as HelpLang
      root.replaceChildren()
      resolve(p)
    })
    updateJob()
    root.replaceChildren(form)
  })
}
