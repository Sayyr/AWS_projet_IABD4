import type { RoomId } from './contract'

export interface Room {
  id: RoomId
  name: string
  description: string
  icon: string
}

export interface User {
  userId: string
  username: string
  email: string
}

export interface Session {
  user: User
  /** JWT (idToken Cognito) passé en query string à l'ouverture du WebSocket. */
  idToken: string
  /** Timestamp ms d'expiration du jeton. */
  expiresAt: number
}

export type ConnectionStatus = 'idle' | 'connecting' | 'open' | 'reconnecting' | 'closed'
