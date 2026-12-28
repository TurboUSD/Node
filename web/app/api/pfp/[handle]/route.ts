// app/api/pfp/[handle]/route.ts — the X picture of a node's owner, from our own domain.
//
// Only answers for a handle that some node has on its profile, so it cannot be used to fetch anyone's picture.
// Looked up once and kept by the CDN for a week; the page falls back to the source itself, then to an initial.

import { supabase } from '@/lib/supabase'

export const dynamic = 'force-dynamic'

const TYPES = /^image\/(jpeg|png|webp|gif)/
const MAX = 600_000

async function picture(url: string): Promise<{ body: ArrayBuffer; type: string } | null> {
  try {
    const r = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(6000) })
    const type = r.headers.get('content-type') ?? ''
    if (!r.ok || !TYPES.test(type)) return null
    const body = await r.arrayBuffer()
    return body.byteLength > 0 && body.byteLength <= MAX ? { body, type } : null
  } catch {
    return null
  }
}

async function fromMirror(handle: string) {
  try {
    const r = await fetch(`https://api.fxtwitter.com/${handle}`, { cache: 'no-store', signal: AbortSignal.timeout(5000) })
    const url: unknown = (await r.json())?.user?.avatar_url
    if (typeof url !== 'string' || !url.startsWith('https://pbs.twimg.com/')) return null
    return picture(url.replace('_normal.', '_200x200.'))
  } catch {
    return null
  }
}

const none = (status: number, secs: number) =>
  new Response(null, { status, headers: { 'Cache-Control': `public, max-age=60, s-maxage=${secs}` } })

export async function GET(_: Request, { params }: { params: { handle: string } }) {
  const handle = params.handle
  if (!/^[A-Za-z0-9_]{1,50}$/.test(handle)) return none(404, 86400)
  // "_" is a wildcard for ilike; owners write their handle with or without the @
  const like = handle.replace(/_/g, '\\_')
  const { data, error } = await supabase
    .from('public_node_directory')
    .select('node_code')
    .or(`twitter_handle.ilike.${like},twitter_handle.ilike.@${like}`)
    .limit(1)
  if (error) return none(503, 0)
  if (!data?.length) return none(404, 3600)

  const found = (await fromMirror(handle)) ?? (await picture(`https://unavatar.io/x/${handle}?fallback=false`))
  if (!found) return none(404, 1800)
  return new Response(found.body, {
    headers: {
      'Content-Type': found.type,
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'public, max-age=86400, s-maxage=604800, stale-while-revalidate=2592000',
    },
  })
}
