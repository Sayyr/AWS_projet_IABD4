import { useEffect, useRef, useState } from 'react'
import { formatNumber } from '../../lib/format'

export interface ColumnDatum {
  key: string | number
  /** Libellé court de l'axe X (laisser vide pour ne pas l'afficher). */
  axisLabel: string
  /** Libellé complet pour l'infobulle. */
  label: string
  value: number
}

interface Props {
  data: ColumnDatum[]
  height?: number
  unit: string
  ariaLabel: string
}

const PAD = { top: 16, right: 8, bottom: 26, left: 36 }
const GAP = 2

/** Histogramme une série : barres fines arrondies, grille discrète, infobulle au survol. */
export function ColumnChart({ data, height = 220, unit, ariaLabel }: Props) {
  const wrap = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(600)
  const [hover, setHover] = useState<number | null>(null)

  useEffect(() => {
    const el = wrap.current
    if (!el) return
    const ro = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const max = Math.max(1, ...data.map((d) => d.value))
  const step = niceStep(max / 4)
  const top = Math.ceil(max / step) * step
  const ticks = Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step)

  const plotW = Math.max(0, width - PAD.left - PAD.right)
  const plotH = height - PAD.top - PAD.bottom
  const slot = plotW / data.length
  const barW = Math.max(2, slot - GAP)
  const y = (v: number) => PAD.top + plotH - (v / top) * plotH

  const hovered = hover !== null ? data[hover] : null

  return (
    <div className="chart" ref={wrap}>
      <svg width={width} height={height} role="img" aria-label={ariaLabel} onMouseLeave={() => setHover(null)}>
        {ticks.map((t) => (
          <g key={t}>
            <line className="chart-grid" x1={PAD.left} x2={width - PAD.right} y1={y(t)} y2={y(t)} />
            <text className="chart-tick" x={PAD.left - 8} y={y(t)} dy="0.32em" textAnchor="end">
              {formatNumber(t)}
            </text>
          </g>
        ))}
        {data.map((d, i) => {
          const x = PAD.left + i * slot + GAP / 2
          const h = Math.max(0, y(0) - y(d.value))
          return (
            <g key={d.key}>
              <path
                className={`chart-bar ${hover !== null && hover !== i ? 'is-dimmed' : ''}`}
                d={roundedTop(x, y(d.value), barW, h, Math.min(4, barW / 2))}
              />
              {d.axisLabel && (
                <text className="chart-tick" x={x + barW / 2} y={height - 8} textAnchor="middle">
                  {d.axisLabel}
                </text>
              )}
              {/* zone de survol plus large que la barre */}
              <rect
                x={PAD.left + i * slot}
                y={PAD.top}
                width={slot}
                height={plotH}
                fill="transparent"
                onMouseEnter={() => setHover(i)}
              />
            </g>
          )
        })}
        <line className="chart-axis" x1={PAD.left} x2={width - PAD.right} y1={y(0)} y2={y(0)} />
      </svg>
      {hovered && hover !== null && (
        <div
          className="chart-tooltip"
          style={{
            left: Math.min(width - 150, Math.max(0, PAD.left + hover * slot + slot / 2 - 70)),
            top: Math.max(0, y(hovered.value) - 58),
          }}
        >
          <span className="chart-tooltip-label">{hovered.label}</span>
          <strong>
            {formatNumber(hovered.value)} {unit}
          </strong>
        </div>
      )}
    </div>
  )
}

function niceStep(raw: number): number {
  const pow = 10 ** Math.floor(Math.log10(Math.max(raw, 1)))
  const n = raw / pow
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * pow
}

/** Rectangle dont seuls les coins du haut sont arrondis (ancré sur la ligne de base). */
function roundedTop(x: number, y: number, w: number, h: number, r: number): string {
  if (h <= 0) return ''
  const rr = Math.min(r, h)
  return `M${x},${y + h} V${y + rr} Q${x},${y} ${x + rr},${y} H${x + w - rr} Q${x + w},${y} ${x + w},${y + rr} V${y + h} Z`
}
