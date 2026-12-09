/**
 * Contrat des messages WebSocket (feature 1).
 * Source de vérité : docs/websocket-contract.md — garder les deux synchronisés.
 *
 * API Gateway route les messages client sur le champ `action`
 * (routeSelectionExpression = $request.body.action).
 * Les messages serveur sont discriminés par le champ `type`.
 */

export type RoomId = string

export interface Attachment {
  kind: 'image'
  /** URL publique (ou présignée en lecture) de l'image dans S3. */
  url: string
  name?: string
}

export interface ChatMessage {
  roomId: RoomId
  /** Identifiant unique attribué par le back (ULID/UUID). */
  messageId: string
  /** Horodatage ISO 8601 UTC attribué par le back. Sert de clé de tri (SK = sentAt#messageId). */
  sentAt: string
  /** `sub` Cognito de l'auteur. */
  userId: string
  username: string
  content: string
  attachment?: Attachment
  /** Renvoyé tel quel par le back pour que l'émetteur réconcilie son message optimiste. */
  clientMsgId?: string
}

export interface Member {
  userId: string
  username: string
}

/* ---------- Client -> serveur ---------- */

export interface JoinRoomAction {
  action: 'joinRoom'
  roomId: RoomId
}

export interface SendMessageAction {
  action: 'sendMessage'
  roomId: RoomId
  content: string
  clientMsgId: string
  attachment?: Attachment
}

/** Bonus : indicateur « en train d'écrire ». Pas de persistance côté back. */
export interface TypingAction {
  action: 'typing'
  roomId: RoomId
}

/** Bonus : demande d'URL présignée S3 pour l'envoi d'image. */
export interface GetUploadUrlAction {
  action: 'getUploadUrl'
  requestId: string
  contentType: string
  fileName: string
}

export type ClientAction = JoinRoomAction | SendMessageAction | TypingAction | GetUploadUrlAction

/* ---------- Serveur -> client ---------- */

export interface RoomHistoryEvent {
  type: 'roomHistory'
  roomId: RoomId
  /** Les 50 derniers messages, du plus ancien au plus récent. */
  messages: ChatMessage[]
}

export interface MessageEvent {
  type: 'message'
  message: ChatMessage
}

export interface PresenceEvent {
  type: 'presence'
  roomId: RoomId
  /** Liste complète des membres connectés au salon (pas un diff). */
  members: Member[]
}

export interface TypingEvent {
  type: 'typing'
  roomId: RoomId
  userId: string
  username: string
}

export interface UploadUrlEvent {
  type: 'uploadUrl'
  requestId: string
  /** URL présignée PUT. */
  uploadUrl: string
  /** URL finale à mettre dans `attachment.url`. */
  fileUrl: string
}

export interface ErrorEvent {
  type: 'error'
  code: 'BAD_REQUEST' | 'NOT_IN_ROOM' | 'UNAUTHORIZED' | 'INTERNAL'
  message: string
}

export type ServerEvent = RoomHistoryEvent | MessageEvent | PresenceEvent | TypingEvent | UploadUrlEvent | ErrorEvent

/** Limite de taille d'un message, appliquée côté front et côté back. */
export const MAX_MESSAGE_LENGTH = 1000
