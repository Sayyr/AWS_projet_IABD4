import { delay, randomId } from '../lib/id'

/**
 * Nodes relais — EXPÉRIMENTAL, hors MVP.
 * Piste d'évolution du doc : une passerelle Meshtastic (LoRa) ou un petit serveur
 * qui relaie vers le chat les messages écrits en zone blanche.
 * Aucun back-end prévu : tout est simulé et stocké dans localStorage.
 */

export type NodeKind = 'lora' | 'raspberry' | 'server'
export type NodeStatus = 'online' | 'degraded' | 'offline'

export interface RelayNode {
  id: string
  name: string
  kind: NodeKind
  status: NodeStatus
  location: string
  rooms: string[]
  lastSeen: string
  relayed24h: number
  /** Qualité radio (dBm), seulement pour les nodes LoRa. */
  rssi?: number
}

export const NODE_KIND_LABELS: Record<NodeKind, string> = {
  lora: 'Passerelle LoRa (Meshtastic)',
  raspberry: 'Raspberry Pi',
  server: 'Serveur relais',
}

export const NODE_STATUS_LABELS: Record<NodeStatus, string> = {
  online: 'En ligne',
  degraded: 'Dégradé',
  offline: 'Hors ligne',
}

const KEY = 'hodhod.mock.nodes'

const SEED: RelayNode[] = [
  {
    id: 'node-esgi',
    name: 'esgi-toit',
    kind: 'lora',
    status: 'online',
    location: 'ESGI, Paris 12e',
    rooms: ['general', 'projet-aws'],
    lastSeen: new Date(Date.now() - 40_000).toISOString(),
    relayed24h: 128,
    rssi: -87,
  },
  {
    id: 'node-refuge',
    name: 'refuge-vercors',
    kind: 'lora',
    status: 'degraded',
    location: 'Vercors (zone blanche)',
    rooms: ['general'],
    lastSeen: new Date(Date.now() - 14 * 60_000).toISOString(),
    relayed24h: 9,
    rssi: -118,
  },
  {
    id: 'node-pi',
    name: 'pi-salon',
    kind: 'raspberry',
    status: 'offline',
    location: 'Domicile',
    rooms: ['random'],
    lastSeen: new Date(Date.now() - 3 * 86_400_000).toISOString(),
    relayed24h: 0,
  },
]

function load(): RelayNode[] {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) return JSON.parse(raw) as RelayNode[]
  } catch {
    /* on repart de la graine */
  }
  return SEED
}

function save(nodes: RelayNode[]) {
  localStorage.setItem(KEY, JSON.stringify(nodes))
}

export async function listNodes(): Promise<RelayNode[]> {
  await delay(250)
  return load()
}

export async function registerNode(input: {
  name: string
  kind: NodeKind
  location: string
  rooms: string[]
}): Promise<RelayNode> {
  await delay(400)
  const node: RelayNode = {
    id: randomId(),
    ...input,
    status: 'online',
    lastSeen: new Date().toISOString(),
    relayed24h: 0,
    rssi: input.kind === 'lora' ? -95 : undefined,
  }
  save([...load(), node])
  return node
}

export async function removeNode(id: string): Promise<void> {
  await delay(200)
  save(load().filter((n) => n.id !== id))
}
