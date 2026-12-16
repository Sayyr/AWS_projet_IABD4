import type { Attachment } from '../types/contract'
import { chatClient } from './chat'

/** Taille maximale du fichier choisi ; il est ensuite réduit, bien en dessous de la limite du back. */
const MAX_FILE_BYTES = 20 * 1024 * 1024
const MAX_SIDE_PX = 1280
const CONTENT_TYPE = 'image/jpeg'

/**
 * Envoi d'une image : on la réduit, on demande une URL de dépôt au back, puis on l'envoie
 * directement dans S3. Le message ne contient ensuite que son adresse.
 */
export async function uploadImage(file: File): Promise<Attachment> {
  if (!file.type.startsWith('image/')) throw new Error('Seules les images sont acceptées.')
  if (file.size > MAX_FILE_BYTES) throw new Error('Image trop lourde (20 Mo maximum).')
  const image = await downscale(file)
  const { uploadUrl, fileUrl } = await chatClient.requestUploadUrl(CONTENT_TYPE, image.size)
  const response = await fetch(uploadUrl, { method: 'PUT', headers: { 'Content-Type': CONTENT_TYPE }, body: image })
  if (!response.ok) throw new Error('Envoi de l’image impossible.')
  return { kind: 'image', url: fileUrl, name: file.name }
}

async function downscale(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error('Ce format d’image n’est pas lisible par le navigateur.')
  })
  const scale = Math.min(1, MAX_SIDE_PX / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(bitmap.width * scale))
  canvas.height = Math.max(1, Math.round(bitmap.height * scale))
  const context = canvas.getContext('2d')!
  // Le JPEG n'a pas de transparence : fond blanc plutôt que noir.
  context.fillStyle = '#fff'
  context.fillRect(0, 0, canvas.width, canvas.height)
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('Conversion de l’image impossible.'))),
      CONTENT_TYPE,
      0.82,
    ),
  )
}
