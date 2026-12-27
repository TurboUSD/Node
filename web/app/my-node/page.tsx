'use client'

// app/my-node/page.tsx — "My Node" entry point. The header link lands here.
// The visitor types their node code; we remember it on this device (localStorage)
// and open /node/<code>. Below the input, an explanation of how to get the
// owner-edit link (scan the QR from the device's Settings footer button).

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'

const C = {
  bg: '#000000', card: '#111413', border: 'rgba(255,255,255,0.14)',
  text: '#f5f5f5', muted: '#8a8a8a', green: '#43e397',
}

export default function MyNodePage() {
  const router = useRouter()
  const [saved, setSaved] = useState<string | null>(null)
  const [code, setCode] = useState('')

  useEffect(() => { setSaved(localStorage.getItem('turbousd_node_code')) }, [])

  function open(raw: string) {
    const norm = raw.trim().toUpperCase()
    if (!norm) return
    localStorage.setItem('turbousd_node_code', norm)
    router.push(`/node/${norm}`)
  }

  return (
    <main style={{ minHeight: '70vh', background: C.bg, color: C.text, fontFamily: 'var(--tc-sans)' }}>
      <div style={{ maxWidth: 560, margin: '0 auto', padding: '40px 16px 80px' }}>
        <h1 className="tc-display" style={{ fontSize: 32, lineHeight: 1.06, margin: '0 0 12px' }}>My node</h1>
        <p style={{ color: '#c5c5c5', fontSize: 15, margin: '0 0 24px', lineHeight: 1.6 }}>
          Enter your node code to open its profile. We&apos;ll remember it on this device, so &quot;My Node&quot; always brings you straight back here.
        </p>

        {saved && (
          <div style={{
            background: C.card, border: `1px solid ${C.border}`, borderRadius: 14, padding: 16,
            marginBottom: 20, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12,
          }}>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 12.5, color: C.muted }}>Saved on this device</div>
              <div style={{ fontSize: 18, fontWeight: 'bold' }}>{saved}</div>
            </div>
            <a href={`/node/${saved}`} className="tc-btn tc-btn--primary tc-btn--sm">View</a>
          </div>
        )}

        <form onSubmit={e => { e.preventDefault(); open(code) }} style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
          <input
            value={code}
            onChange={e => setCode(e.target.value)}
            placeholder="Node code (e.g. 9B17)"
            autoCapitalize="characters"
            autoCorrect="off"
            spellCheck={false}
            style={{
              flex: 1, minWidth: 0, background: C.card, border: `1px solid ${C.border}`, borderRadius: 8,
              padding: '11px 14px', color: C.text, fontSize: 15, outline: 'none', textTransform: code ? 'uppercase' : 'none', fontFamily: 'inherit',
            }}
          />
          <button type="submit" className={`tc-btn ${saved ? 'tc-btn--ghost' : 'tc-btn--primary'}`} style={{ flexShrink: 0 }}>
            {saved ? 'Change' : 'Open'}
          </button>
        </form>
        <p style={{ color: C.muted, fontSize: 13, margin: '0 0 28px', lineHeight: 1.5 }}>
          Your node code is the 4-character ID shown on the device and next to your node name across the network.
        </p>

        {/* Owner-edit (QR) explanation */}
        <div style={{ background: C.card, border: `1px solid ${C.border}`, borderRadius: 14, padding: '16px 18px' }}>
          <div style={{ fontSize: 16, fontWeight: 600, marginBottom: 8 }}>Want to edit your node&apos;s settings?</div>
          <p style={{ color: '#c5c5c5', fontSize: 14, lineHeight: 1.65, margin: 0 }}>
            Editing your node (name, bio, tickers, NFTs, alarm…) needs an <strong style={{ color: C.text }}>owner access token</strong> that only the device can hand out. On your device, open <strong style={{ color: C.text }}>Settings</strong> (tap the QR icon in the footer) and <strong style={{ color: C.text }}>scan the QR code</strong>. It opens the setup page with the right token. You can also type the exact URL shown right below the QR.
          </p>
        </div>
      </div>
    </main>
  )
}
