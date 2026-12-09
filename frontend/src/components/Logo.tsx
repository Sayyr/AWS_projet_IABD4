/** Huppe stylisée (hodhod = huppe en arabe). Utilise --accent et --secondary. */
export function LogoMark({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
      <rect width="48" height="48" rx="12" fill="var(--accent)" />
      {/* aigrette */}
      <g fill="var(--secondary)" stroke="var(--accent)" strokeWidth="1.5">
        <path d="M21 19 13 7.5a2.2 2.2 0 0 1 3.4-2.6L24 16Z" />
        <path d="M23 17 20.5 4.6a2.2 2.2 0 0 1 4.2-1.1L27 16.5Z" />
        <path d="M25.5 17 28.6 5a2.2 2.2 0 0 1 4.1 1.5L29 18Z" />
      </g>
      {/* tête */}
      <circle cx="24" cy="25" r="9" fill="var(--accent-contrast)" />
      {/* bec */}
      <path d="M31.5 24.5 43 29.5l-11.6-1.2Z" fill="var(--accent-contrast)" />
      {/* œil */}
      <circle cx="26.5" cy="23.5" r="1.8" fill="var(--accent)" />
      {/* corps */}
      <path
        d="M15.5 30c0 6 4 10.5 10 10.5 3 0 5-1 6.5-2.5-6 .5-11-3-12-9.5Z"
        fill="var(--accent-contrast)"
        opacity="0.8"
      />
    </svg>
  )
}

export function Logo({ subtitle = true }: { subtitle?: boolean }) {
  return (
    <div className="logo">
      <LogoMark size={36} />
      <div>
        <div className="logo-name">Hodhod</div>
        {subtitle && <div className="logo-sub">Serverless Chat</div>}
      </div>
    </div>
  )
}
