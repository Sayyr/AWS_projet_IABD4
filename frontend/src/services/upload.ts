import type { Attachment } from '../types/contract'

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024
const MAX_SIDE_PX = 900

/**
 * Envoi d'image (bonus).
 * Réel : action `getUploadUrl` -> PUT sur l'URL présignée S3 -> attachment.url = fileUrl.
 * Simulé : l'image est réduite et encodée en data URL, sans quitter le navigateur.
 */
export async function uploadImage(file: File): Promise<Attachment> {
  if (!file.type.startsWith('image/')) throw new Error('Seules les images sont acceptées.')
  if (file.size > MAX_IMAGE_BYTES) throw new Error('Image trop lourde (5 Mo maximum).')
  const url = await downscale(file)
  return { kind: 'image', url, name: file.name }
}

async function downscale(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, MAX_SIDE_PX / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  return canvas.toDataURL('image/jpeg', 0.82)
}
