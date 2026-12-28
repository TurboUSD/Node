'use client'

// app/my-node/page.tsx — "My Node". One card that changes: first it asks for the node's code; once it
// has it (kept in this browser) it is the node itself, with its settings and its public profile a tap away.

import { useCallback, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabase'
import NodeCard, { QrSteps, keepToken, savedToken, type CardNode } from '@/components/NodeCard'

const C = { bg: '#000000', card: '#111413', surface: '#191d1b', border: 'rgba(255,255,255,0.14)', text: '#f5f5f5', soft: '#c5c5c5', muted: '#8a8a8a', red: '#ff6b6b' }
const SAVED = 'turbousd_node_code'

export default function MyNodePage() {
  const router = useRouter()
  const [ready, setReady] = useState(false)   // what this browser remembers has been read
  const [node, setNode] = useState<CardNode | null>(null)
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [steps, setSteps] = useState(false)   // how to get to the settings, asked for without the device's token

  const load = useCallback(async (raw: string) => {
    const norm = raw.trim().toUpperCase().replace(/^#/, '')
    if (!norm) return
    setBusy(true); setError(null)
    const { data, error: failed } = await supabase
      .from('public_node_directory')
      .select('node_code, display_name, is_verified, is_genesis, is_online, blocks_won, total_tusd_earned, total_uptime_seconds, uptime_seconds')
      .eq('node_code', norm)
      .maybeSingle()
    setBusy(false)
    if (data) {
      try { localStorage.setItem(SAVED, norm) } catch { /* private mode */ }
      setNode(data as CardNode); setCode(''); setSteps(false)
    } else {
      setCode(norm)
      setError(failed ? 'The network is not answering. Try again in a minute.' : 'No node has that code.')
    }
  }, [])

  useEffect(() => {
    let saved = ''
    try { saved = localStorage.getItem(SAVED) ?? '' } catch { /* private mode */ }
    if (saved) load(saved).finally(() => setReady(true))
    else setReady(true)
  }, [load])

  function change() {
    if (node) keepToken(node.node_code, null)
    try { localStorage.removeItem(SAVED) } catch { /* private mode */ }
    setNode(null); setSteps(false); setError(null)
  }

  function customize() {
    if (!node) return
    if (savedToken(node.node_code)) router.push(`/setup/${node.node_code}`)
    else setSteps(v => !v)
  }

  return (
    <main style={{ minHeight: '70vh', background: C.bg, color: C.text, fontFamily: 'var(--tc-sans)' }}>
      <div style={{ maxWidth: 560, margin: '0 auto', padding: '32px 16px 80px' }}>
        <h1 className="tc-display" style={{ fontSize: 30, lineHeight: 1.06, margin: '0 0 18px' }}>My node</h1>

        {!ready ? (
          <div aria-hidden style={{ height: 190, background: C.card, border: `1px solid ${C.border}`, borderRadius: 14 }} />
        ) : node ? (
          <NodeCard node={node} side={
            <button type="button" onClick={change} style={{ background: 'none', border: 0, padding: '4px 0', color: C.muted, fontFamily: 'inherit', fontSize: 13, whiteSpace: 'nowrap', cursor: 'pointer', textDecoration: 'underline', textUnderlineOffset: 3 }}>Change node</button>
          }>
            <div className="tn-pair" style={{ marginTop: 14 }}>
              <button type="button" onClick={customize} aria-expanded={steps} className="tc-btn tc-btn--ghost">Customize</button>
              <a href={`/node/${node.node_code}`} className="tc-btn tc-btn--primary">View profile</a>
            </div>
            {steps && (
              <div style={{ marginTop: 14, paddingTop: 14, borderTop: `1px solid ${C.border}` }}><QrSteps /></div>
            )}
          </NodeCard>
        ) : (
          <form onSubmit={e => { e.preventDefault(); load(code) }} style={{ background: C.card, border: `1px solid ${C.border}`, borderRadius: 14, padding: 16 }}>
            <label htmlFor="node-code" style={{ display: 'block', fontSize: 14, color: C.soft, marginBottom: 10 }}>The 4 characters shown on your device.</label>
            <div style={{ display: 'flex', gap: 8 }}>
              <input id="node-code" value={code} onChange={e => { setCode(e.target.value); setError(null) }}
                placeholder="9B17" autoCapitalize="characters" autoCorrect="off" autoComplete="off" spellCheck={false} maxLength={8}
                style={{ flex: 1, minWidth: 0, background: C.surface, border: `1px solid ${error ? C.red : C.border}`, borderRadius: 8, padding: '11px 14px', color: C.text, fontSize: 16, outline: 'none', textTransform: 'uppercase', fontFamily: 'inherit' }} />
              <button type="submit" disabled={busy || !code.trim()} className="tc-btn tc-btn--primary" style={{ flexShrink: 0 }}>Open</button>
            </div>
            {error && <p role="alert" style={{ margin: '10px 0 0', fontSize: 13, color: C.red }}>{error}</p>}
          </form>
        )}
      </div>
    </main>
  )
}
