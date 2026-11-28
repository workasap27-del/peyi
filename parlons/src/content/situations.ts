// Situations de la vie réelle. Une situation = un objectif concret avec un personnage.
// Les objectifs « talk » sont évalués par l'IA à chaque tour ; les objectifs « reach »
// sont validés par le jeu quand le joueur arrive physiquement au lieu.
import type { Level, ProfileKind } from './languages'
import { levelIndex } from './languages'
import type { NpcRole, PlaceId } from './world'

export interface Objective {
  id: string
  label: string // affiché au joueur (français)
  kind: 'talk' | 'reach'
  check?: string // critère pour l'IA (anglais), pour les objectifs « talk »
  place?: PlaceId // pour les objectifs « reach »
}

export interface Situation {
  id: string
  npc: NpcRole
  title: string
  brief: string // consigne affichée au joueur
  scenario: string // contexte pour l'IA (anglais)
  profiles: ProfileKind[] | 'all'
  minLevel: Level
  objectives: Objective[]
}

const FREE_PREFIX = 'free:'

export const SITUATIONS: Situation[] = [
  {
    id: 'cafe-order', npc: 'waiter', title: 'Commander au café', profiles: 'all', minLevel: 'A1',
    brief: 'Tu t’installes en terrasse. Salue le serveur, commande une boisson et quelque chose à manger, puis demande l’addition.',
    scenario: 'The learner sits on the terrace. You come to take the order. Mid-conversation, mention that one item they ordered is sold out today and offer an alternative.',
    objectives: [
      { id: 'greet', label: 'Saluer', kind: 'talk', check: 'The learner greeted the waiter.' },
      { id: 'order', label: 'Commander une boisson et à manger', kind: 'talk', check: 'The learner ordered at least one drink and one food item (an alternative after the sold-out item counts).' },
      { id: 'bill', label: 'Demander l’addition et payer', kind: 'talk', check: 'The learner asked for the bill or how much it costs, and said how they will pay.' },
    ],
  },
  {
    id: 'cafe-match', npc: 'waiter', title: 'Débriefer le match d’hier', profiles: ['sportif', 'curieux'], minLevel: 'A2',
    brief: 'Le serveur regarde le résumé du match d’hier sur son téléphone. Lance la discussion, donne ton avis et défends-le.',
    scenario: 'Last night the local team lost 2–1 in the last minute after a controversial refereeing decision. You are frustrated. You have strong opinions and you playfully disagree with whatever the learner thinks, so they have to argue.',
    objectives: [
      { id: 'opinion', label: 'Donner ton avis sur le match', kind: 'talk', check: 'The learner expressed a personal opinion about the match or the decision.' },
      { id: 'argue', label: 'Justifier ou contredire', kind: 'talk', check: 'The learner justified their opinion or disagreed with you with at least one reason.' },
      { id: 'next', label: 'Parler du prochain match', kind: 'talk', check: 'The learner talked about the next match (prediction, plans to watch it, etc.).' },
    ],
  },
  {
    id: 'bakery-party', npc: 'baker', title: 'Acheter pour un goûter', profiles: 'all', minLevel: 'A1',
    brief: 'Tu reçois 6 amis cet après-midi. Achète du pain et des pâtisseries en précisant les quantités, et vérifie qu’un ami allergique aux noix pourra manger.',
    scenario: 'The learner is buying for a small party of 7 people. One of their friends is allergic to nuts — be ready to answer precisely about ingredients.',
    objectives: [
      { id: 'quantities', label: 'Demander des produits avec les quantités', kind: 'talk', check: 'The learner asked for at least two products with explicit quantities.' },
      { id: 'allergy', label: 'Vérifier l’allergie aux noix', kind: 'talk', check: 'The learner asked whether something contains nuts or mentioned the allergy.' },
      { id: 'pay', label: 'Demander le prix total et payer', kind: 'talk', check: 'The learner asked the total price or paid.' },
    ],
  },
  {
    id: 'pharmacy-cold', npc: 'pharmacist', title: 'Se soigner à la pharmacie', profiles: 'all', minLevel: 'A2',
    brief: 'Tu as mal à la gorge et un peu de fièvre depuis hier. Explique tes symptômes et assure-toi de bien comprendre comment prendre le médicament.',
    scenario: 'The learner has a sore throat and slight fever since yesterday. Ask about symptoms, duration and allergies. Recommend common lozenges and paracetamol-type medicine with a clear dosage, and say when to see a doctor.',
    objectives: [
      { id: 'symptoms', label: 'Décrire tes symptômes', kind: 'talk', check: 'The learner described at least one symptom.' },
      { id: 'since', label: 'Dire depuis quand', kind: 'talk', check: 'The learner said since when they have the symptoms.' },
      { id: 'dosage', label: 'Reformuler la posologie pour vérifier', kind: 'talk', check: 'The learner repeated or asked to confirm how often / how much to take the medicine.' },
    ],
  },
  {
    id: 'directions-pharmacy', npc: 'retiree', title: 'Demander son chemin', profiles: 'all', minLevel: 'A1',
    brief: 'Tu cherches une pharmacie. Demande poliment ton chemin au monsieur sur le banc, puis rends-toi-y vraiment.',
    scenario: 'The learner is lost and looking for a pharmacy. Give clear, accurate directions based on the neighbourhood layout, then chat a little if they want. If they did not understand, explain again differently.',
    objectives: [
      { id: 'ask', label: 'Demander poliment le chemin', kind: 'talk', check: 'The learner politely asked where the pharmacy is or how to get there.' },
      { id: 'confirm', label: 'Vérifier que tu as compris', kind: 'talk', check: 'The learner repeated the directions, asked a clarifying question, or confirmed they understood.' },
      { id: 'go', label: 'Aller jusqu’à la pharmacie', kind: 'reach', place: 'pharmacy' },
    ],
  },
  {
    id: 'park-history', npc: 'retiree', title: 'Découvrir l’histoire du quartier', profiles: 'all', minLevel: 'B1',
    brief: 'Le monsieur sur le banc connaît le quartier depuis toujours. Fais-le parler de ce qui a changé et compare avec chez toi.',
    scenario: 'Tell how the neighbourhood has changed since your childhood (shops that closed, the market, the youth). Ask the learner about where they come from and compare.',
    objectives: [
      { id: 'ask-past', label: 'L’interroger sur le passé', kind: 'talk', check: 'The learner asked about the past or how things changed.' },
      { id: 'compare', label: 'Comparer avec ta ville / ton pays', kind: 'talk', check: 'The learner compared with their own town or country.' },
      { id: 'react', label: 'Réagir avec nuance (accord, surprise, regret)', kind: 'talk', check: 'The learner reacted with a nuanced emotion or opinion to one of your stories.' },
    ],
  },
  {
    id: 'book-gift', npc: 'bookseller', title: 'Trouver un cadeau', profiles: 'all', minLevel: 'A1',
    brief: 'C’est l’anniversaire d’un ami. Décris ce qu’il aime et trouve un livre avec l’aide de la libraire, sans dépasser 20.',
    scenario: 'The learner needs a gift for a friend. Ask about the friend’s tastes and propose 2–3 options with prices. Offer gift wrapping.',
    objectives: [
      { id: 'describe', label: 'Décrire les goûts de ton ami', kind: 'talk', check: 'The learner described what their friend likes.' },
      { id: 'budget', label: 'Donner ton budget', kind: 'talk', check: 'The learner mentioned a budget or asked the price.' },
      { id: 'choose', label: 'Choisir un livre', kind: 'talk', check: 'The learner chose one of the books.' },
    ],
  },
  {
    id: 'book-student', npc: 'bookseller', title: 'S’installer comme étudiant', profiles: ['etudiant'], minLevel: 'A2',
    brief: 'Tu viens d’arriver pour tes études. La libraire est étudiante : demande-lui des conseils pour te loger et trouver un petit boulot.',
    scenario: 'The learner just arrived to study here. Share tips like a fellow student would: housing (student residences, flatshares, prices), cheap places to eat, part-time jobs, student discounts.',
    objectives: [
      { id: 'studies', label: 'Présenter tes études', kind: 'talk', check: 'The learner said what or where they study.' },
      { id: 'housing', label: 'Demander des conseils pour te loger', kind: 'talk', check: 'The learner asked about housing.' },
      { id: 'job', label: 'Demander comment trouver un petit boulot', kind: 'talk', check: 'The learner asked about part-time jobs.' },
    ],
  },
  {
    id: 'gym-signup', npc: 'coach', title: 'S’inscrire à la salle', profiles: 'all', minLevel: 'A2',
    brief: 'Tu veux t’inscrire. Demande les tarifs et les horaires des cours, et réserve une séance d’essai.',
    scenario: 'The learner wants to join the gym. Ask about their goals and experience. Explain prices and classes, propose a free trial session and ask for a day and time.',
    objectives: [
      { id: 'prices', label: 'Demander les tarifs', kind: 'talk', check: 'The learner asked about prices or memberships.' },
      { id: 'schedule', label: 'Demander les horaires des cours', kind: 'talk', check: 'The learner asked about class times or opening hours.' },
      { id: 'trial', label: 'Réserver une séance d’essai (jour + heure)', kind: 'talk', check: 'The learner booked a trial with a day and a time.' },
    ],
  },
  {
    id: 'gym-coach', npc: 'coach', title: 'Préparer une compétition', profiles: ['sportif'], minLevel: 'B1',
    brief: 'Tu prépares une course de 10 km dans 6 semaines (ou ta propre compétition). Construis un plan d’entraînement avec le coach.',
    scenario: 'The learner prepares a competition in 6 weeks (a 10 km run unless they mention their own sport). Challenge them on their current level, schedule, recovery and nutrition. Push back if their plan is unrealistic.',
    objectives: [
      { id: 'level', label: 'Décrire ton niveau actuel', kind: 'talk', check: 'The learner described their current level or training habits.' },
      { id: 'plan', label: 'Négocier un planning réaliste', kind: 'talk', check: 'The learner discussed a weekly training schedule with you.' },
      { id: 'recovery', label: 'Parler récupération ou nutrition', kind: 'talk', check: 'The learner talked about recovery, sleep, injuries or nutrition.' },
    ],
  },
  {
    id: 'cowork-monday', npc: 'colleague', title: 'Lundi matin entre collègues', profiles: ['professionnel', 'curieux', 'etudiant'], minLevel: 'A2',
    brief: 'Lundi, 9 h. Ton collègue arrive. Discute de votre week-end, puis organisez-vous pour la réunion de jeudi.',
    scenario: 'Monday 9 am small talk. Ask about their weekend, share yours. Then mention Thursday’s team meeting and ask them to prepare a short update related to their job.',
    objectives: [
      { id: 'weekend', label: 'Raconter ton week-end (au passé)', kind: 'talk', check: 'The learner told something about their weekend using a past tense.' },
      { id: 'ask-back', label: 'Lui poser une question en retour', kind: 'talk', check: 'The learner asked the colleague a question about himself.' },
      { id: 'meeting', label: 'T’organiser pour la réunion de jeudi', kind: 'talk', check: 'The learner agreed on something concrete for Thursday’s meeting.' },
    ],
  },
  {
    id: 'cowork-deadline', npc: 'colleague', title: 'Négocier une échéance', profiles: ['professionnel'], minLevel: 'B1',
    brief: 'Ton collègue te demande de finir ta partie du projet pour mercredi au lieu de vendredi. Ce n’est pas possible : refuse poliment et propose une solution.',
    scenario: 'You need the learner’s part of the project by Wednesday instead of Friday because the client moved the deadline. Insist a bit. Accept a reasonable compromise only if the learner proposes one diplomatically.',
    objectives: [
      { id: 'refuse', label: 'Refuser poliment', kind: 'talk', check: 'The learner politely declined or expressed that the deadline is a problem.' },
      { id: 'explain', label: 'Expliquer pourquoi', kind: 'talk', check: 'The learner explained their constraints.' },
      { id: 'compromise', label: 'Proposer un compromis', kind: 'talk', check: 'The learner proposed a concrete compromise (partial delivery, help, priorities, new date).' },
    ],
  },
  {
    id: 'job-interview', npc: 'recruiter', title: 'Simulation d’entretien d’embauche', profiles: ['professionnel', 'etudiant'], minLevel: 'B1',
    brief: 'Entretien pour un poste dans ton métier. Présente ton parcours, réponds aux questions et pose au moins une question à la recruteuse.',
    scenario: 'Run a realistic job interview for a position matching the learner’s job (or a student internship if they have no job). Ask classic questions one at a time: introduce yourself, a past difficulty, strengths/weaknesses, why us. Stay in character; do not give feedback during the interview.',
    objectives: [
      { id: 'pitch', label: 'Présenter ton parcours', kind: 'talk', check: 'The learner presented their background and experience.' },
      { id: 'example', label: 'Raconter une expérience concrète', kind: 'talk', check: 'The learner told a concrete example from their experience (situation, action, result).' },
      { id: 'question', label: 'Poser une question pertinente', kind: 'talk', check: 'The learner asked a relevant question about the job or the company.' },
    ],
  },
  {
    id: 'job-student', npc: 'recruiter', title: 'Trouver un job étudiant', profiles: ['etudiant', 'curieux'], minLevel: 'A2',
    brief: 'Tu cherches un job pour le week-end. Explique tes disponibilités et ce que tu sais faire.',
    scenario: 'The learner looks for a weekend job. Ask about availability, experience and languages spoken. Propose two concrete local offers (e.g. café server, shop assistant) with hours and pay.',
    objectives: [
      { id: 'availability', label: 'Donner tes disponibilités', kind: 'talk', check: 'The learner gave their availability.' },
      { id: 'skills', label: 'Dire ce que tu sais faire', kind: 'talk', check: 'The learner described skills or experience.' },
      { id: 'pick', label: 'Choisir une offre et demander la suite', kind: 'talk', check: 'The learner chose an offer or asked what the next step is.' },
    ],
  },
  {
    id: 'market-shopping', npc: 'vendor', title: 'Faire son marché', profiles: 'all', minLevel: 'A1',
    brief: 'Tu veux cuisiner ce soir. Achète des fruits et légumes de saison et demande une idée de recette.',
    scenario: 'The learner shops for dinner. Offer a taste, suggest seasonal products, give a simple recipe idea when asked.',
    objectives: [
      { id: 'buy', label: 'Acheter au moins deux produits (avec quantités)', kind: 'talk', check: 'The learner asked for at least two products with quantities or weights.' },
      { id: 'recipe', label: 'Demander une idée de recette', kind: 'talk', check: 'The learner asked for a recipe or how to cook something.' },
      { id: 'price', label: 'Demander combien ça fait', kind: 'talk', check: 'The learner asked the price.' },
    ],
  },
  {
    id: 'station-ticket', npc: 'stationAgent', title: 'Prendre le train', profiles: 'all', minLevel: 'A2',
    brief: 'Tu dois être dans la capitale demain avant 10 h. Achète le bon billet et demande le quai.',
    scenario: 'The learner needs to be in the capital tomorrow before 10 am. Ask questions to find the right train (one-way or return, discount card, time). Give platform and price.',
    objectives: [
      { id: 'when', label: 'Dire quand tu veux partir / arriver', kind: 'talk', check: 'The learner said when they want to travel or arrive.' },
      { id: 'ticket', label: 'Choisir un billet (aller simple ou retour)', kind: 'talk', check: 'The learner specified one-way or return, or bought a ticket.' },
      { id: 'platform', label: 'Demander le quai ou l’heure de départ', kind: 'talk', check: 'The learner asked the platform or departure time.' },
    ],
  },
]

export function freeSituationId(npc: NpcRole): string {
  return `${FREE_PREFIX}${npc}`
}

export function isFreeSituation(id: string): boolean {
  return id.startsWith(FREE_PREFIX)
}

export function getSituation(id: string): Situation | undefined {
  return SITUATIONS.find((s) => s.id === id)
}

/**
 * Situations proposées par un personnage, triées pour le joueur :
 * d'abord celles de son profil et de son niveau, puis les autres (toujours accessibles :
 * on ne bloque jamais l'exploration).
 */
export function situationsFor(npc: NpcRole, profile: ProfileKind, level: Level): { situation: Situation; recommended: boolean; tooHard: boolean }[] {
  return SITUATIONS.filter((s) => s.npc === npc)
    .map((s) => {
      const matchesProfile = s.profiles === 'all' || s.profiles.includes(profile)
      const tooHard = levelIndex(s.minLevel) > levelIndex(level) + 1
      return { situation: s, recommended: matchesProfile && !tooHard, tooHard }
    })
    .sort((a, b) => Number(b.recommended) - Number(a.recommended))
}
