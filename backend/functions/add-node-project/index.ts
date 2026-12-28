// supabase/functions/add-node-project/index.ts
//
// Adds a community ("project") to a node: a token (from the DexScreener search)
// or an NFT collection (from a pasted OpenSea / Satflow link). Called from the
// setup page's unified project search.
//
// Body: { node_code, project_key, kind, name, symbol?, image_url?, chain?, ref_url? }
//   project_key — normalised community id (see schema.sql):
//     token:<chain>:<base_token_address>  |  nft:<chain>:<contract>  |  ord:<slug|inscription-id>
// Auth: setup_token, the key in the QR of the device (same as the ticker functions)
//
// If the node has no favourite project yet, the newly added one becomes the
// favourite automatically (it's what block tiles show next to the winner name).
//
// Deploy: supabase functions deploy add-node-project

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const supabaseUrl    = Deno.env.get('SUPABASE_URL')!
const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!

const MAX_PROJECTS = 10

const CORS = {
  'Access-Control-Allow-Origin':  '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, apikey',
  'Content-Type': 'application/json',
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: CORS })

  const supabase = createClient(supabaseUrl, serviceRoleKey)

  let body: Record<string, unknown>
  try { body = await req.json() } catch {
    return new Response(JSON.stringify({ error: 'Invalid JSON' }), { status: 400, headers: CORS })
  }

  const { node_code, project_key, kind, name, symbol, image_url, chain, ref_url } = body as {
    node_code:   string
    project_key: string
    kind:        'token' | 'nft'
    name:        string
    symbol?:     string
    image_url?:  string
    chain?:      string
    ref_url?:    string
  }

  if (!node_code || !project_key || !kind || !name) {
    return new Response(JSON.stringify({ error: 'Missing required fields' }), { status: 400, headers: CORS })
  }
  if (kind !== 'token' && kind !== 'nft') {
    return new Response(JSON.stringify({ error: 'kind must be "token" or "nft"' }), { status: 400, headers: CORS })
  }
  if (!/^(token|nft|ord):[a-z0-9:._-]+$/i.test(project_key) || project_key.length > 160) {
    return new Response(JSON.stringify({ error: 'Invalid project_key' }), { status: 400, headers: CORS })
  }

  // Resolve node
  const { data: node, error: nodeErr } = await supabase
    .from('nodes')
    .select('id')
    .eq('node_code', node_code.toUpperCase())
    .eq('is_active', true)
    .maybeSingle()

  if (nodeErr || !node) {
    return new Response(JSON.stringify({ error: 'Node not found' }), { status: 404, headers: CORS })
  }

  // Only the owner: the key the device shows in its QR. A node that has never sent one has nothing to compare with yet.
  const { data: key, error: keyErr } = await supabase
    .from('node_setup_tokens')
    .select('token')
    .eq('node_id', node.id)
    .maybeSingle()
  if (keyErr || (key?.token && key.token !== body.setup_token)) {
    return new Response(JSON.stringify({ error: 'Scan the QR code on your device to edit this node.' }), { status: keyErr ? 500 : 403, headers: CORS })
  }

  // Enforce the per-node cap + decide whether the new project becomes favourite
  const { data: existing } = await supabase
    .from('node_projects')
    .select('id, project_key, is_favorite, display_order')
    .eq('node_id', node.id)

  const rows = existing ?? []
  const already = rows.find(p => p.project_key === project_key.toLowerCase())
  if (!already && rows.length >= MAX_PROJECTS) {
    return new Response(JSON.stringify({ error: `You can add up to ${MAX_PROJECTS} projects per node` }), { status: 400, headers: CORS })
  }
  const hasFavorite = rows.some(p => p.is_favorite)
  const nextOrder   = rows.reduce((m, p) => Math.max(m, p.display_order ?? 0), -1) + 1

  const { error: upsertErr } = await supabase
    .from('node_projects')
    .upsert({
      node_id:       node.id,
      project_key:   project_key.toLowerCase(),
      kind,
      name:          String(name).slice(0, 80),
      symbol:        symbol ? String(symbol).slice(0, 20).toUpperCase() : null,
      image_url:     image_url ? String(image_url).slice(0, 500) : null,
      chain:         chain ? String(chain).slice(0, 30).toLowerCase() : null,
      ref_url:       ref_url ? String(ref_url).slice(0, 500) : null,
      // Keep the existing favourite flag on re-adds; otherwise favourite iff first
      is_favorite:   already ? already.is_favorite : !hasFavorite,
      display_order: already ? already.display_order : nextOrder,
    }, { onConflict: 'node_id,project_key' })

  if (upsertErr) {
    return new Response(JSON.stringify({ error: upsertErr.message }), { status: 400, headers: CORS })
  }

  return new Response(JSON.stringify({ ok: true }), { headers: CORS })
})
