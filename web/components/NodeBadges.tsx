'use client'

// components/NodeBadges.tsx — verified / unverified / genesis badges with the
// same dark info-modal behaviour used on the network dashboard: hover shows a
// native tooltip (desktop), click/tap opens a centered explanation modal.

import { useState } from 'react'
import { createPortal } from 'react-dom'

const BORDER = '#262626'
const YELLOW = '#ffcf72'
const BLUE   = '#5b8dee'
const MUTED  = '#8a8a8a'
const TEXT   = '#f5f5f5'

const VERIFY_STEPS = [
  'Post a video on X showing this node running, tagging @turbousd.',
  'Write your node name on paper and show that it matches your screen.',
  'Include the wallet holding your ₸USD.',
  'We review it by hand and verify your node.',
]

const VERIFIED_HELP =
  'This node has been manually verified by the TurboUSD team: its owner proved ' +
  'the hardware is real and running. Verified nodes appear with the blue check ' +
  'across the network.'

const GENESIS_HELP =
  'One of the founding nodes that joined the TurboUSD network at launch. ' +
  'The lightning badge is permanent. It marks the earliest supporters of the network.'

const LOCATION_HELP = [
  'This location is approximate, anonymized to roughly country level (about 300 km).',
  'The network never stores a node’s real position. It comes from the node’s IP address and is snapped to a coarse grid before it reaches the database.',
  'It cannot be edited, so no exact address can be entered.',
]

// Small circled "i" info icon shown next to a node's location. Tap/hover explains
// that the location is anonymized and never stored precisely (see LOCATION_HELP).
export const LocationModal = ({ onClose }: { onClose: () => void }) => (
  <InfoModal title="Approximate location" body={<Paragraphs texts={LOCATION_HELP} />} onClose={onClose} />
)

export function LocationNote({ color = MUTED }: { color?: string }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <span
        title="Approximate location (anonymized). Tap to learn more"
        onClick={e => { e.stopPropagation(); e.preventDefault(); setOpen(true) }}
        style={{
          display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
          cursor: 'help', marginLeft: 0, userSelect: 'none',
          verticalAlign: 'super',   // sit as a superscript above the country text
        }}
      >
        {/* Crisp SVG info glyph — the old CSS italic "i" rendered off-centre and
            looked crooked in the tiny circle. Drawn here so it's always centred. */}
        <svg width={11} height={11} viewBox="0 0 16 16" aria-hidden="true" style={{ display: 'block' }}>
          <circle cx="8" cy="8" r="7" fill="none" stroke={color} strokeWidth="1.4" />
          <circle cx="8" cy="4.7" r="1.05" fill={color} />
          <rect x="7.05" y="6.6" width="1.9" height="5" rx="0.95" fill={color} />
        </svg>
      </span>
      {open && <LocationModal onClose={() => setOpen(false)} />}
    </>
  )
}

const Paragraphs = ({ texts }: { texts: string[] }) => (
  <div style={{ display: 'grid', gap: 10 }}>{texts.map(t => <p key={t} style={{ margin: 0 }}>{t}</p>)}</div>
)

export function InfoModal({ title, icon, body, onClose }: { title: string; icon?: React.ReactNode; body: React.ReactNode; onClose: () => void }) {
  // on the page itself: inside a list that scrolls or fades, it would be cut and fade with it
  return createPortal(
    <div
      onClick={e => { e.stopPropagation(); onClose() }}
      style={{
        position: 'fixed', inset: 0, zIndex: 3000, background: 'rgba(0,0,0,.72)',
        display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20, cursor: 'default', fontFamily: 'var(--tc-sans)',
      }}
    >
      <div
        role="dialog" aria-modal="true" aria-label={title}
        onClick={e => e.stopPropagation()}
        style={{
          background: '#111413', border: `1px solid ${BORDER}`, borderRadius: 14,
          padding: '20px 22px 24px', maxWidth: 420, width: '100%', color: TEXT, fontWeight: 400, textAlign: 'start',
          boxShadow: '0 18px 60px rgba(0,0,0,.6)', position: 'relative', whiteSpace: 'normal', letterSpacing: 0,
        }}
      >
        <button onClick={onClose} aria-label="Close" style={{
          position: 'absolute', top: 8, insetInlineEnd: 8, width: 36, height: 36, background: 'none', border: 'none',
          color: MUTED, fontSize: 16, cursor: 'pointer', lineHeight: 1,
        }}>✕</button>
        <div style={{ display: 'flex', alignItems: 'center', gap: 9, marginBottom: 14, paddingInlineEnd: 32 }}>
          <div style={{ fontSize: 16.5, lineHeight: 1.3, fontWeight: 600 }}>{title}</div>
          {icon && <div aria-hidden translate="no" style={{ display: 'flex', flexShrink: 0 }}>{icon}</div>}
        </div>
        <div style={{ fontSize: 14, color: '#c5c5c5', lineHeight: 1.6 }}>{body}</div>
      </div>
    </div>,
    document.body,
  )
}

/** The struck-out check, with nothing to tap: the badge's and the title's. */
function Struck({ size }: { size: number }) {
  return (
    <span aria-hidden style={{ position: 'relative', display: 'inline-block', fontSize: size, color: MUTED, fontWeight: 700, lineHeight: 1, padding: '0 1px' }}>
      ✓
      <span style={{ position: 'absolute', left: '-15%', right: '-15%', top: '48%', borderTop: '2px solid #e5484d', transform: 'rotate(45deg)' }} />
    </span>
  )
}
/** The verified mark, a white tick on a blue disc: the same one in the lists, the cards, the map's popup and the texts. */
export const checkSvg = (size: number) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 16 16" aria-hidden="true" style="display:block;flex-shrink:0"><circle cx="8" cy="8" r="8" fill="${BLUE}"/><path d="M4.6 8.3l2.3 2.3 4.5-4.9" fill="none" stroke="#fff" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>`
export const Check = ({ size }: { size: number }) => (
  <span aria-hidden style={{ display: 'inline-flex', flexShrink: 0 }} dangerouslySetInnerHTML={{ __html: checkSvg(size) }} />
)
const VerifySteps = () => (
  <>
    <p style={{ margin: '0 0 12px' }}>To get verified:</p>
    <ol style={{ margin: 0, padding: 0, listStyle: 'none', display: 'grid', gap: 12 }}>
      {VERIFY_STEPS.map((t, i) => (
        <li key={t} style={{ display: 'grid', gridTemplateColumns: '16px minmax(0, 1fr)', gap: 8 }}>
          <div aria-hidden translate="no" style={{ color: '#43e397', fontWeight: 600 }}>{i + 1}</div>
          <div>{t}</div>
        </li>
      ))}
    </ol>
  </>
)

export function VerifiedBadge({ size = 16 }: { size?: number }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <span
        title="Verified node. Tap to learn more"
        onClick={e => { e.stopPropagation(); e.preventDefault(); setOpen(true) }}
        style={{ display: 'inline-flex', flexShrink: 0, cursor: 'help' }}
      ><Check size={size} /></span>
      {open && <InfoModal title="Verified node" icon={<Check size={18} />} body={VERIFIED_HELP} onClose={() => setOpen(false)} />}
    </>
  )
}

export function UnverifiedBadge({ size = 16 }: { size?: number }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <span
        title="Verification pending. Tap for how to get verified"
        onClick={e => { e.stopPropagation(); e.preventDefault(); setOpen(true) }}
        style={{ display: 'inline-flex', flexShrink: 0, cursor: 'help' }}
      >
        <Struck size={size} />
      </span>
      {open && <InfoModal title="Verification pending" icon={<Struck size={17} />} body={<VerifySteps />} onClose={() => setOpen(false)} />}
    </>
  )
}

export function GenesisBadge({ size = 16 }: { size?: number }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <span
        title="Genesis node. Tap to learn more"
        onClick={e => { e.stopPropagation(); e.preventDefault(); setOpen(true) }}
        style={{ fontSize: size, flexShrink: 0, cursor: 'help', lineHeight: 1 }}
      >⚡</span>
      {open && <InfoModal title="Genesis node" icon={<span style={{ fontSize: 17, lineHeight: 1 }}>⚡</span>} body={GENESIS_HELP} onClose={() => setOpen(false)} />}
    </>
  )
}
