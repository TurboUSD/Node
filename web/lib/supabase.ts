// lib/supabase.ts — single shared Supabase client for the web app.
// Uses the publishable (anon) key only: every write the public web pages need to make
// goes through an Edge Function (see backend/functions/), not directly
// against the database, so the anon key here only ever reads public views.

import { createClient } from '@supabase/supabase-js'

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!
// the publishable key, under its own name or in the variable the old anon key had
const supabaseAnonKey = (process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)!

export const supabase = createClient(supabaseUrl, supabaseAnonKey)

// Falls back to deriving the Functions URL from the project URL, so a missing
// NEXT_PUBLIC_SUPABASE_FUNCTIONS_URL env in Vercel can't silently break every
// Edge Function call (which is exactly what happened: fetch("undefined/…")).
export const FUNCTIONS_BASE_URL =
  process.env.NEXT_PUBLIC_SUPABASE_FUNCTIONS_URL
  ?? supabaseUrl.replace('.supabase.co', '.functions.supabase.co')

export async function callFunction<T>(name: string, body: unknown): Promise<T> {
  const res = await fetch(`${FUNCTIONS_BASE_URL}/${name}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      // the publishable key goes in `apikey`; the Bearer header stays for functions that still check it there
      apikey: supabaseAnonKey,
      Authorization: `Bearer ${supabaseAnonKey}`,
    },
    body: JSON.stringify(body),
  })
  const json = await res.json()
  if (!res.ok) throw new Error(json.error ?? `Request to ${name} failed`)
  return json as T
}
