'use client'

// app/node/page.tsx — network.turbousd.com/node
//
// Product page for the TurboUSD Node device: what it is, what it does, why
// you want one on your desk. The hero shows the real device photo with a
// simulated NodeOS screen cycling through the actual firmware screens, and
// the page ends with a live slice of the network (stats, block ticker,
// compact map) that links back to the main network page.

import { useEffect, useState, useMemo, useRef, useCallback, type ReactNode } from 'react'
import Link from 'next/link'
import { supabase } from '@/lib/supabase'
import NetworkState from '@/components/NetworkState'
import { Swipe } from '@/components/tusd-chrome'

// ── Brand tokens (same palette as the network page) ───────────────────────────
const C = {
  green:   '#43e397',
  yellow:  '#ffcf72',
  card:    '#111413',
  border:  'rgba(255, 255, 255, 0.14)',
  muted:   '#8a8a8a',
}

const BLOCK_INTERVAL_MS = 60 * 60 * 1000
const SEEED_STORE_URL   = 'https://www.seeedstudio.com/SenseCAP-Indicator-D1-p-5643.html'
const GITHUB_URL        = 'https://github.com/turbousd/node'
// Hardware section: same two annotated views the README shows, back (ports)
// on top, edge (button/USB/microSD/antenna) below. Click → fullsize popup.
const DEVICE_IMG_BACK = 'https://files.seeedstudio.com/wiki/SenseCAP/SenseCAP_Indicator/SenseCAP_Indicator_2.png'
const DEVICE_IMG_ALT  = 'https://files.seeedstudio.com/wiki/SenseCAP/SenseCAP_Indicator/SenseCAP_Indicator_3.png'

// ── Types (subset of the network page's) ──────────────────────────────────────
interface NodeRow {
  node_code:         string
  display_name:      string
  is_verified:       boolean
  is_online:         boolean
  total_tusd_earned: number
  blocks_won:        number
  created_at:        string
  lat:               number | null
  lng:               number | null
}

interface MiningBlock {
  block_number:        number
  reward_tusd:         number
  winner_display_name: string | null
  winner_country?:     string | null
  // Winner's favourite community (from node_projects), shown where the winner
  // name used to sit on mined tiles.
  winner_project_name?:   string | null
  winner_project_symbol?: string | null
  winner_project_count?:  number | null   // total communities the winner has; extras = count - 1
  mined_at:            string | null
  created_at?:         string | null
}

function timeSince(iso: string): string {
  const sec = Math.floor((Date.now() - new Date(iso).getTime()) / 1000)
  if (sec < 60)    return `${sec}s ago`
  if (sec < 3600)  return `${Math.floor(sec / 60)}m ago`
  if (sec < 86400) return `${Math.floor(sec / 3600)}h ago`
  const d = Math.floor(sec / 86400)
  return d === 1 ? '1 day ago' : `${d} days ago`
}

// Winner's favourite community label for block tiles: the favourite's
// symbol/name, plus "(+N)" when the winner belongs to N more communities.
function projectLabel(symbol?: string | null, name?: string | null, count?: number | null): string {
  const base = symbol || name
  if (!base) return '—'
  const extra = (count ?? 0) - 1
  return extra > 0 ? `${base} (+${extra})` : base
}

// ── Page ──────────────────────────────────────────────────────────────────────
export default function NodeProductPage() {
  const [more, setMore] = useState(false)   // the hero's text past its first sentence
  const [nodes,  setNodes]  = useState<NodeRow[]>([])
  const [blocks, setBlocks] = useState<MiningBlock[]>([])
  const [state,  setState]  = useState<'loading' | 'ok' | 'error'>('loading')
  const [nowMs,  setNowMs]  = useState(Date.now())
  const [lightbox, setLightbox] = useState<string | null>(null)   // fullsize image popup

  const refresh = useCallback(async () => {
    const [n, b] = await Promise.all([
      supabase.from('public_node_directory').select('node_code,display_name,is_verified,is_online,total_tusd_earned,blocks_won,created_at,lat,lng'),
      supabase.from('public_mining_feed').select('*').order('block_number', { ascending: false }).limit(24),
    ])
    // a refresh that fails keeps the figures already on screen
    if (n.error || b.error) { setState(s => (s === 'ok' ? s : 'error')); return }
    setNodes((n.data ?? []) as NodeRow[])
    setBlocks((b.data ?? []) as MiningBlock[])
    setState('ok')
  }, [])

  useEffect(() => {
    refresh()
    const t = setInterval(refresh, 30_000)
    return () => clearInterval(t)
  }, [refresh])

  useEffect(() => {
    const t = setInterval(() => setNowMs(Date.now()), 1000)
    return () => clearInterval(t)
  }, [])

  const onlineCount = nodes.filter(n => n.is_online).length
  const totalBlocks = nodes.reduce((a, n) => a + n.blocks_won, 0)
  const totalTusd   = nodes.reduce((a, n) => a + n.total_tusd_earned, 0)

  const pendingBlock     = blocks.find(b => b.mined_at == null) ?? null
  // Mined lane mirrors the network page: oldest → newest flowing left to
  // right, auto-scrolled so the newest sits next to the divider.
  const minedOldestFirst = blocks.filter(b => b.mined_at != null)
                                 .sort((a, b) => a.block_number - b.block_number)

  const nextBlockAt = useMemo<Date | null>(() => {
    // Prefer the pending block's own open time so a backend countdown-restart
    // (unmined block, no node online) shows up here instead of freezing at 0.
    if (pendingBlock?.created_at) return new Date(new Date(pendingBlock.created_at).getTime() + BLOCK_INTERVAL_MS)
    const last = blocks.find(b => b.mined_at != null)
    if (last?.mined_at) return new Date(new Date(last.mined_at).getTime() + BLOCK_INTERVAL_MS)
    return null
  }, [blocks, pendingBlock])
  const msLeft    = nextBlockAt ? Math.max(0, nextBlockAt.getTime() - nowMs) : 0
  const circlePct = nextBlockAt ? msLeft / BLOCK_INTERVAL_MS : 0   // 1→0
  const minsLeft  = Math.ceil(msLeft / 60_000)

  return (
    <>
      {/* Hidden-scrollbar rule for the draggable block lane (WebKit needs a
          real stylesheet — there's no inline ::-webkit-scrollbar). */}
      <style>{`.np-lane::-webkit-scrollbar{display:none}`}</style>

      <main className="tc-chrome">
        {/* ── Hero ── */}
        <section className="relative overflow-hidden border-b border-line pb-14 pt-10 sm:pb-20 sm:pt-16">
          <div className="grid-bg absolute inset-0" aria-hidden />
          <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,30rem)] lg:items-center lg:gap-12">
            <div className="min-w-0">
              <p className="eyebrow eyebrow--turbo">Real hardware · Unstable signal</p>
              <h1 className="display mt-4 max-w-4xl text-[2rem] leading-[1.06] sm:text-5xl lg:text-6xl">
                The desk terminal <span className="turbo-text -mb-[0.15em] block pb-[0.15em]">of the ₸USD economy.</span>
              </h1>
              <p className="mt-5 max-w-2xl text-[15px] leading-relaxed text-ink-2 sm:text-base">
                A 4-inch touch display that sits on your desk, joins the TurboUSD network and can mine ₸USD just by being
                online.{' '}
                {more ? null : (
                  <button type="button" onClick={() => setMore(true)} aria-expanded={false} className="whitespace-nowrap font-medium text-turbo-2 underline-offset-4 hover:underline">Read more</button>
                )}
                <span hidden={!more}>
                  Every hour, one node wins the block. The rest of the time it is your market ticker, your alarm clock, your
                  NFT gallery and a brutally honest inflation monitor.
                </span>
              </p>
            </div>
            <div className="mt-8 flex min-w-0 flex-col items-center lg:mt-0">
              <DeviceRenderCarousel />
              <Buttons className="mt-6 justify-center" />
              <p className="mt-4 whitespace-nowrap text-center text-[12px] text-muted sm:text-[13px]">Runs on the Seeed SenseCAP Indicator. No soldering.</p>
            </div>
          </div>
        </section>

        {/* ── What it does ── */}
        <Block eyebrow="One device, many screens" title="Everything it does," accent="out of the box."
          intro="Swipe between screens on the touch panel. Every one is live, set up from the web and synced to your node.">
          <Swipe className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map(f => (
              <article key={f.title} className="panel h-full p-5 sm:p-6">
                <span className="flex h-11 w-11 items-center justify-center rounded-xl border border-turbo/40 bg-turbo-dim text-turbo-2">
                  <svg viewBox="0 0 24 24" className="h-[22px] w-[22px]" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>{f.icon}</svg>
                </span>
                <h3 className="mt-4 text-lg font-semibold tracking-tight text-ink">{f.title}</h3>
                <p className="mt-2 text-[14px] leading-relaxed text-ink-2">{f.text}</p>
              </article>
            ))}
          </Swipe>
        </Block>

        {/* ── Hardware ── */}
        <Block eyebrow="Under the hood" title="A serious" accent="little machine.">
          <div className="grid gap-8 lg:grid-cols-2 lg:items-center lg:gap-12">
            <div className="grid grid-cols-2 gap-3 sm:gap-4">
              {HARDWARE.map(h => (
                <button key={h.src} type="button" onClick={() => setLightbox(h.src)} aria-label="Enlarge the picture"
                  className="flex aspect-[5/4] cursor-zoom-in items-center overflow-hidden rounded-[14px] border border-white/15 bg-white">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={h.src} alt={h.alt} loading="lazy" className="h-full w-full scale-[1.4] object-contain" />
                </button>
              ))}
            </div>
            <div className="min-w-0">
              <dl className="grid grid-cols-2 gap-3 sm:gap-4">
                {SPECS.map(x => (
                  <div key={x.label} className="panel min-w-0 px-3 py-3.5 sm:px-4">
                    <dt className="text-lg font-semibold text-ink sm:text-xl">{x.value}</dt>
                    <dd className="fit-line mt-1 text-[12.5px] leading-snug text-muted" data-fit-min="8">{x.label}</dd>
                  </div>
                ))}
              </dl>
              <div className="mt-6 space-y-4 text-[15px] leading-relaxed text-ink-2">
                <p>
                  An ESP32-S3 drives the panel and an RP2040 looks after the buzzer and the expansion ports, where optional
                  temperature and humidity sensors plug straight in.
                </p>
                <p>
                  No accounts, no subscriptions, no cloud lock-in. Buy the hardware, open the web flasher and your node is
                  registered in minutes. Everything is managed from a simple web page that syncs to the device.
                </p>
              </div>
            </div>
          </div>
        </Block>

        {/* ── Open source and other projects ── */}
        <Block eyebrow="NodeOS" title="Built by TurboUSD." accent="Open to everyone.">
          <Swipe className="grid gap-4 sm:grid-cols-2">
            <article className="panel flex h-full flex-col p-5 sm:p-7">
              <h3 className="text-xl font-semibold tracking-tight text-ink">Open source, top to bottom</h3>
              <p className="mt-3 text-[15px] leading-relaxed text-ink-2">
                The operating system was written from scratch by the TurboUSD team and released in full: the firmware for both
                chips, the mining backend and this very website, all in one repository. Read it, audit it, improve it.
              </p>
              <div className="mt-auto pt-6">
                <a href={GITHUB_URL} target="_blank" rel="noreferrer" className="tcx-btn tcx-btn--ghost">Read the code</a>
              </div>
            </article>
            <article className="panel flex h-full flex-col p-5 sm:p-7">
              <h3 className="text-xl font-semibold tracking-tight text-ink">Make it your project&apos;s</h3>
              <p className="mt-3 text-[15px] leading-relaxed text-ink-2">
                Any community can swap the branding, the default tickers and the stats screens, and keep this mining network or
                run its own. If your token, DAO or collection wants a place on people&apos;s desks, the software is already written.
              </p>
              <div className="mt-auto pt-6">
                <a href={GITHUB_URL} target="_blank" rel="noreferrer" className="tcx-btn tcx-btn--ghost">Start from the source</a>
              </div>
            </article>
          </Swipe>
        </Block>

        {/* ── Live network slice ── */}
        <Block eyebrow="It is already running" title="The network," accent="right now.">
          {state !== 'ok' ? <NetworkState state={state} onRetry={refresh} /> : (
            <>
              <dl className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
                <Stat label="Total nodes" value={nodes.length.toLocaleString('en-US')} />
                <Stat label="Online now" value={onlineCount.toLocaleString('en-US')} live />
                <Stat label="Blocks mined" value={totalBlocks.toLocaleString('en-US')} />
                <Stat label="Mined so far" value={`₸${Math.round(totalTusd).toLocaleString('en-US')}`} />
              </dl>
              <div className="mt-6">
                <BlocksStrip mined={minedOldestFirst} pending={pendingBlock} circlePct={circlePct} minsLeft={minsLeft} />
                <MiniMap nodes={nodes} />
              </div>
            </>
          )}
          <div className="mt-8 flex justify-center">
            <Link href="/" className="tcx-btn tcx-btn--primary">Explore the full network</Link>
          </div>
        </Block>

        {/* ── Final CTA ── */}
        <section className="border-t border-line">
          <div className="mx-auto max-w-7xl px-4 py-16 text-center sm:px-6 sm:py-24">
            <h2 className="display fit-line text-[1.45rem] leading-[1.15] sm:text-[2.3rem] lg:text-[2.75rem]" data-fit-min="13">
              Ready to put one on your desk?
            </h2>
            <Buttons className="mt-7 justify-center" />
            <p className="mx-auto mt-7 max-w-md text-[13px] leading-relaxed text-muted">
              ₸USD rewards are for fun, not financial advice. The only guaranteed yield is a very cool desk.
            </p>
          </div>
        </section>
      </main>

      {/* ── Fullsize image popup ── */}
      {lightbox && (
        <div style={s.lightbox} onClick={() => setLightbox(null)} role="dialog" aria-label="Image preview">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={lightbox} alt="" style={{ maxWidth: '92vw', maxHeight: '86vh', borderRadius: 12, background: '#fff' }} />
          <button aria-label="Close" onClick={() => setLightbox(null)} style={s.lightboxClose}>✕</button>
        </div>
      )}
    </>
  )
}

// ── Page pieces, in turbousd.com's own classes (components/tusd-chrome) ───────
/** what a visitor can do here: the main thing on the right */
function Buttons({ className = '' }: { className?: string }) {
  return (
    <div className={`btn-row ${className}`}>
      <Link href="/setup" className="tcx-btn tcx-btn--ghost">Flash NodeOS</Link>
      <a href={SEEED_STORE_URL} target="_blank" rel="noreferrer" className="tcx-btn tcx-btn--primary">Get the hardware</a>
    </div>
  )
}

function Block({ eyebrow, title, accent, intro, children }: { eyebrow: string; title: string; accent: string; intro?: string; children: ReactNode }) {
  return (
    <section className="border-t border-line first-of-type:border-t-0">
      <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-24">
        <div className="max-w-3xl">
          <p className="eyebrow eyebrow--turbo">{eyebrow}</p>
          <h2 className="display mt-3 text-[1.6rem] leading-[1.1] sm:text-[2.3rem] lg:text-[2.75rem]">
            {title} <span className="turbo-text -mb-[0.15em] block pb-[0.15em]">{accent}</span>
          </h2>
          {intro ? <p className="mt-4 text-[15px] leading-relaxed text-ink-2 sm:text-base">{intro}</p> : null}
        </div>
        <div className="mt-8 sm:mt-10">{children}</div>
      </div>
    </section>
  )
}

function Stat({ label, value, live = false }: { label: string; value: string; live?: boolean }) {
  return (
    <div className="panel px-4 py-4 sm:px-5">
      <dt className="flex items-center gap-2 text-[12.5px] text-muted">
        {live ? <span className="h-1.5 w-1.5 rounded-full bg-turbo-2" /> : null}{label}
      </dt>
      <dd className="data mt-1.5 text-2xl font-semibold text-ink sm:text-3xl">{value}</dd>
    </div>
  )
}

const FEATURES: { title: string; text: string; icon: ReactNode }[] = [
  {
    title: 'Mines ₸USD',
    text: 'Every hour the network opens a block and one online node wins it. Verified nodes appear on the public leaderboard and the world map.',
    icon: <><path d="M12 3 20 7.5v9L12 21l-8-4.5v-9z" /><path d="M4 7.5 12 12l8-4.5M12 12v9" /></>,
  },
  {
    title: 'Live tickers',
    text: '₸USD and any token you pick, with sparklines and candlestick charts. Market cap alerts ring the device like an alarm.',
    icon: <><path d="M3 17.5 9 11l4 4 8-8.5" /><path d="M15.5 6.5H21V12" /></>,
  },
  {
    title: 'Clock and alarm',
    text: 'A proper bedside clock: big time, date and weekday alarms with a real buzzer. The screen wakes up on its own, even from sleep.',
    icon: <><circle cx="12" cy="13" r="7.5" /><path d="M12 9v4.2l2.8 1.6M4.5 4.5 2.5 6.5M19.5 4.5l2 2" /></>,
  },
  {
    title: 'NFT gallery',
    text: 'Your Ethereum NFTs and Bitcoin Ordinals in a grid or as a fullscreen photo frame, with live floors and floor-price alerts.',
    icon: <><rect x="3.5" y="4.5" width="17" height="15" rx="2.5" /><path d="m4 16.5 4.8-4.6 3.7 3.4 2.6-2.3 5 4.4" /><circle cx="15.5" cy="9" r="1.3" /></>,
  },
  {
    title: 'Inflation game',
    text: 'Watch $10,000 lose purchasing power in real time, down to the fourth decimal, tick by tick. Switch to 100 years for the long view.',
    icon: <><path d="M3 6.5 9 13l4-4 8 8.5" /><path d="M15.5 17.5H21V12" /></>,
  },
  {
    title: 'US debt clock',
    text: 'The US national debt, live and climbing, with a chart of how it got there and its rate per second, per minute and per hour.',
    icon: <><path d="M3.5 9 12 4l8.5 5zM5 20h14M6.5 9v8M10.2 9v8M13.8 9v8M17.5 9v8" /></>,
  },
]

const SPECS = [
  { value: '4″', label: 'IPS touch panel, 480×480' },
  { value: 'ESP32-S3', label: 'Dual core, 8 MB PSRAM' },
  { value: 'RP2040', label: 'Co-processor and buzzer' },
  { value: 'Wi-Fi', label: 'That is all it needs' },
]

const HARDWARE = [
  { src: DEVICE_IMG_BACK, alt: 'SenseCAP Indicator D1, back: button, Grove ports and USB-C' },
  { src: DEVICE_IMG_ALT, alt: 'SenseCAP Indicator D1, edge: internal button, USB-C, microSD and antenna' },
]

// ── Animated device hero ──────────────────────────────────────────────────────
// ── Device hero: auto-swiping carousel of the real device renders ─────────────
// Seven render PNGs (web/public/device-renders/1..7.webp), slid sideways on a
// timer so the hero looks like the device swiping through its own screens.
const DEVICE_RENDER_COUNT = 7
const DEVICE_RENDER_MS    = 2600

// Approx. rectangle of the device SCREEN within each render (all 7 renders share
// the same device pose, so a fixed box works). Grab & drag L/R inside it to
// change the screen — feels like swiping the real touch panel.
const SCREEN_ZONE = { left: '27%', top: '15%', width: '53%', height: '58%' }

function DeviceRenderCarousel() {
  const [idx, setIdx] = useState(0)
  const N = DEVICE_RENDER_COUNT
  const autoRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const dragRef = useRef<{ x: number; active: boolean }>({ x: 0, active: false })

  const stopAuto  = () => { if (autoRef.current) { clearInterval(autoRef.current); autoRef.current = null } }
  const startAuto = () => { stopAuto(); autoRef.current = setInterval(() => setIdx(i => (i + 1) % N), DEVICE_RENDER_MS) }

  useEffect(() => { startAuto(); return stopAuto }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const go = (dir: number) => setIdx(i => (i + dir + N) % N)

  const onDown = (e: React.PointerEvent) => {
    dragRef.current = { x: e.clientX, active: true }
    stopAuto()
    const el = e.currentTarget as HTMLElement
    el.setPointerCapture?.(e.pointerId)
    el.style.cursor = 'grabbing'
    // DESKTOP: without this the mouse-drag starts a native text selection, which
    // fires pointercancel and killed the swipe before pointerup ever ran — that's
    // why dragging worked on touch but not with a mouse.
    e.preventDefault()
  }
  const endDrag = (e: React.PointerEvent) => {
    (e.currentTarget as HTMLElement).style.cursor = 'grab'
  }
  const onUp = (e: React.PointerEvent) => {
    endDrag(e)
    if (!dragRef.current.active) return
    const dx = e.clientX - dragRef.current.x
    dragRef.current.active = false
    if (dx <= -28) go(1)          // swipe left  → next screen
    else if (dx >= 28) go(-1)     // swipe right → previous screen
    startAuto()
  }

  return (
    <div style={{ width: '100%', maxWidth: 420 }}>
      {/* The DEVICE stays put; only the SCREEN changes — the 7 renders are
          identical except for the panel, so we crossfade the whole image and
          only the screen visibly changes. */}
      <div style={{ position: 'relative', width: '100%', aspectRatio: '1000 / 981' }}>
        {Array.from({ length: N }).map((_, i) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img key={i} src={`/device-renders/${i + 1}.webp`} alt="TurboUSD Node screen"
            loading={i === 0 ? 'eager' : 'lazy'} draggable={false}
            style={{
              position: 'absolute', inset: 0, width: '100%', height: '100%',
              objectFit: 'contain', borderRadius: 18,
              opacity: i === idx ? 1 : 0, transition: 'opacity 420ms ease',
              userSelect: 'none', pointerEvents: 'none',
            }} />
        ))}
        {/* Swipe zone over the screen (works with mouse AND touch via Pointer
            Events; touch-action:none stops the page from scrolling mid-swipe). */}
        <div
          onPointerDown={onDown}
          onPointerUp={onUp}
          onPointerCancel={e => { endDrag(e); dragRef.current.active = false; startAuto() }}
          onDragStart={e => e.preventDefault()}   // no native image/text drag on desktop
          style={{
            position: 'absolute', ...SCREEN_ZONE,
            cursor: 'grab', touchAction: 'none', borderRadius: '5%',
            // Mouse drags must not select surrounding text (see onDown).
            userSelect: 'none', WebkitUserSelect: 'none',
          }}
        />
      </div>
      {/* Position dots */}
      <div style={{ display: 'flex', gap: 6, justifyContent: 'center', marginTop: 14 }}>
        {Array.from({ length: N }).map((_, i) => (
          <button key={i} aria-label={`Screen ${i + 1}`}
            onClick={() => { stopAuto(); setIdx(i); startAuto() }}
            style={{
              // the open one is a dash, like every other row of slides on the sites
              width: i === idx ? 16 : 6, height: 6, borderRadius: 3, border: 'none', padding: 0, cursor: 'pointer',
              background: i === idx ? C.green : '#3a3a3a', transition: 'all 250ms ease',
            }} />
        ))}
      </div>
    </div>
  )
}

// ── Blocks strip (network-page layout + drag-to-scroll, hidden scrollbar) ─────
const CIRC = 2 * Math.PI * 20  // r=20 → circumference ≈ 125.66

function BlocksStrip({ mined, pending, circlePct, minsLeft }: {
  mined: MiningBlock[]; pending: MiningBlock | null; circlePct: number; minsLeft: number
}) {
  const laneRef = useRef<HTMLDivElement>(null)
  const drag    = useRef({ on: false, startX: 0, startScroll: 0 })

  // Newest mined block parks next to the divider (auto-scroll right once per
  // new block, exactly like the network page).
  useEffect(() => {
    const el = laneRef.current
    if (el && el.dataset.autoscrolled !== String(mined.length)) {
      el.scrollLeft = el.scrollWidth
      el.dataset.autoscrolled = String(mined.length)
    }
  }, [mined.length])

  // Click-drag to scroll on desktop (touch scrolls natively).
  function onDown(e: React.MouseEvent) {
    const el = laneRef.current
    if (!el) return
    drag.current = { on: true, startX: e.clientX, startScroll: el.scrollLeft }
    const move = (ev: MouseEvent) => {
      if (!drag.current.on || !laneRef.current) return
      laneRef.current.scrollLeft = drag.current.startScroll - (ev.clientX - drag.current.startX)
      ev.preventDefault()
    }
    const upH = () => {
      drag.current.on = false
      window.removeEventListener('mousemove', move)
      window.removeEventListener('mouseup', upH)
    }
    window.addEventListener('mousemove', move)
    window.addEventListener('mouseup', upH)
    e.preventDefault()
  }

  return (
    <div style={s.blockStrip}>
      <div ref={laneRef} className="np-lane" style={s.blockLane} onMouseDown={onDown}>
        {mined.length === 0 && (
          <span style={{ alignSelf: 'center', color: C.muted, fontSize: 11, whiteSpace: 'nowrap' }}>
            No blocks mined yet
          </span>
        )}
        {mined.map(b => (
          <div key={b.block_number} style={{ ...s.blockTile, ...s.blockMined }}>
            <div style={s.blockNum}>#{b.block_number}</div>
            <div style={s.blockAgo}>{b.mined_at ? timeSince(b.mined_at) : ''}</div>
            {/* Winner name — prominent, where the reward used to be */}
            <div translate="no" style={s.blockWinnerBig}>{b.winner_display_name ?? '—'}</div>
            {/* Winner's favourite community + "(+N)" extra communities they added */}
            <div translate="no" style={s.blockWinner}>{projectLabel(b.winner_project_symbol, b.winner_project_name, b.winner_project_count)}</div>
            <div style={s.blockCountry}>{b.winner_country || ' '}</div>
          </div>
        ))}
      </div>
      <div style={s.blockDivider} />
      {pending && (
        <div style={{ ...s.blockTile, ...s.blockPending }}>
          <div style={s.blockNum}>#{pending.block_number}</div>
          <div style={s.blockAgo}>mining…</div>
          <svg width="44" height="44" viewBox="0 0 52 52">
            <circle cx="26" cy="26" r="20" fill="none" stroke={`${C.yellow}22`} strokeWidth="3" />
            <circle cx="26" cy="26" r="20" fill="none" stroke={C.yellow} strokeWidth="3" strokeLinecap="round"
              strokeDasharray={CIRC} strokeDashoffset={CIRC * (1 - Math.max(0, Math.min(1, circlePct)))}
              transform="rotate(-90 26 26)" />
            <text x="26" y="26" textAnchor="middle" dominantBaseline="central"
              fill={C.yellow} fontSize="15" fontWeight="bold" fontFamily="Poppins, system-ui, sans-serif">{minsLeft}</text>
          </svg>
          <div style={s.blockCountry}>Pending miner</div>
        </div>
      )}
    </div>
  )
}

// Compact, read-only version of the network map: markers only, no popups —
// clicking anywhere sends you to the full network page.
function MiniMap({ nodes }: { nodes: NodeRow[] }) {
  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef       = useRef<any>(null)

  const geoNodes = useMemo(() => nodes.filter(n => n.lat != null && n.lng != null), [nodes])

  useEffect(() => {
    if (!containerRef.current || geoNodes.length === 0) return

    function buildMarkers(L: any) {
      if (!mapRef.current) return
      mapRef.current.eachLayer((layer: any) => {
        if (layer._isNodeMarker) mapRef.current.removeLayer(layer)
      })
      geoNodes.forEach(node => {
        const online = node.is_online
        const marker = L.circleMarker([node.lat, node.lng], {
          radius:      online ? 6 : 4,
          color:       online ? C.green : '#444',
          fillColor:   online ? C.green : '#333',
          fillOpacity: online ? 0.9 : 0.55,
          weight:      online ? 2 : 1,
          interactive: false,
        })
        marker._isNodeMarker = true
        marker.addTo(mapRef.current)
      })
    }

    function initMap() {
      const L = (window as any).L
      if (!L || !containerRef.current) return
      if (mapRef.current) { buildMarkers(L); return }
      const map = L.map(containerRef.current, {
        center: [25, 10], zoom: 1, minZoom: 1,
        scrollWheelZoom: false, dragging: false, zoomControl: false,
        doubleClickZoom: false, boxZoom: false, keyboard: false,
        attributionControl: false, worldCopyJump: true,
      })
      L.tileLayer(
        'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}',
        { maxZoom: 16 }
      ).addTo(map)
      mapRef.current = map
      buildMarkers(L)
    }

    if ((window as any).L) {
      initMap()
    } else {
      if (!document.getElementById('leaflet-css')) {
        const link = document.createElement('link')
        link.id = 'leaflet-css'; link.rel = 'stylesheet'
        link.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css'
        document.head.appendChild(link)
      }
      if (!document.getElementById('leaflet-js')) {
        const script = document.createElement('script')
        script.id = 'leaflet-js'
        script.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js'
        script.onload = initMap
        document.head.appendChild(script)
      } else {
        // Script tag exists (injected by another page) but may still be loading
        const t = setInterval(() => { if ((window as any).L) { clearInterval(t); initMap() } }, 200)
        return () => clearInterval(t)
      }
    }

    return () => {
      if (mapRef.current) { mapRef.current.remove(); mapRef.current = null }
    }
  }, [geoNodes])

  if (geoNodes.length === 0) return null

  return (
    <Link href="/" style={{ display: 'block', textDecoration: 'none' }} aria-label="Open the network map">
      <div style={s.miniMapWrap}>
        <div ref={containerRef} style={{ width: '100%', height: '100%', background: '#0a0a0a' }} />
        <div style={s.miniMapOverlay} />
      </div>
    </Link>
  )
}

// ── Styles ────────────────────────────────────────────────────────────────────
const s: Record<string, React.CSSProperties> = {
  lightbox: {
    position: 'fixed', inset: 0, zIndex: 3000, background: 'rgba(0,0,0,.85)',
    display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24, cursor: 'zoom-out',
  },
  lightboxClose: {
    position: 'absolute', top: 18, right: 22, width: 36, height: 36, borderRadius: '50%',
    background: C.card, border: `1px solid ${C.border}`, color: '#f5f5f5',
    fontSize: 15, cursor: 'pointer',
  },

  // Blocks strip: mined lane | dashed divider | pending. Matches the network
  // page layout (same tile height + info) so both read identically.
  blockStrip: { display: 'flex', alignItems: 'stretch', padding: '4px 0 14px' },   // bottom pad = gap to the map
  blockLane: {
    display: 'flex', gap: 14, overflowX: 'auto', minWidth: 0, flex: 1,
    cursor: 'grab', scrollbarWidth: 'none' as const, msOverflowStyle: 'none' as const,
    paddingBottom: 16, userSelect: 'none' as const,   // room for the 3D shadow
  },
  blockDivider: { width: 0, borderLeft: '2px dashed #e8e8e8', margin: '4px 14px 20px', opacity: 0.7, flexShrink: 0 },
  blockTile: {
    minWidth: 100, height: 104, padding: '8px 9px', borderRadius: 8, textAlign: 'center', flexShrink: 0,
    display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'space-between',
    marginBottom: 8,   // extra room below for the shadow
  },
  // Single-tone 3D extrusion to the lower-LEFT (matches the network page).
  blockMined:   { background: '#1b4d2e', border: `1px solid ${C.green}66`,
                  boxShadow: '-3px 4px 0 #143f26, -6px 8px 0 #143f26, -8px 12px 0 #143f26, -9px 15px 13px rgba(0,0,0,0.5)' },
  blockPending: { background: '#4d3c15', border: `1px solid ${C.yellow}66`, marginLeft: 6,
                  boxShadow: '-3px 4px 0 #3a2c0f, -6px 8px 0 #3a2c0f, -8px 12px 0 #3a2c0f, -9px 15px 13px rgba(0,0,0,0.5)' },
  blockNum:     { fontSize: 12, fontWeight: 700, color: '#f5f5f5', letterSpacing: 0.5 },
  blockAgo:     { fontSize: 10, color: '#b5b5b5' },
  blockReward:  { fontSize: 16, fontWeight: 'bold', color: C.green },
  // Winner name — prominent, sits where the reward used to be on mined tiles
  blockWinnerBig: { fontSize: 10.5, fontWeight: 'bold', color: C.green, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 96 },
  // Winner's favourite community — sits where the winner name used to be
  blockWinner:  { fontSize: 11, fontWeight: 600, color: '#e8e8e8', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 92 },
  blockCountry: { fontSize: 10, color: '#b5b5b5', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 92 },

  miniMapWrap: {
    // Full 240 on desktop; ~25% shorter on phones (48vw ≈ 180 on a ~390px
    // screen) so the map doesn't dominate the mobile layout.
    position: 'relative', height: 'clamp(170px, 48vw, 240px)', borderRadius: 14, overflow: 'hidden',
    border: `1px solid ${C.border}`, marginTop: 6, cursor: 'pointer',
  },
  // Transparent overlay: swallows map interactions so the whole thing acts as a link
  miniMapOverlay: { position: 'absolute', inset: 0, zIndex: 500 },
}
