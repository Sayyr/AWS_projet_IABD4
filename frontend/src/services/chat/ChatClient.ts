import type { Attachment, ClientAction, RoomId, ServerEvent, UploadUrlEvent } from '../../types/contract'
import type { ConnectionStatus } from '../../types/domain'
import { randomId } from '../../lib/id'
import type { Transport, TransportFactory } from './transport'

type EventListener = (event: ServerEvent) => void
type StatusListener = (status: ConnectionStatus) => void

const UPLOAD_URL_TIMEOUT_MS = 10_000
const RETRY_DELAYS_MS = [500, 1000, 2000, 4000, 8000]

/**
 * Client de chat : ouvre le transport avec le JWT, reconnecte automatiquement
 * après une coupure et rejoint à nouveau le salon courant.
 */
export class ChatClient {
  private transport: Transport | null = null
  private token: string | null = null
  private roomId: RoomId | null = null
  private attempt = 0
  private retryTimer: ReturnType<typeof setTimeout> | null = null
  private status: ConnectionStatus = 'idle'
  private readonly eventListeners = new Set<EventListener>()
  private readonly statusListeners = new Set<StatusListener>()
  private readonly factory: TransportFactory

  constructor(factory: TransportFactory) {
    this.factory = factory
  }

  connect(idToken: string) {
    this.token = idToken
    this.attempt = 0
    this.open('connecting')
  }

  disconnect() {
    this.token = null
    this.roomId = null
    this.clearRetry()
    const transport = this.transport
    this.transport = null
    transport?.close()
    this.setStatus('closed')
  }

  joinRoom(roomId: RoomId) {
    this.roomId = roomId
    this.send({ action: 'joinRoom', roomId })
  }

  /** Retourne le clientMsgId pour réconcilier le message optimiste. */
  sendMessage(roomId: RoomId, content: string, attachment?: Attachment): string {
    const clientMsgId = randomId()
    this.send({ action: 'sendMessage', roomId, content, clientMsgId, attachment })
    return clientMsgId
  }

  sendTyping(roomId: RoomId) {
    this.send({ action: 'typing', roomId })
  }

  /** Demande une URL de dépôt S3 et attend la réponse portant le même requestId. */
  requestUploadUrl(contentType: string, contentLength: number): Promise<UploadUrlEvent> {
    return new Promise((resolve, reject) => {
      const requestId = randomId()
      const off = this.onEvent((event) => {
        if (event.type !== 'uploadUrl' || event.requestId !== requestId) return
        clearTimeout(timer)
        off()
        resolve(event)
      })
      const timer = setTimeout(() => {
        off()
        reject(new Error('Le serveur n’a pas répondu, réessayez.'))
      }, UPLOAD_URL_TIMEOUT_MS)
      this.send({ action: 'getUploadUrl', requestId, contentType, contentLength })
    })
  }

  getStatus() {
    return this.status
  }

  onEvent(listener: EventListener) {
    this.eventListeners.add(listener)
    return () => void this.eventListeners.delete(listener)
  }

  onStatus(listener: StatusListener) {
    this.statusListeners.add(listener)
    return () => void this.statusListeners.delete(listener)
  }

  /** Coupe la connexion comme le ferait une perte réseau (démo de la reconnexion). */
  simulateDrop() {
    const transport = this.transport
    if (!transport) return
    this.transport = null
    transport.close()
    this.scheduleRetry()
  }

  private send(action: ClientAction) {
    if (this.status !== 'open' || !this.transport) return
    this.transport.send(JSON.stringify(action))
  }

  private open(status: ConnectionStatus) {
    if (!this.token) return
    this.setStatus(status)
    const transport = this.factory(this.token)
    this.transport = transport

    transport.onopen = () => {
      if (this.transport !== transport) return
      this.attempt = 0
      this.setStatus('open')
      if (this.roomId) this.send({ action: 'joinRoom', roomId: this.roomId })
    }
    transport.onmessage = (data) => {
      if (this.transport !== transport) return
      let event: ServerEvent
      try {
        event = JSON.parse(data) as ServerEvent
      } catch {
        return
      }
      this.eventListeners.forEach((l) => l(event))
    }
    transport.onclose = ({ clean }) => {
      if (this.transport !== transport) return
      this.transport = null
      if (clean || !this.token) {
        this.setStatus('closed')
        return
      }
      this.scheduleRetry()
    }
  }

  private scheduleRetry() {
    this.clearRetry()
    this.setStatus('reconnecting')
    const wait = RETRY_DELAYS_MS[Math.min(this.attempt, RETRY_DELAYS_MS.length - 1)]
    this.attempt += 1
    this.retryTimer = setTimeout(() => this.open('reconnecting'), wait)
  }

  private clearRetry() {
    if (this.retryTimer) clearTimeout(this.retryTimer)
    this.retryTimer = null
  }

  private setStatus(status: ConnectionStatus) {
    this.status = status
    this.statusListeners.forEach((l) => l(status))
  }
}
