import { lazy, Suspense, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Activity, ArrowRight, ArrowUpRight, Clock3, Database, Globe2, LayoutDashboard, MapPin, Network, Route, ShieldAlert, Siren, Waypoints } from 'lucide-react'
import { GraphExplorer, useNodeInfo } from './GraphExplorer'
import { riskColors } from './risk'
import { stages } from './NetworkMap'
import './style.css'

const News = lazy(() => import('./News'))
const views = { overview: 'Overview', network: 'Supply chain network', lanes: 'Shipping lanes', news: 'News & disruptions' }
function currentView() {
  const key = window.location.hash.slice(1)
  return Object.hasOwn(views, key) ? key : 'overview'
}

function Sidebar({ view }) {
  return <aside><a className="brand" href="#overview"><span className="brand-icon"><Waypoints size={23} /></span>AtmoGraph</a>
    <div className="nav-group"><p className="label">Supply chain</p><nav aria-label="Workspace">
      {Object.entries({ overview: LayoutDashboard, network: Network, lanes: Route, news: Globe2 }).map(([key, Icon]) =>
        <a key={key} href={'#' + key} aria-current={view === key ? 'page' : undefined}>
          <Icon size={18} />{views[key]}</a>)}
    </nav></div>
  </aside>
}

function incidentSeverity(score) {
  if (score >= 0.9) return ['Critical', 'critical']
  if (score >= 0.7) return ['High', 'high']
  if (score >= 0.48) return ['Elevated', 'elevated']
  return ['Watch', 'watch']
}

function CommandCenter({ graph, onInspect }) {
  const active = graph.statistics.recent.filter(report =>
    report.matches.some(match => match.node_id && match.state === 'active'))
    .sort((a, b) => b.risk_score - a.risk_score ||
      new Date(b.event_at || b.observed_at || b.processed_at) - new Date(a.event_at || a.observed_at || a.processed_at))
  const [selectedId, setSelectedId] = useState('')
  const featured = active.find(report => report.id === selectedId) ?? active[0]
  const directIds = [...new Set((featured?.matches ?? [])
    .filter(match => match.node_id && match.state === 'active').map(match => match.node_id))]
  const directNodes = graph.nodes.filter(node => directIds.includes(node.id))
  const exposedNodes = graph.nodes.filter(node =>
    !directIds.includes(node.id) && node.exposed_by?.some(id => directIds.includes(id)))
  const [severity, severityClass] = incidentSeverity(featured?.risk_score ?? 0)
  const timestamp = featured?.event_at || featured?.observed_at || featured?.processed_at
  const timeLabel = featured?.event_at ? 'Event' : featured?.observed_at ? 'Observed' : 'Detected'
  const categories = [...new Set((featured?.matches ?? [])
    .filter(match => match.node_id && match.state === 'active').map(match => match.category))]
  const impactNodes = [...directNodes, ...exposedNodes]

  function inspect(report = featured) {
    if (!report) return
    const nodes = [...new Set(report.matches
      .filter(match => match.node_id && match.state === 'active')
      .map(match => match.node_id))]
    if (nodes.length) onInspect({ id: report.id, nodes })
  }

  return <section className="command-center panel" aria-labelledby="command-title">
    <header className="command-header">
      <div className="command-heading">
        <span className="command-icon"><Siren size={19}/></span>
        <div><p className="eyebrow">Operations desk</p><h2 id="command-title">Disruption command center</h2></div>
      </div>
      <span className={'live-status' + (active.length ? ' live-status-alert' : '')}>
        <Activity size={15}/>{graph.statistics.active_disruptions} active
      </span>
    </header>
    {featured ? <div className="command-body">
      <div className="priority-incident">
        <div className="incident-meta">
          <span className={'severity-badge severity-' + severityClass}><ShieldAlert size={14}/>{severity} priority</span>
          <span className="incident-source">{featured.source}</span>
          {timestamp && <span className="incident-time"><Clock3 size={13}/>{timeLabel} · <time dateTime={timestamp}>{new Date(timestamp).toLocaleString()}</time></span>}
        </div>
        <h3>{featured.title}</h3>
        <p className="incident-summary">{categories.join(' · ') || 'Supply chain disruption'} · Rule-based risk score {(featured.risk_score * 100).toFixed(0)}%</p>
        <div className="incident-facilities">
          <span className="impact-label">Directly affected</span>
          {directNodes.map(node => <span className="facility-chip" key={node.id}><MapPin size={13}/>{node.name}</span>)}
          {!directNodes.length && <span className="facility-chip">Facility match pending review</span>}
        </div>
        <div className="incident-actions">
          <button className="primary" onClick={() => inspect()}>Inspect network impact <ArrowUpRight size={15}/></button>
          {featured.url
            ? <a href={featured.url} target="_blank" rel="noreferrer">Open source article <ArrowUpRight size={14}/></a>
            : <a href="#news">Open news &amp; disruptions <ArrowUpRight size={14}/></a>}
        </div>
      </div>
      <aside className="incident-rail" aria-label="Incident impact and priority queue">
        <div className="impact-stats">
          <div><span>Facilities impacted</span><strong>{impactNodes.length}</strong><small>{directNodes.length} direct · {exposedNodes.length} downstream</small></div>
          <div><span>High-risk facilities</span><strong>{graph.statistics.high_risk_nodes}</strong><small>Across the network</small></div>
          <div><span>Potentially exposed</span><strong>{graph.statistics.exposed_nodes}</strong><small>Downstream facilities</small></div>
        </div>
        {active.length > 1 && <div className="priority-queue">
          <div className="queue-heading"><strong>Priority queue</strong><small>{active.length} active incidents</small></div>
          {active.slice(0, 4).map((report, index) => {
            const [label, level] = incidentSeverity(report.risk_score)
            const selected = report.id === featured.id
            return <button className={'queue-item' + (selected ? ' queue-item-selected' : '')} key={report.id}
              aria-pressed={selected} onClick={() => setSelectedId(report.id)}>
              <span className={'queue-marker severity-' + level}>{index + 1}</span>
              <span className="queue-copy"><strong>{report.title}</strong><small>{label} · {(report.risk_score * 100).toFixed(0)}% risk</small></span>
              <ArrowRight size={15}/>
            </button>
          })}
          {active.length > 4 && <a className="queue-more" href="#news">View all disruptions <ArrowUpRight size={13}/></a>}
        </div>}
      </aside>
    </div> : <div className="command-clear">
      <span><Activity size={19}/></span><div><strong>No active disruptions</strong><p>The network is clear. New matched incidents will appear here as they are detected.</p></div>
      <a href="#news">Review news &amp; disruptions <ArrowUpRight size={14}/></a>
    </div>}
    <div className="command-footer">
      <span>{graph.nodes.length} facilities</span><i/>
      <span>{graph.edges.length} shipping lanes</span><i/>
      <span>{graph.statistics.recent.length} recent matched {graph.statistics.recent.length === 1 ? 'report' : 'reports'}</span>
    </div>
  </section>
}

function LaneTable({ graph, lanes, title, overview = false }) {
  const byId = new Map(graph.nodes.map(node => [node.id, node.name]))
  return <section className="panel"><header><h2>{title}</h2>
    {overview && <a href="#lanes">View all lanes</a>}</header>
    <div className="scroll-table"><table><thead><tr><th>Origin</th><th>Destination</th><th>Transit</th></tr></thead>
    <tbody>{lanes.map(lane => <tr key={lane.source + '/' + lane.target}>
      <td>{byId.get(lane.source)}</td><td>{byId.get(lane.target)}</td><td>{lane.days == null ? '—' : lane.days + ' d'}</td></tr>)}</tbody></table></div>
  </section>
}

function Details({ graph, facility, onSelect, info }) {
  const Icon = stages[facility.kind].icon
  const evidence = info?.disruption_evidence ?? info?.recent?.[0]
  const exposureNames = graph.nodes.filter(node => facility.exposed_by?.includes(node.id)).map(node => node.name)
  const timestamp = evidence?.event_at ?? evidence?.observed_at ?? evidence?.processed_at
  return <section className="panel"><header><h2>Node details</h2><code>{facility.id}</code></header>
    <div className="details"><label htmlFor="facility">Selected facility</label>
      {graph.nodes.length > 150 && <small>Use Find facility or select a node on the map.</small>}
      <select id="facility" value={facility.id} onChange={event => onSelect(event.target.value)}>
        {(graph.nodes.length > 150 ? [facility] : graph.nodes).map(node => <option key={node.id} value={node.id}>{node.name}</option>)}
      </select>
      <div className="facility-summary" style={{ '--accent': stages[facility.kind].color }}><span className="node-icon"><Icon size={22}/></span>
        <div><strong>{facility.activity}</strong><small>{facility.kind}</small></div></div>
      <div className="place"><MapPin size={15}/>{facility.city}, {facility.country}</div>
      {exposureNames.length > 0 && <p>Potentially exposed through {exposureNames.join(', ')}.</p>}
      {evidence && <div className="facility-evidence">
        <small>{info.disruption_evidence ? 'Disruption evidence' : 'Latest matched report'}</small>
        <strong>{evidence.url ? <a href={evidence.url} target="_blank" rel="noreferrer">{evidence.title}</a> : evidence.title}</strong>
        <small>{evidence.source} · {evidence.event_at ? 'Event' : evidence.observed_at ? 'Observed' : 'Processed'}{' '}
          <time dateTime={timestamp}>{new Date(timestamp).toLocaleString()}</time></small>
      </div>}
      <p>{facility.industry} · {facility.status} · Rule score {facility.risk_score.toFixed(2)}</p>
      {info?.error && <p role="alert">{info.error}</p>}
      {info?.connected && <><p>Connected facilities: {info.connected.map(n=>n.name+' ('+n.kind+')').join(', ') || 'None'}</p>
      {['upstream','downstream'].map(k=><details key={k}><summary>{k} ({Object.keys(info[k]).length})</summary><p>{Object.keys(info[k]).join(', ') || 'None'}</p></details>)}
      {facility.id === 'PORT-RTM' && <p><a href="https://services9.arcgis.com/weJ1QsnbMYJlCHdG/arcgis/rest/services/Daily_Ports_Data/FeatureServer/0/query?where=portid%3D%27port1114%27%20AND%20year%3D2025%20AND%20month%3D10%20AND%20day%3D10&outFields=portname%2Cyear%2Cmonth%2Cday%2Cportcalls_container&returnGeometry=false&f=pjson" target="_blank" rel="noreferrer">IMF PortWatch · container calls on 10 Oct 2025</a> · The outbound demo lane is synthetic.</p>}
      {facility.events?.length > 0 && <p>Potentially exposed industries: {[...new Set(graph.nodes.filter(n=>info.downstream[n.id]).map(n=>n.industry))].join(', ') || 'None'}</p>}
      {info.industry_context?.links.length > 0 && <details><summary>Historical industry flows · OECD {info.industry_context.year}</summary>
        <p>Positive intermediate inputs in the national sector tables.</p>
        {info.industry_context.links.map(l=><p key={l.origin}>{l.origin} → {l.target}</p>)}
        <a href={info.industry_context.url} target="_blank" rel="noreferrer">Original OECD matrix</a></details>}
      </>}</div>
  </section>
}

function RecentAlerts({ reports }) {
  return <section className="panel alerts"><header><h2>Recent alerts</h2>{reports.length > 0 && <a href="#news">View news</a>}</header>
    {reports.length ? <ul className="alert-list">{reports.slice(0, 4).map(report =>
      <li key={report.id}><small>{report.source} · {new Date(report.processed_at).toLocaleDateString()}</small>
        <strong>{report.title}</strong></li>)}</ul> :
      <div className="empty-alerts"><strong>No matched disruptions yet</strong><p>Fetch headlines or analyze a report to see alerts here.</p>
        <a href="#news">Open news &amp; disruptions</a></div>}
  </section>
}

function Workspace({ graph, view, selected, onSelect, report, onInspect }) {
  const currentId = graph.nodes.some(n=>n.id===selected) ? selected : graph.nodes[0]?.id
  const info = useNodeInfo(currentId,graph)
  if (graph.nodes.length === 0) return <div className="notice">The network is empty. Run the seed command in the Week 1 guide, then refresh.</div>
  const facility = graph.nodes.find(node => node.id === selected) ?? graph.nodes[0]
  const lanes = graph.edges.filter(lane => lane.source === facility.id || lane.target === facility.id)
  if (view === 'lanes') return <LaneTable graph={graph} lanes={graph.edges} title="Lane directory" />
  return <>
    {view === 'overview' && <CommandCenter graph={graph} onInspect={onInspect}/>}
    <div className="network-workspace">
      <div className="map-column">
      <section className="panel topology"><header><h2>Network map</h2>
        {view === 'overview' && <a href="#network">Open network explorer</a>}</header>
        <GraphExplorer key={view === 'network' ? report?.id ?? 'network' : 'overview'}
          graph={graph} selected={facility.id} onSelect={onSelect} info={info}
          report={view === 'network' ? report : null}/>
        <div className="map-footer"><div className="legend">{Object.entries(riskColors).map(([name, color]) =>
          <span key={name}><i style={{ background: color }}/>{{normal:'Normal',moderate:'Moderate risk',exposed:'Exposed',disrupted:'Disrupted'}[name]}</span>)}</div>
          <small>Origin <ArrowRight size={13}/> Destination</small></div>
      </section>
      {view === 'overview' && <LaneTable graph={graph} lanes={lanes} title="Connected lanes" overview />}
      </div>
      <div className="lower">
        {view === 'overview' && <RecentAlerts reports={graph.statistics.recent}/>}
        <Details graph={graph} facility={facility} info={info} onSelect={onSelect}/>
        {view !== 'overview' && <LaneTable graph={graph} lanes={lanes} title="Connected lanes" overview />}</div>
    </div>
  </>
}

const headings = {
  news: ['News & disruptions'],
  overview: ['Network overview', 'Electronics supply chain'],
  network: ['Supply chain network', 'Select a facility to inspect its shipping dependencies.'],
  lanes: ['Shipping lanes'],
}

function App() {
  const [view, setView] = useState(currentView)
  const [graph, setGraph] = useState(null)
  const [selected, setSelected] = useState('MFG-01')
  const [report, setReport] = useState(null)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    const change = () => setView(currentView())
    window.addEventListener('hashchange', change)
    return () => window.removeEventListener('hashchange', change)
  }, [])
  useEffect(() => {
    const controller = new AbortController()
    async function load() {
      setError('')
      try {
        const response = await fetch('/api/graph', { signal: controller.signal })
        if (!response.ok) throw new Error()
        setGraph(await response.json())
      } catch {
        if (!controller.signal.aborted) setError('Could not load the network. Check that FastAPI and the configured data source are available.')
      }
    }
    load()
    return () => controller.abort()
  }, [attempt])
  useEffect(() => { const timer = setInterval(()=>setAttempt(v=>v+1), 60000); return ()=>clearInterval(timer) }, [])
  return <div className={'app view-' + view}><Sidebar view={view}/><main>
    <div className="content"><header className="page-header"><div>
      <h1>{headings[view][0]}</h1>{headings[view][1] && <p className="subtitle">{headings[view][1]}</p>}
      </div>{graph && <span className="snapshot"><Database size={14}/>{graph.source === 'neo4j' ? 'Neo4j demo data' : 'Local demo data'}</span>}</header>
      {error ? <div className="notice" role="alert">{error} <button onClick={() => setAttempt(attempt + 1)}>Retry</button></div>
        : view === 'news' ? <Suspense fallback={<p>Loading news…</p>}><News refreshKey={attempt} onUpdate={()=>setAttempt(v=>v+1)} onAffected={entry=>{
          setReport(entry)
          setSelected(entry.nodes[0])
          window.location.hash='network'
        }}/></Suspense>
        : graph ? <Workspace graph={graph} view={view} selected={selected} onSelect={setSelected} report={report}
          onInspect={entry => {
            setSelected(entry.nodes[0])
            setReport(entry)
            window.location.hash = 'network'
          }}/>
        : <p role="status">Loading network…</p>}
    </div></main></div>
}

createRoot(document.getElementById('root')).render(<App/>)
