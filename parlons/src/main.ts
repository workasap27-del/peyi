import './styles.css'
import { loadPrefs, loadProfile, loadProgress, resetPrefs, saveProfile } from './state'
import { showSetup } from './ui/setup'
import { DialogueUI } from './ui/dialogue'
import { Hud } from './ui/hud'
import { loadAssets } from './world/assets'
import { Game, type NpcRuntime } from './world/game'

const app = document.getElementById('app')!
const SETUP_FLAG = 'parlons.setup'

async function boot(forceSetup = false) {
  const saved = loadProfile()
  const profile = forceSetup || !saved ? await showSetup(app, saved) : saved
  const firstTime = !saved
  if (forceSetup || !saved) {
    if (saved && (saved.level !== profile.level || saved.targetLang !== profile.targetLang)) resetPrefs()
    saveProfile(profile)
  }
  const prefs = loadPrefs(profile)
  const progress = loadProgress()

  const stage = document.createElement('div')
  stage.className = 'stage'
  app.replaceChildren(stage)

  let hud: Hud
  let dialogue: DialogueUI
  let nearNpc: NpcRuntime | null = null

  const talk = (npc: NpcRuntime | null) => {
    if (!npc || dialogue.isOpen) return
    hud.setNear(null)
    hud.setDialogueOpen(true)
    dialogue.open(npc)
  }

  stage.textContent = 'Chargement du quartier…'
  stage.className = 'stage loading'
  const assets = await loadAssets()
  stage.textContent = ''
  stage.className = 'stage'

  const game = new Game(stage, profile, {
    onNearNpc: (npc) => {
      nearNpc = npc
      hud?.setNear(npc)
    },
    onTalk: (npc) => talk(npc),
    onPlaceEnter: (place) => dialogue?.placeEntered(place),
  }, assets)

  dialogue = new DialogueUI(app, {
    profile,
    prefs,
    progress,
    game,
    onQuestChange: () => {
      hud.setQuest(dialogue.activeQuest)
      if (!dialogue.isOpen) {
        hud.setDialogueOpen(false)
        hud.setNear(nearNpc)
      }
    },
  })

  hud = new Hud(app, game, profile, prefs, progress, () => {
    // Le plus sûr pour tout réinitialiser (WebGL, écouteurs, voix) : recharger la page.
    try {
      sessionStorage.setItem(SETUP_FLAG, '1')
    } catch {
      /* ignore */
    }
    location.reload()
  })
  hud.onTalk = () => talk(nearNpc)
  // Accès de débogage (tests de bout en bout), uniquement en développement.
  if (import.meta.env.DEV) (window as unknown as { __parlons: unknown }).__parlons = { game, dialogue, hud }
  if (firstTime) hud.showHelp()
}

function wantsSetup(): boolean {
  try {
    const v = sessionStorage.getItem(SETUP_FLAG) === '1'
    sessionStorage.removeItem(SETUP_FLAG)
    return v
  } catch {
    return false
  }
}

void boot(wantsSetup())
