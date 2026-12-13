// Localisation du quartier : le même plan devient un quartier français, anglais,
// espagnol, allemand ou italien, avec ses noms de rues, enseignes et habitants.
import type { TargetLang } from './languages'
import type { NpcRole, PlaceId } from './world'

export interface LocalSetting {
  town: string
  townBlurb: string // pour le prompt (anglais)
  currency: string
  streets: { main: string; avenue: string }
  places: Record<PlaceId, string> // enseignes
  names: Record<NpcRole, string>
}

export const SETTINGS: Record<TargetLang, LocalSetting> = {
  fr: {
    town: 'Évreux — centre-ville',
    townBlurb: 'a town-centre neighbourhood in Évreux, Normandy, France (about an hour from Paris by train)',
    currency: 'euros',
    streets: { main: 'rue de la République', avenue: 'avenue de la Gare' },
    places: {
      cafe: 'Café du Commerce', bakery: 'Boulangerie Lemaire', pharmacy: 'Pharmacie du Centre', bookshop: 'Librairie La Page',
      gym: 'Salle Évreux Fitness', coworking: 'Espace coworking Le Quai', jobcenter: 'Agence Emploi & Avenir', market: 'Marché couvert',
      station: 'Gare d’Évreux', park: 'Jardin public', square: 'place du Marché',
    },
    names: {
      waiter: 'Karim', baker: 'Mme Lemaire', pharmacist: 'Dr Awa Diallo', bookseller: 'Chloé', coach: 'Yannick', colleague: 'Julien',
      recruiter: 'Sophie Marchand', vendor: 'Gérard', stationAgent: 'Mme Petit', retiree: 'Monsieur Robert',
      passerbyA: 'Inès', passerbyB: 'Lucas', passerbyC: 'Moussa',
    },
  },
  en: {
    town: 'Reading — town centre',
    townBlurb: 'a town-centre neighbourhood in Reading, Berkshire, England (about 25 minutes from London by train)',
    currency: 'pounds',
    streets: { main: 'High Street', avenue: 'Station Road' },
    places: {
      cafe: 'The Corner Café', bakery: 'Baker & Sons', pharmacy: 'High Street Pharmacy', bookshop: 'Page Turner Books',
      gym: 'Reading Fit Gym', coworking: 'The Wharf Coworking', jobcenter: 'Jobs & Futures', market: 'Market Stalls',
      station: 'Reading Station', park: 'Victoria Park', square: 'Market Square',
    },
    names: {
      waiter: 'Tom', baker: 'Mrs Baker', pharmacist: 'Priya Shah', bookseller: 'Chloe', coach: 'Marcus', colleague: 'James',
      recruiter: 'Sarah Collins', vendor: 'Dave', stationAgent: 'Mrs Patel', retiree: 'Mr Robertson',
      passerbyA: 'Aisha', passerbyB: 'Liam', passerbyC: 'Kwame',
    },
  },
  es: {
    town: 'Salamanca — centro',
    townBlurb: 'a neighbourhood in the centre of Salamanca, Spain (a lively university town)',
    currency: 'euros',
    streets: { main: 'calle Mayor', avenue: 'avenida de la Estación' },
    places: {
      cafe: 'Café Central', bakery: 'Panadería Ruiz', pharmacy: 'Farmacia del Centro', bookshop: 'Librería La Página',
      gym: 'Gimnasio Salamanca Sport', coworking: 'Coworking El Muelle', jobcenter: 'Agencia Empleo y Futuro', market: 'Mercado',
      station: 'Estación de Salamanca', park: 'Parque de la Alamedilla', square: 'plaza del Mercado',
    },
    names: {
      waiter: 'Javi', baker: 'Doña Carmen', pharmacist: 'Lucía Fernández', bookseller: 'Marta', coach: 'Álvaro', colleague: 'Pablo',
      recruiter: 'Elena Martín', vendor: 'Paco', stationAgent: 'Señora Gómez', retiree: 'Don Antonio',
      passerbyA: 'Nerea', passerbyB: 'Diego', passerbyC: 'Samuel',
    },
  },
  de: {
    town: 'Freiburg — Innenstadt',
    townBlurb: 'a neighbourhood in the centre of Freiburg im Breisgau, Germany (a green university city)',
    currency: 'Euro',
    streets: { main: 'Hauptstraße', avenue: 'Bahnhofstraße' },
    places: {
      cafe: 'Café am Markt', bakery: 'Bäckerei Huber', pharmacy: 'Stadt-Apotheke', bookshop: 'Buchhandlung Seitenweise',
      gym: 'Fitnessstudio FreiFit', coworking: 'Coworking Kai', jobcenter: 'Agentur Arbeit & Zukunft', market: 'Wochenmarkt',
      station: 'Hauptbahnhof Freiburg', park: 'Stadtgarten', square: 'Marktplatz',
    },
    names: {
      waiter: 'Lukas', baker: 'Frau Huber', pharmacist: 'Dr. Leyla Yilmaz', bookseller: 'Lena', coach: 'Jonas', colleague: 'Felix',
      recruiter: 'Anja Becker', vendor: 'Herr Schmid', stationAgent: 'Frau Wagner', retiree: 'Herr Krüger',
      passerbyA: 'Mia', passerbyB: 'Ben', passerbyC: 'Emre',
    },
  },
  it: {
    town: 'Bologna — centro',
    townBlurb: 'a neighbourhood in the centre of Bologna, Italy (famous for its food and its university)',
    currency: 'euro',
    streets: { main: 'via Roma', avenue: 'viale della Stazione' },
    places: {
      cafe: 'Bar Centrale', bakery: 'Forno Rossi', pharmacy: 'Farmacia Centrale', bookshop: 'Libreria La Pagina',
      gym: 'Palestra Bologna Fit', coworking: 'Coworking Il Molo', jobcenter: 'Agenzia Lavoro e Futuro', market: 'Mercato',
      station: 'Stazione di Bologna', park: 'Giardini Margherita', square: 'piazza del Mercato',
    },
    names: {
      waiter: 'Marco', baker: 'Signora Rossi', pharmacist: 'Dott.ssa Giulia Conti', bookseller: 'Sara', coach: 'Davide', colleague: 'Matteo',
      recruiter: 'Francesca Bianchi', vendor: 'Gino', stationAgent: 'Signora Ferri', retiree: 'Signor Bruno',
      passerbyA: 'Aurora', passerbyB: 'Leonardo', passerbyC: 'Youssef',
    },
  },
}

/** Personnalités, communes à toutes les langues (en anglais pour le modèle). */
export interface NpcPersona {
  roleLabelFr: string // affiché au joueur
  gender: 'f' | 'm'
  age: number
  persona: string
  knows: string // ce que le personnage sait / peut faire dans le monde
}

export const PERSONAS: Record<NpcRole, NpcPersona> = {
  waiter: {
    roleLabelFr: 'Serveur du café', gender: 'm', age: 27,
    persona: 'Friendly, quick, a bit of a joker, huge football and basketball fan who always has an opinion on last night’s match. Busy at peak hours but always takes a minute to chat.',
    knows: 'The café menu: espresso 1.80, coffee with milk 2.80, tea 2.50, hot chocolate 3.20, fresh orange juice 3.90, croissant 1.40, sandwich 5.50, salad of the day 9.00, local cider 4.00 (adapt names to the country and use the local currency). Card payment accepted from 2 units. Wi-Fi password is written on the receipt.',
  },
  baker: {
    roleLabelFr: 'Boulangère', gender: 'f', age: 54,
    persona: 'Warm, proud of her bread, chatty with regulars, slightly old-fashioned politeness. Gets up at 4 am every day.',
    knows: 'Breads and pastries typical of the country with realistic local prices; what is made with butter, which items contain nuts or gluten; that she can take orders for a birthday cake 48 hours in advance.',
  },
  pharmacist: {
    roleLabelFr: 'Pharmacienne', gender: 'f', age: 41,
    persona: 'Calm, precise, reassuring, asks careful follow-up questions. Never diagnoses serious conditions: she recommends seeing a doctor when needed.',
    knows: 'Over-the-counter remedies for common issues (cold, sore throat, headache, small cuts, sunburn, allergies), dosages written on the box, when to see a doctor, where the nearest GP and emergency numbers are. Never give real medical advice beyond common OTC basics; this is a role-play.',
  },
  bookseller: {
    roleLabelFr: 'Libraire (étudiante)', gender: 'f', age: 22,
    persona: 'University student working part-time at the bookshop. Enthusiastic about novels, comics and manga, knows student life well (housing, cheap places to eat, the student union, part-time jobs).',
    knows: 'Can recommend books by genre and level, order a book in 2 days, advise on student life in town and how university enrolment works in general.',
  },
  coach: {
    roleLabelFr: 'Coach sportif', gender: 'm', age: 33,
    persona: 'Energetic, motivating, direct, former semi-pro athlete. Uses sport vocabulary naturally and loves talking about training, nutrition and the local club’s results.',
    knows: 'Gym memberships: monthly 29, yearly 290, students 19/month; classes (cardio, boxing, yoga, cross-training) with a weekly schedule; free trial session; local running club meets Sunday 9 am in the park.',
  },
  colleague: {
    roleLabelFr: 'Collègue de bureau', gender: 'm', age: 35,
    persona: 'Your colleague at the coworking space where you both work for the same small company. Nice, a little stressed by deadlines, likes small talk about weekends and series. Adapts the shared work context to the learner’s job.',
    knows: 'There is a team meeting on Thursday at 10 am, a project deadline next Friday, and the coffee machine on the 2nd floor is broken. He can invent plausible details about the team consistent with the learner’s job.',
  },
  recruiter: {
    roleLabelFr: 'Conseillère emploi / recruteuse', gender: 'f', age: 45,
    persona: 'Professional, benevolent but demanding. Runs mock job interviews and gives honest feedback. Knows the local job market.',
    knows: 'How job interviews work in this country (typical questions, etiquette, CV norms), student jobs and internships available locally, and can run a realistic interview for the learner’s actual job.',
  },
  vendor: {
    roleLabelFr: 'Maraîcher du marché', gender: 'm', age: 60,
    persona: 'Loud, funny, generous, gives tastes of fruit, loves to share recipes, sometimes rounds prices down for nice customers.',
    knows: 'Seasonal fruit and vegetables with prices per kilo in local currency, where they come from (local farms), simple recipes.',
  },
  stationAgent: {
    roleLabelFr: 'Agente de la gare', gender: 'f', age: 50,
    persona: 'Efficient, polite, a bit formal, speaks clearly. Patient with travellers.',
    knows: 'Trains to the capital roughly every hour (first at 6:10, last at 22:40), journey time and realistic ticket prices for the country, platforms 1–3, local bus lines stop in front of the station, ticket machines accept cards, discount cards for under-27s.',
  },
  retiree: {
    roleLabelFr: 'Retraité du quartier', gender: 'm', age: 76,
    persona: 'Former teacher who has lived in the neighbourhood all his life. Curious, talkative, nostalgic, loves telling how the neighbourhood has changed. Very kind to newcomers.',
    knows: 'The neighbourhood layout perfectly and gives precise directions, local history anecdotes (keep them plausible and generic, do not invent precise historical facts), the best places in the area.',
  },
  passerbyA: {
    roleLabelFr: 'Passante', gender: 'f', age: 29,
    persona: 'Nurse on her way home after a night shift, tired but friendly, in a slight hurry.',
    knows: 'The neighbourhood well; can give directions.',
  },
  passerbyB: {
    roleLabelFr: 'Passant', gender: 'm', age: 19,
    persona: 'First-year student, relaxed, uses young people’s slang at higher levels, into video games and music.',
    knows: 'The neighbourhood roughly (sometimes hesitates on directions); student life.',
  },
  passerbyC: {
    roleLabelFr: 'Passant', gender: 'm', age: 38,
    persona: 'Delivery cyclist taking a break, sporty, cheerful, knows every street.',
    knows: 'Every street and shortcut; the best places to eat nearby.',
  },
}
