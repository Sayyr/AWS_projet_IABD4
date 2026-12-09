import { useState, type FormEvent } from 'react'

/** Gère l'état « en cours / erreur » d'un formulaire asynchrone. */
export function useSubmit(action: () => Promise<void>) {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function onSubmit(e?: FormEvent) {
    e?.preventDefault()
    setLoading(true)
    setError(null)
    try {
      await action()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Une erreur est survenue.')
    } finally {
      setLoading(false)
    }
  }

  return { loading, error, setError, onSubmit }
}
