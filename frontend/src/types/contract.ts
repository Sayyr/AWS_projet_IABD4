/**
 * Contrat des messages WebSocket.
 *
 * Source de vérité : shared/src/lib.rs (Rust). Les types de `./generated/` sont
 * produits par ts-rs avec `cargo test -p shared` : ne pas les modifier à la main.
 *
 * Client -> serveur : discriminé par `action` (API Gateway route sur $request.body.action).
 * Serveur -> client : discriminé par `type`.
 */

export type { Attachment } from './generated/Attachment'
export type { AttachmentKind } from './generated/AttachmentKind'
export type { ChatMessage } from './generated/ChatMessage'
export type { Member } from './generated/Member'

export type { ClientAction } from './generated/ClientAction'
export type { JoinRoomAction } from './generated/JoinRoomAction'
export type { SendMessageAction } from './generated/SendMessageAction'
export type { TypingAction } from './generated/TypingAction'
export type { GetUploadUrlAction } from './generated/GetUploadUrlAction'

export type { ServerEvent } from './generated/ServerEvent'
export type { RoomHistoryEvent } from './generated/RoomHistoryEvent'
export type { MessageEvent } from './generated/MessageEvent'
export type { PresenceEvent } from './generated/PresenceEvent'
export type { TypingEvent } from './generated/TypingEvent'
export type { UploadUrlEvent } from './generated/UploadUrlEvent'
export type { ErrorEvent } from './generated/ErrorEvent'
export type { ErrorCode } from './generated/ErrorCode'

export type { ActivityReport } from './generated/ActivityReport'
export type { ActivitySql } from './generated/ActivitySql'
export type { RoomVolume } from './generated/RoomVolume'
export type { HourVolume } from './generated/HourVolume'
export type { ActiveUser } from './generated/ActiveUser'

export type RoomId = string

/** Même valeur que MAX_MESSAGE_LENGTH dans shared/src/lib.rs. */
export const MAX_MESSAGE_LENGTH = 1000
