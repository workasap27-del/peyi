// Ressources externes du décor : ciel photographique, textures de brique et d'herbe, personnage.
// Tout est facultatif : si un fichier manque, le décor retombe sur ses textures dessinées par code.
import * as THREE from 'three'
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { IS_ARTIFACT } from '../runtime'

export interface WorldAssets {
  sky: THREE.CubeTexture | null
  brick: { map: THREE.Texture; bump: THREE.Texture; rough: THREE.Texture } | null
  grass: THREE.Texture | null
  gentleman: GLTF | null
}

// Chemins relatifs à la page : fonctionne en développement, sur Vercel et dans une page publiée.
const BASE = './media/'

async function attempt<T>(label: string, job: () => Promise<T>): Promise<T | null> {
  try {
    return await job()
  } catch (e) {
    console.warn(`[parlons] ressource indisponible (${label})`, e)
    return null
  }
}

function tiled(t: THREE.Texture, srgb: boolean): THREE.Texture {
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.anisotropy = 8
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace
  return t
}

/** Les pages publiées sur claude.ai ne servent pas les .glb : le modèle y est fourni encodé dans un JSON. */
async function loadGentleman(): Promise<GLTF> {
  const loader = new GLTFLoader()
  if (IS_ARTIFACT) {
    const res = await fetch(`${BASE}models/gentleman.json`)
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const { glb } = (await res.json()) as { glb: string }
    const bytes = Uint8Array.from(atob(glb), (c) => c.charCodeAt(0))
    return loader.parseAsync(bytes.buffer, '')
  }
  return loader.loadAsync(`${BASE}models/gentleman.glb`)
}

export async function loadAssets(): Promise<WorldAssets> {
  const tex = new THREE.TextureLoader()
  const [sky, brick, grass, gentleman] = await Promise.all([
    attempt('ciel', async () => {
      const cube = await new THREE.CubeTextureLoader().setPath(`${BASE}sky/`).loadAsync(['px.jpg', 'nx.jpg', 'py.jpg', 'ny.jpg', 'pz.jpg', 'nz.jpg'])
      cube.colorSpace = THREE.SRGBColorSpace
      return cube
    }),
    attempt('brique', async () => {
      const [map, bump, rough] = await Promise.all(['brick_diffuse', 'brick_bump', 'brick_roughness'].map((n) => tex.loadAsync(`${BASE}brick/${n}.jpg`)))
      return { map: tiled(map, true), bump: tiled(bump, false), rough: tiled(rough, false) }
    }),
    attempt('herbe', async () => tiled(await tex.loadAsync(`${BASE}grass.jpg`), true)),
    attempt('personnage', loadGentleman),
  ])
  return { sky, brick, grass, gentleman }
}
