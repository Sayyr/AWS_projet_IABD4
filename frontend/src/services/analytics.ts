import { ROOMS } from './rooms'
import { delay } from '../lib/id'

/**
 * Données de la page Activité (feature 13).
 * Réel : résultats des requêtes Athena sur le data lake (jamais sur les tables du chat),
 * via un endpoint à définir (Lambda qui lance StartQueryExecution).
 * Simulé : jeu de données de démo fixe, pour que la vidéo soit reproductible.
 */

export interface AthenaQuery<Row> {
  id: string
  title: string
  sql: string
  rows: Row[]
}

export interface RoomVolume {
  room: string
  messages: number
}
export interface HourVolume {
  hour: number
  messages: number
}
export interface ActiveUser {
  username: string
  messages: number
  rooms: number
  lastSeen: string
}

export interface ActivityReport {
  period: string
  byRoom: AthenaQuery<RoomVolume>
  byHour: AthenaQuery<HourVolume>
  activeUsers: AthenaQuery<ActiveUser>
  scannedMb: number
}

const DATABASE = 'hodhod_datalake'

// Profil d'une promo : calme la journée, pic le mardi soir vers 21 h.
const HOURLY = [3, 1, 0, 0, 0, 0, 1, 4, 12, 18, 22, 19, 26, 21, 17, 20, 24, 31, 38, 57, 84, 121, 96, 41]
const ROOM_VOLUMES = [412, 268, 147, 93]

export async function fetchActivityReport(): Promise<ActivityReport> {
  await delay(500)
  return {
    period: '7 derniers jours',
    scannedMb: 2.4,
    byRoom: {
      id: 'by-room',
      title: 'Messages par salon',
      sql: `SELECT room, COUNT(*) AS messages
FROM ${DATABASE}.messages
WHERE date >= date_format(current_date - interval '7' day, '%Y-%m-%d')
GROUP BY room
ORDER BY messages DESC;`,
      rows: ROOMS.map((r, i) => ({ room: r.name, messages: ROOM_VOLUMES[i] ?? 0 })),
    },
    byHour: {
      id: 'by-hour',
      title: 'Heures de pointe',
      sql: `SELECT hour(from_iso8601_timestamp(sentAt)) AS hour, COUNT(*) AS messages
FROM ${DATABASE}.messages
WHERE date >= date_format(current_date - interval '7' day, '%Y-%m-%d')
GROUP BY 1
ORDER BY 1;`,
      rows: HOURLY.map((messages, hour) => ({ hour, messages })),
    },
    activeUsers: {
      id: 'active-users',
      title: 'Utilisateurs actifs',
      sql: `SELECT username, COUNT(*) AS messages,
       COUNT(DISTINCT room) AS rooms,
       max(sentAt) AS last_seen
FROM ${DATABASE}.messages
WHERE date >= date_format(current_date - interval '7' day, '%Y-%m-%d')
GROUP BY username
ORDER BY messages DESC
LIMIT 10;`,
      rows: [
        { username: 'karim', messages: 187, rooms: 4, lastSeen: hoursAgo(1) },
        { username: 'yasmine', messages: 164, rooms: 3, lastSeen: hoursAgo(2) },
        { username: 'thomas', messages: 139, rooms: 3, lastSeen: hoursAgo(5) },
        { username: 'léa', messages: 121, rooms: 2, lastSeen: hoursAgo(9) },
        { username: 'inès', messages: 108, rooms: 2, lastSeen: hoursAgo(20) },
        { username: 'hugo', messages: 96, rooms: 2, lastSeen: hoursAgo(26) },
        { username: 'demo', messages: 105, rooms: 4, lastSeen: hoursAgo(0) },
      ].sort((a, b) => b.messages - a.messages),
    },
  }
}

function hoursAgo(h: number): string {
  return new Date(Date.now() - h * 3600_000).toISOString()
}
