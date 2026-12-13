# Parlons — apprendre une langue en monde ouvert

Un quartier à explorer, des habitants à qui parler librement, et un apprentissage qui se fait
en utilisant la langue dans des situations concrètes.

Ce dossier est **indépendant de l'application Péyi** (racine du dépôt) : son propre `package.json`,
son propre build et son propre déploiement.

## Ce que fait cette première version

| Pilier du projet | Ce qui est en place |
|---|---|
| Se déplacer vraiment dans le décor | Quartier 3D (Three.js) : place, rues, café, boulangerie, pharmacie, librairie, salle de sport, coworking, agence emploi, marché, gare, parc. Clavier (ZQSD/WASD, flèches, Maj), souris, joystick tactile. Collisions, mini-carte. |
| Parler à tout moment, par écrit ou à voix haute | 13 habitants (dont 3 passants qui marchent). On s'approche, on appuie sur E (ou on touche le bouton). Saisie texte ou micro (Web Speech API). Les personnages répondent à voix haute. |
| Des personnages qui comprennent et réagissent | Dialogue généré par Claude à chaque tour, pas d'arbre de réponses. Le serveur construit le personnage (personnalité, ce qu'il sait, plan du quartier pour indiquer le chemin), la situation et le niveau ; la sortie est structurée (réplique, traduction, émotion, objectifs atteints, correction, idées de réponses, vocabulaire). |
| Plusieurs langues et niveaux | Français, anglais, espagnol, allemand, italien. Niveaux A1 → C1 : vocabulaire, longueur des phrases et débit de la voix s'adaptent. Langue d'aide au choix (8 langues). Le même plan devient Évreux, Reading, Salamanque, Fribourg ou Bologne, avec enseignes, rues, habitants et monnaie locaux. |
| Adapter aux profils | Curieux, étudiant, sportif, professionnel (+ métier libre). 16 situations réelles (commander, demander son chemin puis s'y rendre, pharmacie, débriefer un match, s'inscrire à la salle, préparer une compétition, entretien d'embauche dans son métier, négocier une échéance avec un collègue…). Les situations du profil sont mises en avant, rien n'est verrouillé. Discussion libre avec tout le monde. |
| Aider sans interrompre | Corrections discrètes (💡 sur ta bulle, à ouvrir si tu veux), dosées selon le niveau (toutes en A1, importantes seulement en B1-B2, à la fin en C1). Sous chaque réplique : 🔊 réécouter, 🐢 lentement, 🌐 traduire, ↺ plus simple, ? expliquer. 💡 idées de réponses. 🎯 entraînement de prononciation. Bilan en fin de situation, carnet de vocabulaire et de corrections. |
| VR | Bouton « Enter VR » si un casque WebXR est détecté : vue à la première personne, stick gauche pour marcher, stick droit pour tourner, gâchette pour parler, répliques affichées sur un panneau 3D. **Expérimental, non testé sur casque.** |

## Lancer en local

```bash
cd parlons
npm install
cp .env.example .env       # puis renseigner ANTHROPIC_API_KEY
npm run dev                # http://localhost:5173
```

Sans clé, le quartier est explorable mais les personnages affichent que le dialogue n'est pas configuré.

```bash
npm test                   # tests unitaires (contenu, prompts, protocole, collisions, prononciation)
npm run typecheck
npm run build
```

## Déployer (Vercel)

Créer un projet Vercel dont le **Root Directory** est `parlons`, et définir `ANTHROPIC_API_KEY`
dans les variables d'environnement. `api/chat.ts` devient la fonction `/api/chat`.

## Architecture

```
parlons/
├── api/chat.ts            Fonction serverless Vercel (POST /api/chat)
├── server/
│   ├── chat.ts            Validation, limitation de débit, appel à Claude, nettoyage de la réponse
│   └── prompt.ts          Règles de jeu de rôle + construction du contexte (personnage, lieu, niveau, situation)
├── src/
│   ├── content/           Données du jeu, partagées client/serveur
│   │   ├── languages.ts   Langues, niveaux (consignes CECRL), profils, politique d'aide par niveau
│   │   ├── world.ts       Plan du quartier, bâtiments, lieux, habitants
│   │   ├── settings.ts    Localisation par langue + personnalités
│   │   └── situations.ts  Situations et objectifs
│   ├── shared/protocol.ts Contrat client/serveur, schémas JSON, nettoyage défensif
│   ├── world/             Three.js : scène procédurale, personnages, contrôles, collisions, VR
│   ├── ui/                Écran de départ, panneau de dialogue, HUD, carnet
│   └── speech.ts          Synthèse et reconnaissance vocales, score de prononciation
└── vite.config.ts         Sert aussi /api/chat en développement
```

Choix notables :

- **Le client n'envoie que des identifiants** (personnage, situation, niveau). Le prompt système est
  construit côté serveur : un joueur ne peut pas réécrire les règles du personnage.
- **Sorties structurées** (`output_config.format` avec schéma JSON) puis nettoyage : objectifs limités
  à ceux de la situation, longueurs bornées.
- **Effort `low`** sur le modèle : priorité à la latence d'une conversation. Modèle par défaut
  `claude-opus-5-5`, modifiable avec `PARLONS_MODEL`. Repli automatique côté serveur en cas de refus
  (`fallbacks: "default"`).
- **Tout est procédural** : aucun modèle 3D ni texture à télécharger, le jeu se charge vite sur mobile.
- **Objectifs mixtes** : ceux de conversation sont évalués par l'IA, ceux de déplacement
  (« va jusqu'à la pharmacie ») par le jeu.

## Rendu visuel

Le décor utilise des matériaux physiques (PBR) : ciel photographique qui sert aussi d'éclairage et de
reflets, briques texturées, vraies fenêtres en relief avec vitres réfléchissantes, bitume et dalles
de trottoir, ombres. Un seul personnage est un vrai modèle 3D (Monsieur Robert, au parc). **Les
autres habitants et le joueur sont encore des silhouettes simples dessinées par le code** : aucun
jeu de personnages réalistes libres de droits n'est accessible depuis l'environnement de
développement utilisé jusqu'ici.

**Licences** : les ressources externes sont des exemples tirés de Three.js. Elles servent à la démo
et ne sont pas validées pour un produit vendu (le ciel exige l'accord écrit de son auteur pour un
usage commercial). Voir `CREDITS.md`.

## Limites connues (à dire clairement)

- **Coût et latence** : chaque réplique est un appel au modèle (1 à quelques secondes). Il faut une
  clé API côté serveur ; la limitation de débit est en mémoire (au mieux, par instance).
- **Voix** : dépend du navigateur. La reconnaissance vocale marche dans Chrome, Edge et Safari, pas
  dans Firefox. La qualité et le genre des voix varient selon l'appareil.
- **Prononciation** : le score compare la phrase visée à ce que la reconnaissance a compris. C'est
  indicatif : la reconnaissance « corrige » parfois le joueur. Une vraie évaluation phonétique
  demandera un service dédié.
- **Personnages** : un seul modèle réaliste sur 14 personnages. Obtenir des humains crédibles et variés demande un pack de personnages animés sous licence commerciale ou un moteur de jeu dédié.
- **Pas d'intérieurs** : les habitants sont devant leur commerce.
- **Progression** stockée dans le navigateur (pas de compte, pas de synchronisation).
- **VR** non testée sur casque. Dans le casque, la saisie se fera à la voix ; la reconnaissance
  vocale du navigateur du casque reste à vérifier.
- L'IA peut se tromper (une correction inutile, un objectif validé trop tôt). Les règles du prompt
  limitent ces cas sans les supprimer.

## Pistes pour la suite

1. **Voix temps réel** : passer à un pipeline audio côté serveur (STT et TTS de qualité, faible latence)
   pour des conversations vraiment orales, et une évaluation de prononciation phonétique.
2. **Intérieurs et nouveaux lieux** : centre commercial, université, hôpital, stade ; quartiers
   supplémentaires par langue.
3. **Mémoire des personnages** : qu'ils se souviennent du joueur d'une visite à l'autre.
4. **Comptes et progression** : synchronisation, révision espacée du carnet, parcours par métier.
5. **VR** : tests sur Meta Quest (navigateur WebXR), interface de dialogue 3D complète, gestes de
   main. Une fois validé, c'est le bon moment pour approcher un fabricant ou un distributeur.
6. **Contenus métiers** : situations écrites avec des professionnels (santé, hôtellerie, BTP, tech…).
