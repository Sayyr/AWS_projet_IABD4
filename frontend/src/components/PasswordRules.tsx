const RULES: Array<{ label: string; test: (p: string) => boolean }> = [
  { label: '8 caractères', test: (p) => p.length >= 8 },
  { label: 'Une majuscule', test: (p) => /[A-Z]/.test(p) },
  { label: 'Une minuscule', test: (p) => /[a-z]/.test(p) },
  { label: 'Un chiffre', test: (p) => /[0-9]/.test(p) },
]

/** Politique de mot de passe du User Pool, vérifiée au fil de la saisie. */
export function PasswordRules({ password }: { password: string }) {
  return (
    <ul className="password-rules">
      {RULES.map((r) => {
        const ok = r.test(password)
        return (
          <li key={r.label} className={ok ? 'is-ok' : ''}>
            <span aria-hidden="true">{ok ? '✓' : '•'}</span> {r.label}
          </li>
        )
      })}
    </ul>
  )
}
