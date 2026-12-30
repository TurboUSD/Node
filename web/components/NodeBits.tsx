'use client'

// components/NodeBits.tsx — the pieces every node card shares: the owner's picture, the status dot,
// a name that gets smaller before it is cut, short figures, and the pager.

import { useCallback, useEffect, useRef, useState } from 'react'

const C = { surface: '#191d1b', border: 'rgba(255,255,255,0.14)', green: '#43e397', muted: '#8a8a8a' }

export const cleanHandle = (h: string | null | undefined) => {
  const t = (h ?? '').trim().replace(/^@/, '')
  return /^[A-Za-z0-9_]{1,50}$/.test(t) ? t : ''
}
export const pfpSources = (h: string) => [`/api/pfp/${h.toLowerCase()}`, `https://unavatar.io/x/${h}?fallback=false`]

/** The owner's X picture; with no X, or none to be had, the initial of the node's name. */
export function NodePfp({ handle, name, size }: { handle?: string | null; name: string; size: number }) {
  const h = cleanHandle(handle)
  return <Picture key={h} h={h} name={name} size={size} />
}
function Picture({ h, name, size }: { h: string; name: string; size: number }) {
  const [at, setAt] = useState(0)
  const box: React.CSSProperties = { width: size, height: size, borderRadius: Math.max(5, Math.round(size / 7)), flexShrink: 0, background: C.surface }
  const src = h ? pfpSources(h)[at] : undefined
  // eslint-disable-next-line @next/next/no-img-element
  if (src) return <img src={src} alt="" width={size} height={size} loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => setAt(a => a + 1)} style={{ ...box, objectFit: 'cover', display: 'block' }} />
  return (
    <span aria-hidden translate="no" style={{ ...box, boxSizing: 'border-box', border: `1px solid ${C.border}`, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: Math.round(size * 0.42), fontWeight: 600, color: C.muted }}>
      {(name.match(/[\p{L}\p{N}]/u)?.[0] ?? '#').toUpperCase()}
    </span>
  )
}

export function StatusDot({ online, size = 8 }: { online: boolean; size?: number }) {
  return (
    <span role="img" aria-label={online ? 'Online' : 'Offline'} style={{
      width: size, height: size, borderRadius: '50%', flexShrink: 0, display: 'inline-block',
      background: online ? C.green : '#444',
      boxShadow: online ? `0 0 7px ${C.green}88` : 'none',
      animation: online ? 'tgNodePulse 2.4s ease-in-out infinite' : undefined,
    }} />
  )
}

/** The size for a name: `base` while it has up to `fits` letters, then smaller, down to `least` of it. */
export const nameSize = (name: string, base: number, fits: number, least = 0.72) =>
  Math.round(base * Math.max(least, Math.min(1, fits / Math.max(1, [...name].length))) * 10) / 10

/** The name on a full card: `base`, or what fits a phone once the picture and `rest` (paddings, dot, badges) are out. */
export const headSize = (name: string, base: number, rest: number) => {
  const n = Math.max(1, [...name].length)
  return `max(14px, min(${nameSize(name, base, 17)}px, calc((100vw - ${rest}px) / ${(n * 0.64).toFixed(2)})))`
}

/** ₸0 · ₸530 · ₸5,300 · ₸49.2K · ₸1.25M */
export function fmtTusd(n: number): string {
  if (n >= 999_950) return `₸\u200a${+(n / 1e6).toFixed(2)}M`
  if (n >= 1e4) return `₸\u200a${+(n / 1e3).toFixed(1)}K`
  return `₸\u200a${n.toLocaleString('en-US', { maximumFractionDigits: n > 0 && n < 100 ? 2 : 0 })}`
}

type Go = string | (() => void) | null
function Step({ go, label, d }: { go: Go; label: string; d: string }) {
  const icon = (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={d} /></svg>
  )
  if (!go) return <span className="tc-btn tc-btn--ghost" aria-disabled="true" aria-label={label}>{icon}</span>
  return typeof go === 'string'
    ? <a href={go} className="tc-btn tc-btn--ghost" aria-label={label}>{icon}</a>
    : <button type="button" onClick={go} className="tc-btn tc-btn--ghost" aria-label={label}>{icon}</button>
}
/** 1/5 and the two steps, at the end of the line. */
export function Pager({ at, total, prev, next }: { at: number; total: number | null; prev: Go; next: Go }) {
  return (
    <div className="nd-pager">
      <span translate="no">{total != null ? `${at}/${total}` : at}</span>
      <Step go={prev} label="Previous" d="m15 5-7 7 7 7" />
      <Step go={next} label="Next" d="m9 5 7 7-7 7" />
    </div>
  )
}

/** A list that shows `rows` of its rows, all `rowH` tall, and scrolls the rest inside; it fades where there is more. */
export function ScrollList({ rows, rowH, children }: { rows: number; rowH: number; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const [more, setMore] = useState(false)
  const look = useCallback(() => {
    const el = ref.current
    if (el) setMore(el.scrollHeight - el.scrollTop - el.clientHeight > 4)
  }, [])
  useEffect(look, [look, children])
  return (
    <div ref={ref} onScroll={look} className={`nd-list${more ? ' nd-list--more' : ''}`}
      style={{ gridAutoRows: rowH, maxHeight: rows * rowH + (rows - 1) * 8 }}>
      {children}
    </div>
  )
}
