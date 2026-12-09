import type { Room } from '../types/domain'

/** Salons fixes du MVP (feature 6). Le back accepte n'importe quel roomId de cette liste. */
export const ROOMS: Room[] = [
  { id: 'general', name: 'general', icon: '💬', description: 'Discussions générales de la promo' },
  { id: 'projet-aws', name: 'projet-aws', icon: '☁️', description: 'Le projet Cloud & Data sur AWS' },
  { id: 'entraide', name: 'entraide', icon: '🤝', description: 'Questions, bugs, coups de main' },
  { id: 'random', name: 'random', icon: '🎲', description: 'Tout le reste' },
]

export const DEFAULT_ROOM_ID = ROOMS[0].id

export function findRoom(id: string | undefined): Room | undefined {
  return ROOMS.find((r) => r.id === id)
}
