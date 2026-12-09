/**
 * Faux back-end WebSocket qui tourne dans le navigateur.
 *
 * Il reproduit le comportement attendu des Lambdas (connect, joinRoom,
 * sendMessage, disconnect) en respectant le contrat de types/contract.ts.
 * L'historique est gardé dans localStorage (≈ table Messages) et les onglets
 * se parlent via BroadcastChannel (≈ postToConnection) : deux onglets ouverts
 * sur deux comptes différents discutent réellement entre eux.
 */
import type { ChatMessage, ClientAction, Member, RoomId, ServerEvent } from '../../types/contract'
import { MAX_MESSAGE_LENGTH } from '../../types/contract'
import { decodeJwtPayload } from '../../lib/jwt'
import { randomId } from '../../lib/id'
import type { Transport, TransportFactory } from '../chat/transport'
import { AMBIENT_LINES, BOT_REPLIES, BOTS, ROOM_BOTS, seedHistory } from './fixtures'

const HISTORY_KEY = 'hodhod.mock.messages'
const HISTORY_LIMIT = 50
const STORED_PER_ROOM = 300
const PEER_TIMEOUT_MS = 25_000

type ChannelMessage =
  | { kind: 'message'; message: ChatMessage }
  | { kind: 'typing'; roomId: RoomId; userId: string; username: string }
  | { kind: 'presence'; connectionId: string; member: Member; roomId: RoomId | null }
  | { kind: 'leave'; connectionId: string }

/* ---------- « Table Messages » ---------- */

function loadHistory(): Record<RoomId, ChatMessage[]> {
  try {
    const raw = localStorage.getItem(HISTORY_KEY)
    if (raw) return JSON.parse(raw) as Record<RoomId, ChatMessage[]>
  } catch {
    /* données corrompues : on repart de la graine */
  }
  const seeded = seedHistory()
  localStorage.setItem(HISTORY_KEY, JSON.stringify(seeded))
  return seeded
}

function storeMessage(message: ChatMessage) {
  const history = loadHistory()
  const list = history[message.roomId] ?? []
  list.push(message)
  history[message.roomId] = list.slice(-STORED_PER_ROOM)
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(history))
  } catch {
    /* quota dépassé (images en data URL) : on garde la diffusion sans persistance */
  }
}

/* ---------- Diffusion entre onglets ---------- */

const channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('hodhod.mock') : null
const peers = new Map<string, { member: Member; roomId: RoomId | null; lastSeen: number }>()

function broadcast(msg: ChannelMessage) {
  channel?.postMessage(msg)
}

function pick<T>(items: T[]): T {
  return items[Math.floor(Math.random() * items.length)]
}

/** Un faux membre présent dans le salon. */
function randomBot(roomId: RoomId): Member {
  const id = pick(ROOM_BOTS[roomId] ?? ROOM_BOTS.general)
  return BOTS.find((b) => b.userId === id) ?? BOTS[0]
}

function between(min: number, max: number) {
  return min + Math.random() * (max - min)
}

/* ---------- Connexion ---------- */

class MockConnection {
  readonly connectionId = randomId()
  private roomId: RoomId | null = null
  private open = false
  /** Les événements sont livrés dans l'ordre d'émission, comme sur un vrai WebSocket. */
  private nextDeliveryAt = 0
  private readonly timers = new Set<ReturnType<typeof setTimeout>>()
  private readonly transport: Transport
  private readonly me: Member

  constructor(transport: Transport, me: Member) {
    this.transport = transport
    this.me = me
  }

  start() {
    this.open = true
    channel?.addEventListener('message', this.onChannel)
    window.addEventListener('pagehide', this.onPageHide)
    this.every(8_000, () => this.announce())
    this.every(5_000, () => this.prunePeers())
    this.scheduleAmbient()
    this.transport.onopen?.()
  }

  stop() {
    if (!this.open) return
    this.open = false
    this.timers.forEach((t) => clearTimeout(t))
    this.timers.clear()
    channel?.removeEventListener('message', this.onChannel)
    window.removeEventListener('pagehide', this.onPageHide)
    broadcast({ kind: 'leave', connectionId: this.connectionId })
  }

  handle(raw: string) {
    let action: ClientAction
    try {
      action = JSON.parse(raw) as ClientAction
    } catch {
      this.deliver({ type: 'error', code: 'BAD_REQUEST', message: 'JSON invalide' })
      return
    }

    switch (action.action) {
      case 'joinRoom': {
        this.roomId = action.roomId
        const messages = (loadHistory()[action.roomId] ?? []).slice(-HISTORY_LIMIT)
        this.deliver({ type: 'roomHistory', roomId: action.roomId, messages })
        this.announce()
        this.emitPresence()
        break
      }
      case 'sendMessage': {
        if (action.roomId !== this.roomId) {
          this.deliver({ type: 'error', code: 'NOT_IN_ROOM', message: 'Rejoignez le salon avant d’écrire.' })
          return
        }
        const content = action.content.trim().slice(0, MAX_MESSAGE_LENGTH)
        if (!content && !action.attachment) return
        const message: ChatMessage = {
          roomId: action.roomId,
          messageId: randomId(),
          sentAt: new Date().toISOString(),
          userId: this.me.userId,
          username: this.me.username,
          content,
          attachment: action.attachment,
          clientMsgId: action.clientMsgId,
        }
        this.publish(message)
        if (Math.random() < 0.45) this.scheduleBotReply(action.roomId)
        break
      }
      case 'typing':
        broadcast({ kind: 'typing', roomId: action.roomId, userId: this.me.userId, username: this.me.username })
        break
      case 'getUploadUrl':
        // L'envoi d'image simulé ne passe pas par ici (voir services/upload.ts).
        this.deliver({ type: 'error', code: 'BAD_REQUEST', message: 'Upload non disponible en mode simulé.' })
        break
    }
  }

  /** Enregistre puis diffuse : à soi-même et aux autres onglets. */
  private publish(message: ChatMessage) {
    storeMessage(message)
    this.deliver({ type: 'message', message })
    broadcast({ kind: 'message', message })
  }

  private scheduleBotReply(roomId: RoomId) {
    const bot = randomBot(roomId)
    this.later(between(700, 1400), () => {
      const typing: ServerEvent = { type: 'typing', roomId, userId: bot.userId, username: bot.username }
      this.deliver(typing)
      broadcast({ kind: 'typing', roomId, userId: bot.userId, username: bot.username })
    })
    this.later(between(2600, 3800), () => this.publishFromBot(roomId, bot, pick(BOT_REPLIES)))
  }

  private scheduleAmbient() {
    this.later(between(35_000, 70_000), () => {
      if (this.roomId) {
        const bot = randomBot(this.roomId)
        this.publishFromBot(this.roomId, bot, pick(AMBIENT_LINES))
      }
      this.scheduleAmbient()
    })
  }

  private publishFromBot(roomId: RoomId, bot: Member, content: string) {
    const message: ChatMessage = {
      roomId,
      messageId: randomId(),
      sentAt: new Date().toISOString(),
      userId: bot.userId,
      username: bot.username,
      content,
    }
    storeMessage(message)
    if (this.roomId === roomId) this.deliver({ type: 'message', message })
    broadcast({ kind: 'message', message })
  }

  private onChannel = (ev: MessageEvent<ChannelMessage>) => {
    const msg = ev.data
    switch (msg.kind) {
      case 'message':
        if (msg.message.roomId === this.roomId) this.deliver({ type: 'message', message: msg.message })
        break
      case 'typing':
        if (msg.roomId === this.roomId && msg.userId !== this.me.userId) {
          this.deliver({ type: 'typing', roomId: msg.roomId, userId: msg.userId, username: msg.username })
        }
        break
      case 'presence': {
        const before = peers.get(msg.connectionId)
        peers.set(msg.connectionId, { member: msg.member, roomId: msg.roomId, lastSeen: Date.now() })
        if (before?.roomId !== msg.roomId) {
          this.emitPresence()
          // Un nouvel onglet vient d'arriver : on se présente pour qu'il nous voie tout de suite.
          if (!before) this.announce()
        }
        break
      }
      case 'leave':
        if (peers.delete(msg.connectionId)) this.emitPresence()
        break
    }
  }

  private onPageHide = () => this.stop()

  private announce() {
    broadcast({ kind: 'presence', connectionId: this.connectionId, member: this.me, roomId: this.roomId })
  }

  private prunePeers() {
    const now = Date.now()
    let changed = false
    for (const [id, peer] of peers) {
      if (now - peer.lastSeen > PEER_TIMEOUT_MS) {
        peers.delete(id)
        changed = true
      }
    }
    if (changed) this.emitPresence()
  }

  private emitPresence() {
    if (!this.roomId) return
    const roomId = this.roomId
    const members = new Map<string, Member>()
    members.set(this.me.userId, this.me)
    for (const peer of peers.values()) if (peer.roomId === roomId) members.set(peer.member.userId, peer.member)
    for (const id of ROOM_BOTS[roomId] ?? []) {
      const bot = BOTS.find((b) => b.userId === id)
      if (bot) members.set(bot.userId, bot)
    }
    this.deliver({ type: 'presence', roomId, members: [...members.values()] })
  }

  private deliver(event: ServerEvent) {
    const at = Math.max(Date.now() + between(40, 120), this.nextDeliveryAt)
    this.nextDeliveryAt = at + 1
    this.later(at - Date.now(), () => this.transport.onmessage?.(JSON.stringify(event)))
  }

  private later(ms: number, fn: () => void) {
    const t = setTimeout(() => {
      this.timers.delete(t)
      if (this.open) fn()
    }, ms)
    this.timers.add(t)
  }

  private every(ms: number, fn: () => void) {
    this.later(ms, () => {
      fn()
      this.every(ms, fn)
    })
  }
}

interface MockClaims {
  sub: string
  'cognito:username': string
  exp: number
}

/** Équivalent de la Lambda connect : refuse la connexion si le jeton est absent ou expiré. */
export const createMockTransport: TransportFactory = (idToken) => {
  let connection: MockConnection | null = null
  let closed = false
  const transport: Transport = {
    send: (data) => connection?.handle(data),
    close: () => {
      closed = true
      connection?.stop()
      connection = null
    },
    onopen: null,
    onmessage: null,
    onclose: null,
  }

  setTimeout(
    () => {
      if (closed) return
      const claims = decodeJwtPayload<MockClaims>(idToken)
      if (!claims || claims.exp * 1000 < Date.now()) {
        transport.onclose?.({ code: 4401, clean: true })
        return
      }
      connection = new MockConnection(transport, { userId: claims.sub, username: claims['cognito:username'] })
      connection.start()
    },
    between(250, 500),
  )

  return transport
}
