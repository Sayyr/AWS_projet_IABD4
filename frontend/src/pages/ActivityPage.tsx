import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { BarList } from '../components/charts/BarList'
import { ColumnChart } from '../components/charts/ColumnChart'
import { CodeIcon } from '../components/Icons'
import { useAuth } from '../context/AuthContext'
import { formatBytes, formatNumber, formatRelative } from '../lib/format'
import { fetchActivityReport } from '../services/analytics'
import { ROOMS } from '../services/rooms'
import type { ActivityReport } from '../types/contract'

/** Tableau de bord sur les requêtes Athena. Ne lit jamais les tables du chat. */
export function ActivityPage() {
  const { session } = useAuth()
  const idToken = session?.idToken
  const [report, setReport] = useState<ActivityReport | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (!idToken) return
    const request = new AbortController()
    fetchActivityReport(idToken, request.signal).then(setReport, (err: unknown) => {
      if (request.signal.aborted) return
      setError(err instanceof Error && err.message.startsWith('Le tableau') ? err.message : 'Connexion impossible.')
    })
    return () => request.abort()
  }, [idToken, attempt])

  const reload = useCallback(() => {
    setReport(null)
    setError(null)
    setAttempt((n) => n + 1)
  }, [])

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <h1>Activité</h1>
          <p className="muted">
            Requêtes Athena sur le data lake S3 (archivé depuis DynamoDB Streams). Les analyses ne touchent jamais aux
            tables du chat.
          </p>
        </div>
        <div className="page-header-meta">
          <span className="muted">7 derniers jours</span>
          <button className="btn btn-ghost btn-sm" onClick={reload} disabled={!report && !error}>
            Actualiser
          </button>
        </div>
      </header>

      {error ? (
        <div className="alert alert-error">{error}</div>
      ) : !report ? (
        <div className="page-loading">
          <span className="spinner" /> Exécution des requêtes Athena…
        </div>
      ) : report.byRoom.length === 0 ? (
        <p className="muted">Aucun message archivé sur la période.</p>
      ) : (
        <Dashboard report={report} />
      )}
    </div>
  )
}

function Dashboard({ report }: { report: ActivityReport }) {
  // Athena ne renvoie que les salons et les heures où il s'est passé quelque chose : on complète avec des zéros.
  const rooms = ROOMS.map((r) => ({
    room: r.name,
    messages: report.byRoom.find((row) => row.room === r.id)?.messages ?? 0,
  })).sort((a, b) => b.messages - a.messages)
  const hours = Array.from({ length: 24 }, (_, hour) => ({
    hour,
    messages: report.byHour.find((row) => row.hour === hour)?.messages ?? 0,
  }))
  const users = report.activeUsers
  const total = rooms.reduce((s, r) => s + r.messages, 0)
  const topRoom = rooms.reduce((a, b) => (b.messages > a.messages ? b : a))
  const peak = hours.reduce((a, b) => (b.messages > a.messages ? b : a))

  return (
    <>
      <div className="kpis">
        <Kpi label="Messages" value={formatNumber(total)} note="sur la période" />
        <Kpi
          label="Salon le plus actif"
          value={`#${topRoom.room}`}
          note={`${formatNumber(topRoom.messages)} messages`}
        />
        <Kpi label="Heure de pointe" value={`${peak.hour} h`} note={`${formatNumber(peak.messages)} messages`} />
        <Kpi label="Utilisateurs actifs" value={formatNumber(users.length)} note="les 10 premiers au plus" />
      </div>

      <div className="dash-grid">
        <QueryCard title="Messages par salon" sql={report.sql.byRoom}>
          <BarList rows={rooms.map((r) => ({ label: `#${r.room}`, value: r.messages }))} unit="messages" />
        </QueryCard>

        <QueryCard
          title="Heures de pointe"
          subtitle="Messages par heure de la journée (heure de Paris), cumulés sur 7 jours"
          sql={report.sql.byHour}
          wide
        >
          <ColumnChart
            data={hours.map((h) => ({
              key: h.hour,
              axisLabel: h.hour % 3 === 0 ? `${h.hour}h` : '',
              label: `${h.hour} h – ${h.hour + 1} h`,
              value: h.messages,
            }))}
            unit="messages"
            ariaLabel={`Messages par heure, pic à ${peak.hour} h avec ${peak.messages} messages`}
          />
        </QueryCard>

        <QueryCard title="Utilisateurs actifs" sql={report.sql.activeUsers} wide>
          <table className="table">
            <thead>
              <tr>
                <th>Utilisateur</th>
                <th className="num">Messages</th>
                <th className="num">Salons</th>
                <th>Dernier message</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.username}>
                  <td>{u.username}</td>
                  <td className="num">{formatNumber(u.messages)}</td>
                  <td className="num">{u.rooms}</td>
                  <td className="muted">{formatRelative(u.lastSeen)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </QueryCard>
      </div>

      <p className="page-foot muted">
        {report.scannedBytes > 0
          ? `${formatBytes(report.scannedBytes)} lus dans S3 par Athena`
          : 'Résultats de moins d’une minute réutilisés par Athena'}{' '}
        · partitions room=/date= · table Glue <code>hodhod_datalake.messages</code>
      </p>
    </>
  )
}

function Kpi({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <div className="card kpi">
      <span className="kpi-label">{label}</span>
      <span className="kpi-value">{value}</span>
      <span className="kpi-note">{note}</span>
    </div>
  )
}

function QueryCard({
  title,
  subtitle,
  sql,
  wide,
  children,
}: {
  title: string
  subtitle?: string
  sql: string
  wide?: boolean
  children: ReactNode
}) {
  const [showSql, setShowSql] = useState(false)
  return (
    <section className={`card query-card ${wide ? 'is-wide' : ''}`}>
      <header className="query-card-header">
        <div>
          <h2>{title}</h2>
          {subtitle && <p className="muted">{subtitle}</p>}
        </div>
        <button className={`btn btn-ghost btn-sm ${showSql ? 'is-active' : ''}`} onClick={() => setShowSql((v) => !v)}>
          <CodeIcon size={15} />
          {showSql ? 'Masquer le SQL' : 'Voir le SQL'}
        </button>
      </header>
      {showSql && <pre className="sql">{sql}</pre>}
      {children}
    </section>
  )
}
