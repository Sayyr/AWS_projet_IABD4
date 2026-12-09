import { useEffect, useState, type ReactNode } from 'react'
import { BarList } from '../components/charts/BarList'
import { ColumnChart } from '../components/charts/ColumnChart'
import { CodeIcon } from '../components/Icons'
import { isMock } from '../config'
import { formatNumber, formatRelative } from '../lib/format'
import { fetchActivityReport, type ActivityReport } from '../services/analytics'

/** Tableau de bord sur les requêtes Athena (feature 13). Ne lit jamais les tables du chat. */
export function ActivityPage() {
  const [report, setReport] = useState<ActivityReport | null>(null)

  useEffect(() => {
    let alive = true
    void fetchActivityReport().then((r) => alive && setReport(r))
    return () => {
      alive = false
    }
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
          {isMock && <span className="badge badge-secondary">Données de démo</span>}
          {report && <span className="muted">{report.period}</span>}
        </div>
      </header>

      {!report ? (
        <div className="page-loading">
          <span className="spinner" /> Exécution des requêtes Athena…
        </div>
      ) : (
        <Dashboard report={report} />
      )}
    </div>
  )
}

function Dashboard({ report }: { report: ActivityReport }) {
  const rooms = report.byRoom.rows
  const hours = report.byHour.rows
  const users = report.activeUsers.rows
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
        <Kpi label="Utilisateurs actifs" value={formatNumber(users.length)} note="au moins un message" />
      </div>

      <div className="dash-grid">
        <QueryCard title={report.byRoom.title} sql={report.byRoom.sql}>
          <BarList rows={rooms.map((r) => ({ label: `#${r.room}`, value: r.messages }))} unit="messages" />
        </QueryCard>

        <QueryCard
          title={report.byHour.title}
          subtitle="Messages par heure de la journée, cumulés sur 7 jours"
          sql={report.byHour.sql}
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

        <QueryCard title={report.activeUsers.title} sql={report.activeUsers.sql} wide>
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
        Données analysées par Athena : {report.scannedMb.toLocaleString('fr-FR')} Mo · partitions room=/date= · table
        Glue <code>hodhod_datalake.messages</code>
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
