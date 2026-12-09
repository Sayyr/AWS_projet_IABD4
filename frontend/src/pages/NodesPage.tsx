import { useEffect, useState } from 'react'
import { NodeIcon, PlusIcon, TrashIcon, CloseIcon } from '../components/Icons'
import { useSubmit } from '../hooks/useSubmit'
import { formatRelative } from '../lib/format'
import {
  listNodes,
  NODE_KIND_LABELS,
  NODE_STATUS_LABELS,
  registerNode,
  removeNode,
  type NodeKind,
  type RelayNode,
} from '../services/nodes'
import { ROOMS } from '../services/rooms'

/**
 * Nodes relais — page EXPÉRIMENTALE, hors MVP.
 * Maquette de la piste d'évolution du doc : passerelle Meshtastic / serveur relais.
 */
export function NodesPage() {
  const [nodes, setNodes] = useState<RelayNode[] | null>(null)
  const [formOpen, setFormOpen] = useState(false)

  useEffect(() => {
    let alive = true
    void listNodes().then((n) => alive && setNodes(n))
    return () => {
      alive = false
    }
  }, [])

  async function onRemove(id: string) {
    await removeNode(id)
    setNodes((list) => list?.filter((n) => n.id !== id) ?? null)
  }

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <h1>
            Nodes relais <span className="badge badge-secondary">Expérimental</span>
          </h1>
          <p className="muted">
            Un node est un système embarqué (passerelle LoRa Meshtastic, Raspberry Pi) ou un petit serveur qui relaie
            vers le chat les messages écrits hors d’Internet, en zone blanche. Piste d’évolution, hors du périmètre MVP.
          </p>
        </div>
        <div className="page-header-meta">
          <button className="btn btn-primary" onClick={() => setFormOpen(true)}>
            <PlusIcon size={16} /> Déclarer un node
          </button>
        </div>
      </header>

      <div className="node-flow card">
        <FlowStep title="Appareil LoRa" text="Message écrit hors réseau" />
        <FlowArrow />
        <FlowStep title="Node relais" text="Passerelle Meshtastic / serveur" highlight />
        <FlowArrow />
        <FlowStep title="API Gateway WSS" text="sendMessage authentifié" />
        <FlowArrow />
        <FlowStep title="Salon Hodhod" text="Diffusé aux membres" />
      </div>

      {!nodes ? (
        <div className="page-loading">
          <span className="spinner" /> Chargement des nodes…
        </div>
      ) : nodes.length === 0 ? (
        <div className="empty card">
          <NodeIcon size={32} />
          <p>Aucun node déclaré.</p>
        </div>
      ) : (
        <div className="node-grid">
          {nodes.map((n) => (
            <NodeCard key={n.id} node={n} onRemove={() => void onRemove(n.id)} />
          ))}
        </div>
      )}

      {formOpen && (
        <NodeForm
          onClose={() => setFormOpen(false)}
          onCreated={(node) => {
            setNodes((list) => [...(list ?? []), node])
            setFormOpen(false)
          }}
        />
      )}
    </div>
  )
}

function FlowStep({ title, text, highlight }: { title: string; text: string; highlight?: boolean }) {
  return (
    <div className={`flow-step ${highlight ? 'is-highlight' : ''}`}>
      <strong>{title}</strong>
      <span>{text}</span>
    </div>
  )
}

function FlowArrow() {
  return (
    <span className="flow-arrow" aria-hidden="true">
      →
    </span>
  )
}

function NodeCard({ node, onRemove }: { node: RelayNode; onRemove: () => void }) {
  return (
    <article className="card node-card">
      <header className="node-card-header">
        <div>
          <h2 className="mono">{node.name}</h2>
          <p className="muted">{NODE_KIND_LABELS[node.kind]}</p>
        </div>
        <span className={`node-status node-${node.status}`}>
          <span className="conn-dot" aria-hidden="true" />
          {NODE_STATUS_LABELS[node.status]}
        </span>
      </header>
      <dl className="node-stats">
        <div>
          <dt>Emplacement</dt>
          <dd>{node.location}</dd>
        </div>
        <div>
          <dt>Dernier contact</dt>
          <dd>{formatRelative(node.lastSeen)}</dd>
        </div>
        <div>
          <dt>Relayés (24 h)</dt>
          <dd>{node.relayed24h}</dd>
        </div>
        <div>
          <dt>Signal</dt>
          <dd>{node.rssi !== undefined ? `${node.rssi} dBm` : '—'}</dd>
        </div>
      </dl>
      <footer className="node-card-footer">
        <div className="node-rooms">
          {node.rooms.map((r) => (
            <span key={r} className="chip">
              #{r}
            </span>
          ))}
        </div>
        <button className="icon-btn" onClick={onRemove} title="Retirer ce node">
          <TrashIcon size={18} />
        </button>
      </footer>
    </article>
  )
}

function NodeForm({ onClose, onCreated }: { onClose: () => void; onCreated: (node: RelayNode) => void }) {
  const [name, setName] = useState('')
  const [kind, setKind] = useState<NodeKind>('lora')
  const [location, setLocation] = useState('')
  const [rooms, setRooms] = useState<string[]>(['general'])

  const { loading, error, onSubmit } = useSubmit(async () => {
    if (!/^[a-z0-9-]{3,32}$/.test(name)) throw new Error('Nom : 3 à 32 caractères, minuscules, chiffres et tirets.')
    if (rooms.length === 0) throw new Error('Choisissez au moins un salon à relayer.')
    onCreated(await registerNode({ name, kind, location: location.trim() || 'Non renseigné', rooms }))
  })

  function toggleRoom(id: string) {
    setRooms((list) => (list.includes(id) ? list.filter((r) => r !== id) : [...list, id]))
  }

  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <form className="modal card" onSubmit={onSubmit} role="dialog" aria-label="Déclarer un node">
        <header className="modal-header">
          <h2>Déclarer un node</h2>
          <button type="button" className="icon-btn" onClick={onClose} title="Fermer">
            <CloseIcon />
          </button>
        </header>
        {error && <div className="alert alert-error">{error}</div>}
        <div className="field">
          <label htmlFor="node-name">Identifiant</label>
          <input
            id="node-name"
            className="input mono"
            placeholder="esgi-toit"
            value={name}
            onChange={(e) => setName(e.target.value.toLowerCase())}
            autoFocus
          />
        </div>
        <div className="field">
          <label htmlFor="node-kind">Type</label>
          <select id="node-kind" className="input" value={kind} onChange={(e) => setKind(e.target.value as NodeKind)}>
            {Object.entries(NODE_KIND_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="node-location">Emplacement</label>
          <input
            id="node-location"
            className="input"
            placeholder="Refuge, campus, domicile…"
            value={location}
            onChange={(e) => setLocation(e.target.value)}
          />
        </div>
        <fieldset className="field">
          <legend>Salons relayés</legend>
          <div className="chip-select">
            {ROOMS.map((r) => (
              <label key={r.id} className={`chip chip-toggle ${rooms.includes(r.id) ? 'is-active' : ''}`}>
                <input type="checkbox" checked={rooms.includes(r.id)} onChange={() => toggleRoom(r.id)} />#{r.name}
              </label>
            ))}
          </div>
        </fieldset>
        <p className="hint">
          Simulation : le node apparaît en ligne, mais aucun appareil réel n’est appairé. Côté AWS, un node
          s’authentifierait comme un utilisateur Cognito dédié.
        </p>
        <footer className="modal-footer">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Annuler
          </button>
          <button className="btn btn-primary" disabled={loading}>
            {loading ? 'Enregistrement…' : 'Déclarer'}
          </button>
        </footer>
      </form>
    </div>
  )
}
