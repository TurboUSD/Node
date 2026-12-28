// supabase/functions/remove-node-project/index.ts
//
// Removes a community ("project") from a node's list.
// Body: { node_code, project_key }
// Auth: setup_token, the key in the QR of the device (same as the ticker functions)
//
// If the removed project was the favourite, the oldest remaining project is
// promoted so block tiles never lose their community line silently.
//
// Deploy: supabase functions deploy remove-node-project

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

  const { data: removed, error: delErr } = await supabase
    .from('node_projects')
    .delete()
    .eq('node_id', node.id)
    .eq('project_key', project_key.toLowerCase())
    .select('is_favorite')

  if (delErr) {
    return new Response(JSON.stringify({ error: delErr.message }), { status: 400, headers: CORS })
  }

  // Promote the oldest remaining project if the favourite was removed
  if (removed?.some(r => r.is_favorite)) {
    const { data: rest } = await supabase
      .from('node_projects')
      .select('id')
      .eq('node_id', node.id)
      .order('display_order', { ascending: true })
      .order('created_at', { ascending: true })
      .limit(1)
    if (rest && rest.length > 0) {
      await supabase.from('node_projects').update({ is_favorite: true }).eq('id', rest[0].id)
    }
  }

  return new Response(JSON.stringify({ ok: true }), { headers: CORS })
})
