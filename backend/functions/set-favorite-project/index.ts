// supabase/functions/set-favorite-project/index.ts
//
// Marks ONE of a node's projects as the favourite (the community shown on
// block tiles next to the winner's name). Clears the previous favourite first —
// the partial unique index in schema.sql guarantees at most one per node.
//
// Body: { node_code, project_key }
// Auth: setup_token, the key in the QR of the device (same as the ticker functions)
//
// Deploy: supabase functions deploy set-favorite-project

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const supabaseUrl    = Deno.env.get('SUPABASE_URL')!
const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!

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

  const { node_code, project_key } = body as { node_code: string; project_key: string }
  if (!node_code || !project_key) {
    return new Response(JSON.stringify({ error: 'Missing required fields' }), { status: 400, headers: CORS })
  }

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

  // The target must exist before we clear the current favourite
  const { data: target } = await supabase
    .from('node_projects')
    .select('id')
    .eq('node_id', node.id)
    .eq('project_key', project_key.toLowerCase())
    .maybeSingle()

  if (!target) {
    return new Response(JSON.stringify({ error: 'Project not found on this node' }), { status: 404, headers: CORS })
  }

  // Clear old favourite first (partial unique index allows only one true row)
  const { error: clearErr } = await supabase
    .from('node_projects')
    .update({ is_favorite: false })
    .eq('node_id', node.id)
    .eq('is_favorite', true)
  if (clearErr) {
    return new Response(JSON.stringify({ error: clearErr.message }), { status: 400, headers: CORS })
  }

  const { error: setErr } = await supabase
    .from('node_projects')
    .update({ is_favorite: true })
    .eq('id', target.id)
  if (setErr) {
    return new Response(JSON.stringify({ error: setErr.message }), { status: 400, headers: CORS })
  }

  return new Response(JSON.stringify({ ok: true }), { headers: CORS })
})
