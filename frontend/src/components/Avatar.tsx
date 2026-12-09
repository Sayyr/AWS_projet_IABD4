/** Avatar à initiale, teinte stable dérivée du nom. */
function hue(name: string): number {
  let h = 0
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  // Angle d'or : des noms proches donnent des teintes bien distinctes.
  return Math.round((h * 137.508) % 360)
}

export function Avatar({ name, size = 36, online }: { name: string; size?: number; online?: boolean }) {
  const initial = name.trim().charAt(0).toUpperCase() || '?'
  return (
    <span
      className="avatar"
      style={{
        width: size,
        height: size,
        fontSize: size * 0.42,
        background: `hsl(${hue(name)} 55% 46%)`,
      }}
      aria-hidden="true"
    >
      {initial}
      {online !== undefined && <span className={`avatar-dot ${online ? 'is-online' : ''}`} />}
    </span>
  )
}
