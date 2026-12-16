import { formatNumber } from '../../lib/format'

interface Props {
  rows: Array<{ label: string; value: number }>
  unit: string
}

/** Barres horizontales étiquetées directement (nom + valeur), une seule série. */
export function BarList({ rows, unit }: Props) {
  const max = Math.max(1, ...rows.map((r) => r.value))
  const total = rows.reduce((sum, r) => sum + r.value, 0)

  return (
    <ul className="barlist">
      {rows.map((r) => (
        <li key={r.label} title={`${r.label} : ${formatNumber(r.value)} ${unit}`}>
          <div className="barlist-text">
            <span className="barlist-label">{r.label}</span>
            <span className="barlist-value">
              {formatNumber(r.value)}
              <span className="muted"> · {Math.round((r.value / Math.max(1, total)) * 100)} %</span>
            </span>
          </div>
          <div className="barlist-track">
            <div className="barlist-fill" style={{ width: `${(r.value / max) * 100}%` }} />
          </div>
        </li>
      ))}
    </ul>
  )
}
