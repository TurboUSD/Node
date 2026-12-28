'use client'

// components/NodeCard.tsx — what "My node" and the settings page share: the node's own card
// (name, status, three figures), the way in for its owner, and the token this browser keeps.

import type { ReactNode } from 'react'
import { VerifiedBadge, GenesisBadge } from '@/components/NodeBadges'
import { NodePfp, StatusDot, fmtTusd, headSize } from '@/components/NodeBits'

const C = { card: '#111413', surface: '#191d1b', border: 'rgba(255,255,255,0.14)', text: '#f5f5f5', soft: '#c5c5c5', muted: '#8a8a8a', green: '#43e397' }

// The owner's token arrives once, in the link of the device's QR. This browser keeps it, so the
// owner scans the device a single time; "Change node" forgets it.
const key = (code: string) => `turbousd_node_token_${code}`
export function savedToken(code: string): string {
  try { return localStorage.getItem(key(code)) ?? '' } catch { return '' }
}
export function keepToken(code: string, token: string | null) {
  try { if (token) localStorage.setItem(key(code), token); else localStorage.removeItem(key(code)) } catch { /* private mode */ }
}

export interface CardNode {
  node_code: string
  display_name: string | null
  twitter_handle?: string | null
  is_verified: boolean
  is_genesis?: boolean
  is_online?: boolean
  blocks_won: number
  total_tusd_earned: number
  total_uptime_seconds: number | null
  uptime_seconds: number | null
}

export function fmtUptime(secs: number): string {
  if (secs <= 0) return '—'
  if (secs < 3600)  return `${Math.max(1, Math.floor(secs / 60))}m`
  if (secs < 86400) return `${Math.floor(secs / 3600)}h ${Math.floor((secs % 3600) / 60)}m`
  return `${Math.floor(secs / 86400)}d ${Math.floor((secs % 86400) / 3600)}h`
}

export default function NodeCard({ node, side, children }: { node: CardNode; side?: ReactNode; children?: ReactNode }) {
  const name = node.display_name || node.node_code
  const figures = [
    { label: 'Earned', value: fmtTusd(node.total_tusd_earned) },
    { label: 'Blocks', value: String(node.blocks_won) },
    { label: 'Uptime', value: fmtUptime(node.total_uptime_seconds || node.uptime_seconds || 0) },
  ]
  return (
    <div style={{ background: C.card, border: `1px solid ${C.border}`, borderRadius: 14, padding: 16 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <NodePfp handle={node.twitter_handle} name={name} size={50} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
            <StatusDot online={!!node.is_online} />
            <span translate="no" style={{ fontSize: headSize(name, 19, 200), fontWeight: 600, lineHeight: 1.3, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{name}</span>
            {node.is_verified && <VerifiedBadge />}
            {node.is_genesis && <GenesisBadge />}
          </div>
          {/* the code, and on the same line what can be done from here: the name keeps the whole width */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, fontSize: 13, color: C.muted, whiteSpace: 'nowrap' }}>
            <span translate="no">#{node.node_code}</span>
            {side}
          </div>
        </div>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8, marginTop: 14 }}>
        {figures.map(f => (
          <div key={f.label} style={{ background: C.surface, borderRadius: 10, padding: '10px 6px', textAlign: 'center' }}>
            <div translate="no" style={{ fontSize: 16, fontWeight: 600, whiteSpace: 'nowrap' }}>{f.value}</div>
            <div style={{ fontSize: 12, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', color: C.muted, marginTop: 2 }}>{f.label}</div>
          </div>
        ))}
      </div>
      {children}
    </div>
  )
}

/** How an owner gets in: the device holds the key. */
export function QrSteps() {
  return (
    <ol style={{ margin: 0, padding: 0, listStyle: 'none', display: 'grid', gap: 8, fontSize: 14, lineHeight: 1.45, color: C.soft }}>
      {['Tap the QR icon at the bottom of your device.', 'Scan the code: your settings open here.'].map((t, i) => (
        <li key={t} style={{ display: 'flex', gap: 10 }}>
          <span aria-hidden style={{ color: C.green, fontWeight: 600 }}>{i + 1}</span>
          <span>{t}</span>
        </li>
      ))}
    </ol>
  )
}
