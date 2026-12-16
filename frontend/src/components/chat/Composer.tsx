import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { MAX_MESSAGE_LENGTH, type Attachment } from '../../types/contract'
import { isMock } from '../../config'
import { uploadImage } from '../../services/upload'
import { CloseIcon, ImageIcon, SendIcon } from '../Icons'

interface Props {
  roomName: string
  disabled: boolean
  onSend: (content: string, attachment?: Attachment) => void
  onTyping: () => void
}

/** Zone de saisie : Entrée envoie, Maj+Entrée va à la ligne, image en pièce jointe. */
export function Composer({ roomName, disabled, onSend, onTyping }: Props) {
  const [text, setText] = useState('')
  const [attachment, setAttachment] = useState<Attachment | null>(null)
  const [uploading, setUploading] = useState(false)
  const [uploadError, setUploadError] = useState<string | null>(null)
  const textarea = useRef<HTMLTextAreaElement>(null)
  const fileInput = useRef<HTMLInputElement>(null)

  // Hauteur automatique (max 8 lignes, géré en CSS).
  useEffect(() => {
    const el = textarea.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${el.scrollHeight}px`
  }, [text])

  // Focus à l'arrivée dans un salon.
  useEffect(() => {
    textarea.current?.focus()
  }, [roomName])

  const remaining = MAX_MESSAGE_LENGTH - text.length
  const canSend = !disabled && !uploading && (text.trim().length > 0 || attachment !== null) && remaining >= 0

  function send() {
    if (!canSend) return
    onSend(text, attachment ?? undefined)
    setText('')
    setAttachment(null)
    setUploadError(null)
  }

  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault()
      send()
    }
  }

  async function onFile(file: File | undefined) {
    if (!file) return
    setUploading(true)
    setUploadError(null)
    try {
      setAttachment(await uploadImage(file))
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Envoi de l’image impossible.')
    } finally {
      setUploading(false)
      if (fileInput.current) fileInput.current.value = ''
    }
  }

  return (
    <div className={`composer ${disabled ? 'is-disabled' : ''}`}>
      {(attachment || uploading || uploadError) && (
        <div className="composer-attachment">
          {uploading && <span className="spinner" />}
          {attachment && (
            <div className="attachment-preview">
              <img src={attachment.url} alt={attachment.name ?? ''} />
              <button className="attachment-remove" onClick={() => setAttachment(null)} title="Retirer l’image">
                <CloseIcon size={14} />
              </button>
            </div>
          )}
          {uploadError && <span className="hint hint-error">{uploadError}</span>}
        </div>
      )}
      <div className="composer-row">
        {/* Pas de back pour les images (bonus) : une image encodée dépasserait la taille
            maximale d'un message API Gateway et couperait la connexion. */}
        {isMock && (
          <>
            <button
              className="icon-btn"
              onClick={() => fileInput.current?.click()}
              disabled={disabled || uploading}
              title="Joindre une image"
            >
              <ImageIcon />
            </button>
            <input
              ref={fileInput}
              type="file"
              accept="image/*"
              hidden
              onChange={(e) => void onFile(e.target.files?.[0])}
            />
          </>
        )}
        <textarea
          ref={textarea}
          className="composer-input"
          rows={1}
          value={text}
          placeholder={disabled ? 'Connexion au salon…' : `Écrire dans #${roomName}`}
          disabled={disabled}
          onChange={(e) => {
            setText(e.target.value)
            if (e.target.value) onTyping()
          }}
          onKeyDown={onKeyDown}
          onPaste={(e) => {
            if (!isMock) return
            const file = Array.from(e.clipboardData.files).find((f) => f.type.startsWith('image/'))
            if (file) {
              e.preventDefault()
              void onFile(file)
            }
          }}
          aria-label={`Message pour #${roomName}`}
        />
        <button className="composer-send" onClick={send} disabled={!canSend} title="Envoyer (Entrée)">
          <SendIcon size={18} />
        </button>
      </div>
      <div className="composer-foot">
        <span>
          <kbd>Entrée</kbd> pour envoyer · <kbd>Maj</kbd>+<kbd>Entrée</kbd> pour aller à la ligne
        </span>
        {remaining < 200 && <span className={remaining < 0 ? 'hint-error' : ''}>{remaining}</span>}
      </div>
    </div>
  )
}
