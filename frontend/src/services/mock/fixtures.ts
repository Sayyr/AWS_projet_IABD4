import type { ChatMessage, Member, RoomId } from '../../types/contract'

/** Faux membres de la promo, utilisés par le chat simulé. */
export const BOTS: Member[] = [
  { userId: 'bot-yasmine', username: 'yasmine' },
  { userId: 'bot-karim', username: 'karim' },
  { userId: 'bot-lea', username: 'léa' },
  { userId: 'bot-thomas', username: 'thomas' },
  { userId: 'bot-ines', username: 'inès' },
  { userId: 'bot-hugo', username: 'hugo' },
]

/** Quels faux membres sont « en ligne » dans chaque salon. */
export const ROOM_BOTS: Record<RoomId, string[]> = {
  general: ['bot-yasmine', 'bot-karim', 'bot-lea', 'bot-hugo'],
  'projet-aws': ['bot-karim', 'bot-thomas', 'bot-ines'],
  entraide: ['bot-lea', 'bot-ines'],
  random: ['bot-hugo', 'bot-yasmine', 'bot-thomas'],
}

const SEED_LINES: Record<RoomId, Array<[string, string]>> = {
  general: [
    ['bot-yasmine', 'Salut tout le monde 👋'],
    ['bot-karim', 'Hello ! Quelqu’un a la date exacte du rendu ?'],
    ['bot-lea', 'Le 17 décembre avant 23h59 normalement'],
    ['bot-karim', 'Merci 🙏'],
    ['bot-hugo', 'On fait un point en visio ce soir ?'],
    ['bot-yasmine', 'Ok pour moi à 21h'],
    ['bot-lea', 'Je serai là'],
  ],
  'projet-aws': [
    ['bot-thomas', 'Le template SAM déploie bien les deux tables DynamoDB'],
    ['bot-karim', 'Top. Tu as mis le TTL sur Connections ?'],
    ['bot-thomas', 'Oui, attribut expiresAt, 2 h'],
    ['bot-ines', 'Pour Athena je partitionne en room=/date=, ça vous va ?'],
    ['bot-karim', 'Parfait, ça colle au doc'],
    ['bot-thomas', 'Attention le Learner Lab coupe au bout de 4 h, pensez à teardown.sh'],
  ],
  entraide: [
    ['bot-lea', 'Quelqu’un a déjà eu un 410 Gone sur postToConnection ?'],
    ['bot-ines', 'Oui, c’est une connexion morte : il faut la supprimer de la table'],
    ['bot-lea', 'Ah ok, merci ! Je fais ça dans sendMessage'],
    ['bot-ines', 'Pense à ne pas faire échouer toute la diffusion pour une seule connexion'],
  ],
  random: [
    ['bot-hugo', 'Qui ramène des croissants demain ? 🥐'],
    ['bot-yasmine', 'Pas moi, c’était la semaine dernière 😄'],
    ['bot-thomas', 'Je m’en occupe'],
    ['bot-hugo', 'Légende'],
  ],
}

/** Réponses possibles des faux membres quand on écrit dans un salon. */
export const BOT_REPLIES = [
  'Ça marche 👍',
  'Bonne idée',
  'Je regarde ça tout de suite',
  'Tu peux préciser ?',
  'Haha 😄',
  'Carrément',
  'Merci pour l’info',
  'Je suis d’accord',
  'On en reparle ce soir ?',
  'Noté !',
]

/** Messages spontanés envoyés de temps en temps dans le salon courant. */
export const AMBIENT_LINES = [
  'Quelqu’un a testé la reconnexion automatique ?',
  'CloudWatch montre zéro erreur depuis ce matin 🎉',
  'Je pousse une nouvelle version du front',
  'Pause café ☕',
  'La démo à deux navigateurs marche nickel',
  'Petit rappel : on répète la soutenance jeudi',
]

export function botName(userId: string): string {
  return BOTS.find((b) => b.userId === userId)?.username ?? userId
}

/** Historique initial : quelques échanges étalés sur les dernières heures. */
export function seedHistory(): Record<RoomId, ChatMessage[]> {
  const now = Date.now()
  const history: Record<RoomId, ChatMessage[]> = {}
  for (const [roomId, lines] of Object.entries(SEED_LINES)) {
    const start = now - (lines.length + 2) * 17 * 60 * 1000
    history[roomId] = lines.map(([userId, content], i) => ({
      roomId,
      messageId: `seed-${roomId}-${i}`,
      sentAt: new Date(start + i * 17 * 60 * 1000 + (i % 3) * 45_000).toISOString(),
      userId,
      username: botName(userId),
      content,
    }))
  }
  return history
}
