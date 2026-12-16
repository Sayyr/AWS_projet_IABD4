const timeFmt = new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit' })
const dayFmt = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })
const fullFmt = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'full', timeStyle: 'short' })

export function formatTime(iso: string): string {
  return timeFmt.format(new Date(iso))
}

export function formatFull(iso: string): string {
  return fullFmt.format(new Date(iso))
}

export function dayKey(iso: string): string {
  const d = new Date(iso)
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`
}

export function formatDay(iso: string): string {
  const d = new Date(iso)
  const today = new Date()
  const yesterday = new Date(Date.now() - 86_400_000)
  if (dayKey(iso) === dayKey(today.toISOString())) return 'Aujourd’hui'
  if (dayKey(iso) === dayKey(yesterday.toISOString())) return 'Hier'
  const label = dayFmt.format(d)
  return label.charAt(0).toUpperCase() + label.slice(1)
}

const relative = new Intl.RelativeTimeFormat('fr-FR', { numeric: 'auto' })

export function formatRelative(iso: string): string {
  const seconds = Math.round((new Date(iso).getTime() - Date.now()) / 1000)
  const abs = Math.abs(seconds)
  if (abs < 60) return 'à l’instant'
  if (abs < 3600) return relative.format(Math.round(seconds / 60), 'minute')
  if (abs < 86_400) return relative.format(Math.round(seconds / 3600), 'hour')
  return relative.format(Math.round(seconds / 86_400), 'day')
}

export function formatNumber(n: number): string {
  return new Intl.NumberFormat('fr-FR').format(n)
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${formatNumber(bytes)} octets`
  if (bytes < 1024 * 1024) return `${formatNumber(Math.round(bytes / 1024))} Ko`
  return `${formatNumber(Math.round(bytes / 1024 / 1024))} Mo`
}
