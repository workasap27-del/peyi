// Langues, niveaux, profils et politique d'aide.
// Tout ce fichier est partagé entre le client et le serveur (construction du prompt).

export type TargetLang = 'fr' | 'en' | 'es' | 'de' | 'it'
export type HelpLang = 'fr' | 'en' | 'es' | 'de' | 'it' | 'pt' | 'ar' | 'zh'
export type Level = 'A1' | 'A2' | 'B1' | 'B2' | 'C1'
export type ProfileKind = 'etudiant' | 'sportif' | 'curieux' | 'professionnel'

export interface LanguageInfo {
  code: TargetLang
  label: string // nom de la langue dans l'interface (français)
  native: string // nom dans la langue elle-même
  speechCode: string // BCP-47 pour la synthèse et la reconnaissance vocale
}

export const TARGET_LANGUAGES: Record<TargetLang, LanguageInfo> = {
  fr: { code: 'fr', label: 'Français', native: 'français', speechCode: 'fr-FR' },
  en: { code: 'en', label: 'Anglais', native: 'English', speechCode: 'en-GB' },
  es: { code: 'es', label: 'Espagnol', native: 'español', speechCode: 'es-ES' },
  de: { code: 'de', label: 'Allemand', native: 'Deutsch', speechCode: 'de-DE' },
  it: { code: 'it', label: 'Italien', native: 'italiano', speechCode: 'it-IT' },
}

export const HELP_LANGUAGES: Record<HelpLang, string> = {
  fr: 'français',
  en: 'English',
  es: 'español',
  de: 'Deutsch',
  it: 'italiano',
  pt: 'português',
  ar: 'العربية',
  zh: '中文',
}

/** Nom anglais de la langue d'aide, utilisé dans le prompt. */
export const HELP_LANGUAGE_ENGLISH: Record<HelpLang, string> = {
  fr: 'French',
  en: 'English',
  es: 'Spanish',
  de: 'German',
  it: 'Italian',
  pt: 'Portuguese',
  ar: 'Arabic',
  zh: 'Simplified Chinese',
}

export const TARGET_LANGUAGE_ENGLISH: Record<TargetLang, string> = {
  fr: 'French',
  en: 'English (British)',
  es: 'Spanish (Spain)',
  de: 'German',
  it: 'Italian',
}

export interface LevelInfo {
  code: Level
  label: string
  canDo: string // auto-évaluation simple, affichée à l'écran de départ
  speechGuide: string // consigne envoyée au modèle sur la façon de parler
}

export const LEVELS: LevelInfo[] = [
  {
    code: 'A1',
    label: 'Débutant',
    canDo: 'Je connais quelques mots et phrases toutes faites.',
    speechGuide:
      'The learner is a beginner (CEFR A1). Use very short sentences (max ~8 words), present tense, the 500 most common words, one idea per sentence. Speak slowly in writing: no idioms, no slang. If they answer with single words or in another language, accept it warmly and model the correct sentence back.',
  },
  {
    code: 'A2',
    label: 'Élémentaire',
    canDo: 'Je me débrouille pour les échanges simples du quotidien.',
    speechGuide:
      'The learner is elementary (CEFR A2). Use short, simple sentences (max ~12 words), common everyday vocabulary, present/simple past and near future. Avoid idioms. Ask one question at a time.',
  },
  {
    code: 'B1',
    label: 'Intermédiaire',
    canDo: 'Je peux raconter, donner mon avis et me faire comprendre.',
    speechGuide:
      'The learner is intermediate (CEFR B1). Speak naturally but clearly, with everyday expressions, a few common idioms, and varied tenses. Sentences of normal length.',
  },
  {
    code: 'B2',
    label: 'Avancé',
    canDo: 'Je discute avec aisance, même de sujets abstraits.',
    speechGuide:
      'The learner is upper-intermediate (CEFR B2). Speak like a native would with a friendly foreigner: natural rhythm, idioms, some colloquial register, nuance and humour.',
  },
  {
    code: 'C1',
    label: 'Courant',
    canDo: 'Je suis à l’aise, je veux affiner les nuances et le registre.',
    speechGuide:
      'The learner is advanced (CEFR C1). Speak exactly as you would with a native speaker: natural speed, slang where your character would use it, implicit meaning, cultural references.',
  },
]

export interface ProfileInfo {
  kind: ProfileKind
  label: string
  description: string
}

export const PROFILES: ProfileInfo[] = [
  { kind: 'curieux', label: 'Curieux / voyageur', description: 'Vie quotidienne, sorties, rencontres.' },
  { kind: 'etudiant', label: 'Étudiant', description: 'Études, logement, petits boulots, vie sociale.' },
  { kind: 'sportif', label: 'Sportif', description: 'Entraînement, clubs, matchs, compétitions.' },
  { kind: 'professionnel', label: 'Professionnel', description: 'Entretiens, collègues, réunions — selon ton métier.' },
]

/**
 * Comment le jeu aide selon le niveau. L'idée : plus on est débutant, plus l'aide
 * est visible ; plus on avance, plus elle se retire pour ne pas casser l'échange.
 * Le joueur peut toujours la demander.
 */
export interface HelpPolicy {
  autoTranslate: boolean // traduction affichée sous chaque réplique du personnage
  showSuggestions: boolean // idées de réponses visibles d'emblée
  correctionMode: 'every' | 'important' | 'end' // fréquence des corrections
  ttsRate: number // vitesse de la voix du personnage
}

export const HELP_POLICY: Record<Level, HelpPolicy> = {
  A1: { autoTranslate: true, showSuggestions: true, correctionMode: 'every', ttsRate: 0.8 },
  A2: { autoTranslate: false, showSuggestions: true, correctionMode: 'every', ttsRate: 0.88 },
  B1: { autoTranslate: false, showSuggestions: false, correctionMode: 'important', ttsRate: 0.95 },
  B2: { autoTranslate: false, showSuggestions: false, correctionMode: 'important', ttsRate: 1 },
  C1: { autoTranslate: false, showSuggestions: false, correctionMode: 'end', ttsRate: 1.05 },
}

export const LEVEL_ORDER: Level[] = ['A1', 'A2', 'B1', 'B2', 'C1']
export function levelIndex(l: Level): number {
  return LEVEL_ORDER.indexOf(l)
}

export interface LearnerProfile {
  targetLang: TargetLang
  helpLang: HelpLang
  level: Level
  profile: ProfileKind
  job: string // métier libre (« infirmière », « développeur »…), vide si non renseigné
  firstName: string
}

export function isTargetLang(v: unknown): v is TargetLang {
  return typeof v === 'string' && v in TARGET_LANGUAGES
}
export function isHelpLang(v: unknown): v is HelpLang {
  return typeof v === 'string' && v in HELP_LANGUAGES
}
export function isLevel(v: unknown): v is Level {
  return typeof v === 'string' && (LEVEL_ORDER as string[]).includes(v)
}
export function isProfileKind(v: unknown): v is ProfileKind {
  return typeof v === 'string' && PROFILES.some((p) => p.kind === v)
}
