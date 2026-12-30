'use client'

// components/NodeOverlay.tsx — the node "card" as a superimposed bottom-sheet
// overlay, fetched by node_code from public_node_directory. Used by the block
// explorer (tap the winner's name/id) and reusable anywhere a node reference
// should expand into its full card.

import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { VerifiedBadge, UnverifiedBadge, GenesisBadge, LocationNote } from './NodeBadges'
import { NodePfp, StatusDot, headSize, nameSize } from './NodeBits'

const C = {
  green: '#43e397', blue: '#5b8dee', yellow: '#ffcf72',
  card: '#111413', border: 'rgba(255,255,255,0.14)', text: '#f5f5f5',
  muted: '#8a8a8a',
  surface: '#191d1b',
  statVal: '#f5f5f5',
}

interface NodeRow {
  node_code: string
  display_name: string | null
  bio: string | null
  is_verified: boolean
  is_genesis: boolean
  is_online: boolean
  total_tusd_earned: number
  blocks_won: number
  uptime_seconds: number | null
  total_uptime_seconds: number | null
  created_at: string
  last_seen_at: string | null
  twitter_handle: string | null
  country: string | null
  city: string | null
}

function timeSince(iso: string): string {
  const s = Math.floor((Date.now() - new Date(iso).getTime()) / 1000)
  if (s < 60) return `${s}s ago`
  if (s < 3600) return `${Math.floor(s / 60)}m ago`
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`
  const d = Math.floor(s / 86400)
  return d === 1 ? '1 day ago' : `${d} days ago`
}

function fmtUptime(secs: number): string {
  if (secs <= 0) return '—'
  if (secs < 60) return `${secs}s`
  if (secs < 3600) return `${Math.floor(secs / 60)}m`
  if (secs < 86400) return `${Math.floor(secs / 3600)}h ${Math.floor((secs % 3600) / 60)}m`
  return `${Math.floor(secs / 86400)}d ${Math.floor((secs % 86400) / 3600)}h`
}

function joinDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
}

export default function NodeOverlay({ nodeCode, onClose }: { nodeCode: string; onClose: () => void }) {
  const [node, setNode] = useState<NodeRow | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let alive = true
    supabase.from('public_node_directory').select('*').eq('node_code', nodeCode).maybeSingle()
      .then(({ data }) => { if (alive) { setNode(data as NodeRow | null); setLoading(false) } })
    return () => { alive = false }
  }, [nodeCode])

  const totalUptime = node ? (node.total_uptime_seconds ?? node.uptime_seconds ?? 0) : 0
  const location = node ? [node.city, node.country].filter(Boolean).join(', ') : ''
  const name = node?.display_name || `Node #${nodeCode}`

  function shareOnX() {
    if (!node) return
    const up = totalUptime > 0 ? ` · ${fmtUptime(totalUptime)} uptime` : ''
    const text = `Node "${name}" is live on the @TurboUSD network ⛏\n${node.blocks_won} blocks won · ${node.total_tusd_earned.toFixed(2)} ₸USD earned${up}`
    const url = `https://network.turbousd.com/node/${nodeCode}`
    window.open(`https://x.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`, '_blank')
  }

  return (
    <>
      {/* Soft "alive" pulse for the online dot (matches the device footer dot). */}
      <style>{`@keyframes tgNodePulse{0%,100%{opacity:1}50%{opacity:.5}}`}</style>
      <div onClick={onClose} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.72)', zIndex: 2000 }} />
      <div role="dialog" aria-modal="true" style={{
        position: 'fixed', bottom: 0, left: 0, right: 0, maxWidth: 600, margin: '0 auto',
        background: C.card, border: `1px solid ${C.border}`, borderBottom: 'none',
        borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: '30px 22px calc(40px + env(safe-area-inset-bottom,0px))',
        zIndex: 2001, maxHeight: '82vh', overflowY: 'auto', color: C.text,
        fontFamily: 'var(--tc-sans)',
      }}>
        <button onClick={onClose} aria-label="Close" style={{
          position: 'absolute', top: 14, right: 16, width: 32, height: 32, borderRadius: '50%',
          background: '#141414', border: `1px solid ${C.border}`, color: C.muted, cursor: 'pointer', fontSize: 14,
        }}>✕</button>

        {loading ? (
          <p style={{ color: C.muted, fontSize: 14, padding: '10px 0' }}>Loading node {nodeCode}…</p>
        ) : !node ? (
          <p style={{ color: C.muted, fontSize: 14, padding: '10px 0' }}>Node {nodeCode} isn&apos;t on the network yet.</p>
        ) : (
          <>
            {/* The owner's picture, as tall as the lines beside it: status, name and badges, then id · country · X. */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: node.bio ? 14 : 18 }}>
              <NodePfp handle={node.twitter_handle} name={name} size={70} />
              <div style={{ flex: 1, minWidth: 0, paddingInlineEnd: 28 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                  <StatusDot online={!!node.is_online} size={9} />
                  <span translate="no" style={{ margin: 0, fontWeight: 'bold', lineHeight: 1.25, fontSize: headSize(name, 21, 260), minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{name}</span>
                  {node.is_verified ? <VerifiedBadge size={15} /> : <UnverifiedBadge size={14} />}
                  {node.is_genesis && <GenesisBadge size={16} />}
                </div>
                {(() => {
                  const parts: React.ReactNode[] = []
                  if (node.display_name) parts.push(<span key="id">#{node.node_code}</span>)
                  if (location) parts.push(<span key="loc">{location}<LocationNote /></span>)
                  if (node.twitter_handle) parts.push(
                    <a key="tw" href={`https://x.com/${node.twitter_handle.replace(/^@/, '')}`} target="_blank" rel="noreferrer"
                      style={{ color: C.green, textDecoration: 'none' }}>@{node.twitter_handle.replace(/^@/, '')}</a>,
                  )
                  return parts.length > 0 ? (
                    <div style={{ color: C.muted, fontSize: 13 }}>
                      {parts.map((p, i) => <span key={i}>{i > 0 && ' · '}{p}</span>)}
                    </div>
                  ) : null
                })()}
                {/* Line 3: online now, or since when it is not. Two blocks, so each is translated whole. */}
                <div style={{ display: 'flex', gap: 4, color: C.muted, fontSize: 13, marginTop: 3 }}>
                  {node.is_online ? <div>Online now</div> : node.last_seen_at ? <><div>Last seen</div><div>{timeSince(node.last_seen_at)}</div></> : <div>Offline</div>}
                </div>
              </div>
            </div>

            {node.bio && <p translate="no" style={{ color: C.text, fontSize: 15, lineHeight: 1.7, margin: '0 0 20px' }}>{node.bio}</p>}

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <Stat label="Earned" value={`₸\u200a${node.total_tusd_earned.toLocaleString('en-US', { maximumFractionDigits: 2 })}`} color={C.statVal} />
              <Stat label="Blocks" value={String(node.blocks_won)} color={C.statVal} />
              <Stat label="Uptime" value={fmtUptime(totalUptime)} color={C.statVal} />
              <Stat label="Since" value={joinDate(node.created_at)} color={C.statVal} />
            </div>

            <div style={{ display: 'flex', gap: 10, marginTop: 18 }}>
              <button onClick={shareOnX} className="tc-btn tc-btn--ghost" style={{ flex: '1 1 0', minWidth: 0, padding: '0.8rem 0.6rem' }}>Share on X</button>
              <a href={`/node/${nodeCode}`} className="tc-btn tc-btn--primary" style={{ flex: '1 1 0', minWidth: 0, padding: '0.8rem 0.6rem' }}>Full profile</a>
            </div>
          </>
        )}
      </div>
    </>
  )
}

function Stat({ label, value, color }: { label: string; value: string; color: string }) {
  // Bordered stat card, same format as the map overlay / public node card (2x2 grid).
  return (
    <div style={{
      background: C.surface, border: `1px solid ${C.border}`, borderRadius: 10, padding: '14px 16px',
      display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'flex-start', minWidth: 0,
    }}>
      <div style={{
        fontSize: 16, fontWeight: 'bold', color, lineHeight: 1.2, minHeight: 22,
        display: 'flex', alignItems: 'center', justifyContent: 'center', textAlign: 'center',
      }}>{value}</div>
      <div style={{ fontSize: 10, color: C.muted, marginTop: 4, textTransform: 'uppercase', fontFamily: 'var(--tc-label)', letterSpacing: 0.8 }}>{label}</div>
    </div>
  )
}
