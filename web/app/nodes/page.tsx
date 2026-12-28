'use client'

// app/nodes/page.tsx — network.turbousd.com/nodes
//
// Full directory of every node that has ever registered on the network, online
// or not, verified or not. Linked from each public node page's "Node List"
// button. Sortable by join date (default, earliest first), rewards, blocks or
// uptime. Desktop shows a table; narrow screens collapse to stacked cards.

import { useEffect, useState } from 'react'
import NetworkState from '@/components/NetworkState'
import { supabase } from '@/lib/supabase'
import { VerifiedBadge, UnverifiedBadge, GenesisBadge } from '@/components/NodeBadges'
import NodeOverlay from '@/components/NodeOverlay'
import { NodePfp, StatusDot, Pager, nameSize, fmtTusd } from '@/components/NodeBits'

const C = {
  green:   '#43e397',
  blue:    '#5b8dee',
  bg:      '#000000',
  card:    '#111413',
  surface: '#191d1b',
  border:  'rgba(255,255,255,0.14)',
  text:    '#f5f5f5',
  muted:   '#8a8a8a',
  statVal: '#f5f5f5',
}

interface NodeRow {
  node_code:            string
  display_name:         string | null
  is_verified:          boolean
  is_genesis:           boolean
  is_online:            boolean
  total_tusd_earned:    number
  blocks_won:           number
  total_uptime_seconds: number | null
  uptime_seconds:       number | null
  created_at:           string
  country:              string | null
  twitter_handle:       string | null
}

type SortKey = 'since' | 'rewards' | 'blocks' | 'uptime'
type SortDir = 'asc' | 'desc'
const SORTS: { key: SortKey; label: string }[] = [
  { key: 'since',   label: 'Since' },
  { key: 'rewards', label: 'Rewards' },
  { key: 'blocks',  label: 'Blocks' },
  { key: 'uptime',  label: 'Uptime' },
]
// Direction applied when a sort is FIRST selected; clicking the active sort again flips it.
const DEFAULT_DIR: Record<SortKey, SortDir> = { since: 'asc', rewards: 'desc', blocks: 'desc', uptime: 'desc' }
const PAGE_SIZES = [25, 50, 100]
// 16px in the field on a phone: under that, an iPhone zooms the page in when it is touched.
const TOOLS_CSS = `
.nd-tools{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:14px}
.nd-find{position:relative;flex:0 1 300px;min-width:0}
.nd-find span{position:absolute;inset-block:0;inset-inline-start:12px;display:flex;align-items:center;color:${C.muted};pointer-events:none}
.nd-find input{display:block;width:100%;height:36px;box-sizing:border-box;padding-block:0;padding-inline:36px 12px;background:${C.surface};border:1px solid ${C.border};border-radius:8px;color:${C.text};font:inherit;font-size:13.5px;outline:none;transition:border-color .15s}
.nd-find input:focus{border-color:rgba(0,202,106,.6)}
.nd-sort{display:flex;flex:none;align-items:center;gap:6px}
.nd-sort small{font-size:12px;color:${C.muted};white-space:nowrap}
.nd-sort button{height:36px;white-space:nowrap}
@media (max-width:719px){
.nd-tools{flex-direction:column;align-items:stretch;gap:8px}
.nd-find{flex:none}
.nd-find input{height:42px;font-size:16px}
.nd-find input::placeholder{font-size:14px}
.nd-sort small{display:none}
.nd-sort button{flex:1 1 0;min-width:0;padding-inline:2px!important}
}`

function uptimeOf(n: NodeRow): number {
  return n.total_uptime_seconds ?? n.uptime_seconds ?? 0
}
function fmtUptime(secs: number): string {
  if (secs <= 0) return '—'
  if (secs < 60)    return `${secs}s`
  if (secs < 3600)  return `${Math.floor(secs / 60)}m`
  if (secs < 86400) return `${Math.floor(secs / 3600)}h ${Math.floor((secs % 3600) / 60)}m`
  return `${Math.floor(secs / 86400)}d ${Math.floor((secs % 86400) / 3600)}h`
}
function joinDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
}
function nameOf(n: NodeRow): string {
  return n.display_name || `#${n.node_code}`
}

function cmpAsc(a: NodeRow, b: NodeRow, key: SortKey): number {
  switch (key) {
    case 'since':   return a.created_at.localeCompare(b.created_at)   // earliest first
    case 'rewards': return a.total_tusd_earned - b.total_tusd_earned
    case 'blocks':  return a.blocks_won - b.blocks_won
    case 'uptime':  return uptimeOf(a) - uptimeOf(b)
  }
}
function sortNodes(rows: NodeRow[], key: SortKey, dir: SortDir): NodeRow[] {
  const arr = [...rows].sort((a, b) => cmpAsc(a, b, key))
  if (dir === 'desc') arr.reverse()
  return arr
}

export default function NodesPage() {
  const [rows,    setRows]    = useState<NodeRow[]>([])
  const [sort,    setSort]    = useState<SortKey>('since')
  const [dir,     setDir]     = useState<SortDir>('asc')
  const [query,   setQuery]   = useState('')
  const [page,    setPage]    = useState(0)
  const [pageSize, setPageSize] = useState(25)
  const [overlayCode, setOverlayCode] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)   // the backend did not answer
  const [winW,    setWinW]    = useState(1024)

  // Any change to the result set or ordering jumps back to the first page.
  useEffect(() => { setPage(0) }, [sort, dir, query, pageSize])

  useEffect(() => {
    const on = () => setWinW(window.innerWidth)
    on(); window.addEventListener('resize', on)
    return () => window.removeEventListener('resize', on)
  }, [])

  useEffect(() => {
    setLoading(true)
    supabase
      .from('public_node_directory')
      .select('node_code,display_name,is_verified,is_genesis,is_online,total_tusd_earned,blocks_won,total_uptime_seconds,uptime_seconds,created_at,country,twitter_handle')
      .limit(1000)
      .then(({ data, error }) => {
        setFailed(!!error)
        setRows((data as NodeRow[]) ?? [])
        setLoading(false)
      })
  }, [])

  const q        = query.trim().toLowerCase()
  const filtered = q
    ? rows.filter(n => (n.display_name || '').toLowerCase().includes(q) || n.node_code.toLowerCase().includes(q))
    : rows
  const sorted   = sortNodes(filtered, sort, dir)
  const onlineCt = rows.filter(n => n.is_online).length
  const wide     = winW >= 720

  // Client-side pagination — slices the sorted+filtered set, so it's ready for
  // many entries without breaking sort/search (which need the whole set).
  const totalPages   = Math.max(1, Math.ceil(sorted.length / pageSize))
  const pageClamped   = Math.min(page, totalPages - 1)
  const paged        = sorted.slice(pageClamped * pageSize, pageClamped * pageSize + pageSize)
  const hasPrev      = pageClamped > 0
  const hasNext      = pageClamped < totalPages - 1

  function onSort(key: SortKey) {
    if (key === sort) setDir(d => (d === 'asc' ? 'desc' : 'asc'))   // flip within the same filter
    else { setSort(key); setDir(DEFAULT_DIR[key]) }
  }

  return (
    <div style={s.root}>
      {/* Soft "alive" pulse for online dots (matches the device footer dot). */}
      <style>{`@keyframes tgNodePulse{0%,100%{opacity:1}50%{opacity:.5}}${TOOLS_CSS}`}</style>

      <header style={s.header}>
        <a href="/" style={s.back}>← Network</a>
      </header>

      <div style={s.content}>
        <div style={s.titleRow}>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 10 }}>
            <h1 style={s.h1}>All nodes</h1>
            <span style={s.count}>{rows.length.toLocaleString()} total · {onlineCt} online</span>
          </div>
        </div>

        {/* Search and order on one line; on a phone, the field and under it the four orders, all the same width. */}
        <div className="nd-tools">
          <div className="nd-find">
            <span aria-hidden>
              <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                <circle cx="11" cy="11" r="6.5" />
                <path d="m16 16 4.5 4.5" />
              </svg>
            </span>
            <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search by name or id…" aria-label="Search by name or id…" />
          </div>
          <div className="nd-sort">
            <small>Sort by</small>
            {SORTS.map(o => (
              <button key={o.key} onClick={() => onSort(o.key)}
                style={o.key === sort ? { ...s.sizeBtn, ...s.sizeBtnActive } : s.sizeBtn}>
                {o.label}{o.key === sort ? (dir === 'asc' ? ' ↑' : ' ↓') : ''}
              </button>
            ))}
          </div>
        </div>

        {loading && rows.length === 0
          ? <p style={s.dim}>Loading…</p>
          : rows.length === 0
            ? (failed ? <NetworkState state="error" onRetry={() => window.location.reload()} /> : <p style={s.dim}>No nodes registered yet.</p>)
            : sorted.length === 0
              ? <p style={s.dim}>No nodes match &ldquo;{query}&rdquo;.</p>
              : wide ? <DesktopTable rows={paged} onOpen={setOverlayCode} /> : <MobileList rows={paged} onOpen={setOverlayCode} />
        }

        {rows.length > PAGE_SIZES[0] && sorted.length > 0 && (
          <div className="nd-nav">
            <div className="nd-per">
              <small style={{ fontSize: 12, color: C.muted }}>Per page</small>
              {PAGE_SIZES.map(nn => (
                <button key={nn} onClick={() => setPageSize(nn)}
                  style={nn === pageSize ? { ...s.sizeBtn, ...s.sizeBtnActive } : s.sizeBtn}>{nn}</button>
              ))}
            </div>
            <Pager at={pageClamped + 1} total={totalPages}
              prev={hasPrev ? () => setPage(pageClamped - 1) : null} next={hasNext ? () => setPage(pageClamped + 1) : null} />
          </div>
        )}
      </div>

      {overlayCode && <NodeOverlay nodeCode={overlayCode} onClose={() => setOverlayCode(null)} />}
    </div>
  )
}

function Badges({ n }: { n: NodeRow }) {
  return (
    <>
      {n.is_verified ? <VerifiedBadge size={15} /> : <UnverifiedBadge size={12} />}
      {n.is_genesis && <GenesisBadge size={13} />}
    </>
  )
}

function DesktopTable({ rows, onOpen }: { rows: NodeRow[]; onOpen: (code: string) => void }) {
  return (
    <div style={s.tableWrap}>
      <div style={{ ...s.tr, ...s.thead }}>
        <div style={{ ...s.td, ...s.cNode }}>Node</div>
        <div style={{ ...s.td, ...s.cNum }}>Earned</div>
        <div style={{ ...s.td, ...s.cNum }}>Blocks</div>
        <div style={{ ...s.td, ...s.cNum }}>Uptime</div>
        <div style={{ ...s.td, ...s.cSince }}>Since</div>
      </div>
      {rows.map(n => (
        <div key={n.node_code} onClick={() => onOpen(n.node_code)} role="button" tabIndex={0}
          onKeyDown={e => e.key === 'Enter' && onOpen(n.node_code)} style={{ ...s.tr, cursor: 'pointer' }}>
          <div style={{ ...s.td, ...s.cNode, display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
            <NodePfp handle={n.twitter_handle} name={nameOf(n)} size={26} />
            <StatusDot online={n.is_online} />
            <span translate="no" style={{ ...s.ellip, fontWeight: 600, fontSize: nameSize(nameOf(n), 13, 30, 0.85) }}>{nameOf(n)}</span>
            <Badges n={n} />
          </div>
          <div style={{ ...s.td, ...s.cNum, color: C.green, fontWeight: 700 }}>{`₸${n.total_tusd_earned.toLocaleString('en-US', { maximumFractionDigits: 2 })}`}</div>
          <div style={{ ...s.td, ...s.cNum, color: C.statVal }}>{n.blocks_won}</div>
          <div style={{ ...s.td, ...s.cNum, color: C.statVal }}>{fmtUptime(uptimeOf(n))}</div>
          <div style={{ ...s.td, ...s.cSince, color: C.muted }}>{joinDate(n.created_at)}</div>
        </div>
      ))}
    </div>
  )
}

function MobileList({ rows, onOpen }: { rows: NodeRow[]; onOpen: (code: string) => void }) {
  return (
    <div>
      {rows.map(n => (
        <div key={n.node_code} onClick={() => onOpen(n.node_code)} role="button" tabIndex={0}
          onKeyDown={e => e.key === 'Enter' && onOpen(n.node_code)} style={{ ...s.mCard, cursor: 'pointer' }}>
          <NodePfp handle={n.twitter_handle} name={nameOf(n)} size={44} />
          <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
            <StatusDot online={n.is_online} />
            <span translate="no" style={{ ...s.ellip, color: C.text, fontWeight: 700, fontSize: nameSize(nameOf(n), 15, 22) }}>{nameOf(n)}</span>
            <Badges n={n} />
          </div>
          <div style={s.mMeta}>
            <span style={{ color: C.green, fontWeight: 700 }}>{fmtTusd(n.total_tusd_earned)}</span>
            <span>· {n.blocks_won} blocks</span>
            <span>· {fmtUptime(uptimeOf(n))}</span>
            <span>· {new Date(n.created_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: '2-digit' })}</span>
          </div>
          </div>
        </div>
      ))}
    </div>
  )
}

const s: Record<string, React.CSSProperties> = {
  root:    { minHeight: '70vh', color: C.text, fontFamily: 'var(--tc-sans)' },
  header: {
    display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12,
    width: '100%', maxWidth: 932, margin: '0 auto', padding: '20px 16px 0', boxSizing: 'border-box',
  },
  back:    { color: '#c5c5c5', textDecoration: 'none', fontSize: 14, whiteSpace: 'nowrap' },
  logo:    { fontSize: 16, fontWeight: 'bold', color: C.text },
  content: { maxWidth: 900, margin: '0 auto', padding: '24px 16px 80px' },

  titleRow: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', marginBottom: 14 },
  h1:       { fontSize: 30, fontWeight: 600, letterSpacing: '-0.03em', lineHeight: 1.06, margin: 0 },
  count:    { fontSize: 13, color: C.muted },
  dim:      { color: C.muted, fontSize: 14 },

  sizeRow:       { display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  // outline:none so a clicked (but inactive) button doesn't keep a white focus ring —
  // only the active sort should read as selected (green).
  sizeBtn:       { padding: '7px 12px', background: 'transparent', border: `1px solid ${C.border}`, borderRadius: 8, color: C.muted, fontSize: 12.5, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit', outline: 'none' },
  sizeBtnActive: { background: 'rgba(0,202,106,0.12)', color: C.green, borderColor: 'rgba(0,202,106,0.5)' },


  tableWrap: { background: C.card, border: `1px solid ${C.border}`, borderRadius: 12, overflow: 'hidden', marginBottom: 4 },
  tr:        { display: 'flex', alignItems: 'center', gap: 8, padding: '11px 12px', borderBottom: `1px solid ${C.border}`, textDecoration: 'none', color: C.text, fontSize: 13 },
  thead:     { color: C.muted, fontSize: 11, textTransform: 'uppercase', fontFamily: 'var(--tc-label)', letterSpacing: 0.5, fontWeight: 700 },
  td:        { minWidth: 0 },
  ellip:     { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
  cNode:     { flex: '1 1 150px' },
  cNum:      { flex: '0 0 84px', textAlign: 'right' },
  cSince:    { flex: '0 0 96px', textAlign: 'right' },

  mCard: { display: 'flex', alignItems: 'center', gap: 11, background: C.card, border: `1px solid ${C.border}`, borderRadius: 10, padding: 11, marginBottom: 8, textDecoration: 'none', color: C.text },
  mMeta: { display: 'flex', gap: 5, fontSize: 12, color: C.muted, marginTop: 4, whiteSpace: 'nowrap', overflow: 'hidden' },
}
