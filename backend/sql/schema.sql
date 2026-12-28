-- ============================================================================
-- TurboUSD Node — canonical database schema (run ONCE on a fresh Supabase project)
-- ============================================================================
--
-- WHY THIS FILE EXISTS
-- The base tables were originally created in the Supabase dashboard, and the
-- other files in this folder are the incremental fixes/migrations that were
-- applied as bugs were found. That means there was no single "create the DB
-- from zero" file. This is that file: run it once on a NEW project and you get
-- the whole schema (tables, columns, views, policies, cron, helper functions)
-- without touching any of the dated migration files.
--
-- It is idempotent (CREATE ... IF NOT EXISTS / CREATE OR REPLACE / DROP VIEW IF
-- EXISTS), so it is safe to re-run. On an EXISTING deployment the individual
-- migration files still apply; this file supersedes them for fresh installs.
--
-- After running this:
--   1. Deploy the Edge Functions (see README "Running your own instance").
--   2. Fill in the cron section at the very bottom (project URL + anon key).
--   3. Point the web + firmware at this project's URL and anon key.
-- ============================================================================

-- ── Extensions ───────────────────────────────────────────────────────────────
create extension if not exists pgcrypto;   -- gen_random_uuid()
create extension if not exists pg_cron;     -- scheduled jobs
create extension if not exists pg_net;      -- net.http_post() from cron

-- ── Tables ───────────────────────────────────────────────────────────────────

-- Every registered device. Written only by the Edge Functions (service role);
-- private: with the public key only its public columns can be read (see Row Level Security below).
create table if not exists nodes (
  id                   uuid primary key default gen_random_uuid(),
  mac_address          text unique,
  node_code            text unique not null,        -- 4 hex chars, from the MAC
  display_name         text,
  bio                  text,
  wallet_address       text,                         -- Base address for ₸USD payouts
  twitter_handle       text,
  country              text,
  city                 text,
  lat                  double precision,             -- precise (IP geo); blurred in the public view
  lng                  double precision,
  firmware_version     text default 'unknown',       -- ESP32 image, reported on heartbeat
  is_active            boolean default true,
  is_verified          boolean default false,
  is_genesis           boolean default false,
  created_at           timestamptz not null default now(),
  last_seen_at         timestamptz,
  -- device-reported uptime
  uptime_seconds       bigint,                        -- since last boot (resets on reboot)
  total_uptime_seconds bigint default 0,              -- cumulative across reboots (accumulated on heartbeat)
  -- display preferences
  temp_unit            text     default 'C',
  date_format          text     default 'DD/MM',
  time_format          text     default '24H',        -- '24H' | 'AMPM'
  week_start           smallint default 1,            -- 1 = Monday first, 0 = Sunday
  screen_brightness    smallint default 5,
  screen_always_on     boolean  default true,
  screen_timeout_mins  smallint default 10,
  screen_carousel      boolean  default false,
  screen_carousel_secs smallint default 10,
  -- alarm
  alarm_hour           smallint default 8,
  alarm_minute         smallint default 0,
  alarm_enabled        boolean  default false,
  alarm_volume         smallint default 2,            -- 1..5
  alarm_days           smallint default 127,          -- ISO bitmask, bit0=Mon; 127 = every day
  -- NFT gallery
  nft_wallet_address   text,
  nft_grid_size        smallint default 9,            -- 1 | 4 | 9
  nft_carousel_enabled boolean  default true,
  nft_slideshow_secs   smallint default 10,
  nft_pinlist          text,                          -- comma-joined "chain:contract:tokenId[:#bg]"
  ticker_alerts        text,                          -- comma-joined "pool:g|l:usd" market-cap alerts
  nft_show_data        boolean  default true,
  nft_coll_order       text,                          -- comma-joined slugs, display order
  nft_coll_hidden      text,                          -- comma-joined hidden slugs
  nft_collections      jsonb,                         -- device-reported [{slug,name,floor}]
  -- screens + tickers
  screen_order         text,                          -- comma-joined ScreenId ints, pos 0 = Home
  screen_hidden        text,                          -- comma-joined hidden screen ids
  ticker_cols          smallint default 1             -- 1 or 2
);

-- Forward migrations for EXISTING databases (create-table-if-not-exists above
-- won't add columns to a table that already exists). Idempotent — safe to re-run.
alter table nodes add column if not exists screen_carousel      boolean  default false;
alter table nodes add column if not exists screen_carousel_secs smallint default 10;

-- Ticker Stats screen (formerly "TurboUSD Stats"): which single ticker the screen
-- shows detailed stats for. Defaults to ₸USD. A footer button on-device and a web
-- setting change it; the value is a DEX pool (chain + pool address) like node_tickers.
alter table nodes add column if not exists ticker_stats_pool   text default '0xd013725b904e76394A3aB0334Da306C505D778F8';
alter table nodes add column if not exists ticker_stats_chain  text default 'base';
alter table nodes add column if not exists ticker_stats_symbol text default 'TUSD';

-- Home (first screen) background image. When set, the device paints it behind
-- the clock and draws a shadow panel behind the clock/alarm box for legibility.
alter table nodes add column if not exists home_bg_url text;

-- Ticker market-cap alerts: comma-joined "pool:g|l:usd" (g = fires when mcap
-- rises to/above usd, l = falls to/below). One-shot; device rings TURBOALARM.
alter table nodes add column if not exists ticker_alerts text;
-- NFT collection floor alerts: comma-joined "slug:g|l:value" (value in the
-- collection's floor currency — ETH, or BTC for Ordinals). Same semantics.
alter table nodes add column if not exists nft_alerts text;

-- Verification submissions (written by the submit-verification function; the
-- owner sends their X post + wallet, a human reviews and flips is_verified).
-- These were referenced by the function but never declared — without them the
-- submission update silently failed.
alter table nodes add column if not exists verification_tweet_url      text;
alter table nodes add column if not exists verification_wallet_address text;
alter table nodes add column if not exists verification_submitted_at   timestamptz;
-- verification_notified: reset to false on each new submission; the AMI bot flips
-- it true once it has DM'd the admin, so each request is alerted exactly once.
alter table nodes add column if not exists verification_notified       boolean default false;
-- Written by the AMI bot's verify button when it flips is_verified.
alter table nodes add column if not exists verified_at                 timestamptz;
alter table nodes add column if not exists verified_by                 text;

-- Append-only history of every verification post an owner has submitted. The
-- nodes.verification_tweet_url column only keeps the LATEST link (each submit
-- overwrites it); this table keeps them ALL — an owner may re-submit a different
-- post on another day (first one wrong, etc.), and you want every link reviewable.
-- Admin/service-role only: NOT granted to anon, so it's never in the public API.
create table if not exists node_verification_submissions (
  id             uuid primary key default gen_random_uuid(),
  node_id        uuid references nodes(id) on delete cascade,
  node_code      text not null,
  tweet_url      text not null,
  wallet_address text,
  submitted_at   timestamptz not null default now()
);
create index if not exists idx_nvs_node_code on node_verification_submissions (node_code, submitted_at desc);

-- Running reward + activity totals per node (upserted by mine-block).
create table if not exists node_reward_balances (
  node_id           uuid primary key references nodes(id) on delete cascade,
  total_tusd_earned numeric  default 0,
  blocks_won        integer  default 0,
  windows_online    integer  default 0,   -- 1-hour windows the node was online for
  tusd_paid         numeric  default 0,   -- cumulative paid out (pending = earned - paid)
  updated_at        timestamptz default now()
);

-- One row per mining block. A pending block has mined_at IS NULL.
create table if not exists mining_blocks (
  id                uuid primary key default gen_random_uuid(),
  block_number      integer unique not null,
  reward_tusd       numeric default 100,
  winner_node_id    uuid references nodes(id) on delete set null,
  mined_at          timestamptz,                       -- NULL while pending
  created_at        timestamptz not null default now(),-- opened-at; drives the countdown
  candidates_count  integer,
  randomness_source text                               -- Base block hash used to pick the winner
);

-- A node's screener tokens (one row per pinned ticker).
create table if not exists node_tickers (
  id            uuid primary key default gen_random_uuid(),
  node_id       uuid not null references nodes(id) on delete cascade,
  pool_address  text not null,
  chain_id      text not null,
  base_symbol   text not null,
  base_name     text,
  quote_symbol  text default 'USDC',
  display_order integer default 0,
  created_at    timestamptz not null default now(),
  unique (node_id, pool_address)
);

-- Communities a node is part of ("projects"): a token (screener ticker) or an
-- NFT collection (EVM via OpenSea link, or a BTC Ordinals collection via a
-- Satflow/Magic Eden link). project_key is the normalised community identity so
-- two nodes adding the same token/collection through different pools/items
-- still count as the SAME community:
--   token:<chain>:<base_token_address>   (falls back to the pool address)
--   nft:<chain>:<contract>               (EVM collection)
--   ord:<collection-slug|inscription-id> (Ordinals collection)
-- Exactly ONE row per node may be the favourite (partial unique index below);
-- the favourite is what block tiles show next to the winner's name.
create table if not exists node_projects (
  id            uuid primary key default gen_random_uuid(),
  node_id       uuid not null references nodes(id) on delete cascade,
  project_key   text not null,
  kind          text not null check (kind in ('token', 'nft')),
  name          text not null,
  symbol        text,                                -- token ticker symbol, if any
  image_url     text,                                -- collection / token image, if any
  chain         text,                                -- 'base', 'ethereum', 'ord', …
  ref_url       text,                                -- link the user pasted / canonical page
  is_favorite   boolean not null default false,
  display_order integer default 0,
  created_at    timestamptz not null default now(),
  unique (node_id, project_key)
);
create unique index if not exists node_projects_one_favorite
  on node_projects (node_id) where is_favorite;

-- Per-device owner secret. RLS on with NO policies: anon can never read it,
-- only the Edge Functions (service role, which bypasses RLS) can.
create table if not exists node_setup_tokens (
  node_id    uuid primary key references nodes(id) on delete cascade,
  token      text not null,
  updated_at timestamptz not null default now()
);

-- The first key a node sends stays: heartbeat and register-node know a device only by its MAC, which can be guessed,
-- so a different key coming later is ignored. For a device that was wiped, forget its key and it sends the new one:
--   delete from node_setup_tokens where node_id = (select id from nodes where node_code = 'XXXX');
create or replace function keep_node_setup_token() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.token is distinct from old.token then return old; end if;
  return new;
end $$;
drop trigger if exists keep_node_setup_token on node_setup_tokens;
create trigger keep_node_setup_token before update on node_setup_tokens
  for each row execute function keep_node_setup_token();

-- Raw heartbeat log (optional diagnostics; not read by the UI).
create table if not exists node_heartbeats (
  id              bigserial primary key,
  node_id         uuid references nodes(id) on delete cascade,
  received_at     timestamptz not null default now(),
  uptime_seconds  bigint,
  wifi_rssi       integer,
  free_heap_bytes bigint
);

-- OTA release catalogue (one active row per target). latest-firmware reads this.
create table if not exists latest_firmware (
  id            bigserial primary key,
  target        text not null,            -- 'esp32s3' | 'rp2040'
  version       text not null,
  binary_url    text,
  sha256        text,
  release_notes text,
  is_active     boolean default true,
  published_at  timestamptz not null default now()
);

-- US national debt daily series (sync-debt-history upserts; debt-history reads).
create table if not exists us_debt_history (
  record_date    date primary key,
  total_debt_usd numeric not null
);

-- TUSD OHLCV candles (sync-ohlcv-history upserts; ohlcv-history reads).
create table if not exists tusd_ohlcv_history (
  candle_open_time timestamptz primary key,
  open_usd  numeric,
  high_usd  numeric,
  low_usd   numeric,
  close_usd numeric,
  volume_usd numeric
);

-- ── Helper stored functions (called via supabase.rpc from Edge Functions) ─────

-- Increment the online-window counter for every node that was online this round
-- (called by mine-block). Upserts a balances row if the node has none yet.
create or replace function increment_windows_online(p_node_ids uuid[])
returns void language sql as $$
  insert into node_reward_balances (node_id, windows_online)
  select unnest(p_node_ids), 1
  on conflict (node_id)
  do update set windows_online = node_reward_balances.windows_online + 1,
                updated_at = now();
$$;

-- NOTE: the reward-payout feature (rewards-payout / confirm-payout) and the
-- debt chart downsampling call three more RPCs: increment_tusd_paid,
-- coalesce_add_paid and debt_history_sampled. Those are secondary features; if
-- you use them, create the matching functions to fit your rewards-payout /
-- debt-history function signatures. A reasonable debt sampler:
create or replace function debt_history_sampled(p_limit integer default 60)
returns table (record_date date, total_debt_usd numeric) language sql as $$
  with ordered as (
    select record_date, total_debt_usd,
           row_number() over (order by record_date) as rn,
           count(*)      over () as total
    from us_debt_history
  )
  select record_date, total_debt_usd
  from ordered
  where rn % greatest(1, (total / greatest(1, p_limit))::int) = 0
     or rn = total
  order by record_date;
$$;

-- ── Public views (read-only, granted to anon) ─────────────────────────────────

-- Network map/list + node stats. lat/lng are snapped to a 3° grid (~300 km) so
-- the public map only ever shows a node's COUNTRY, never its precise location.
drop view if exists public_node_directory;
create view public_node_directory as
select
  n.node_code,
  n.display_name,
  n.bio,
  n.is_verified,
  n.is_genesis,
  (n.last_seen_at > now() - interval '10 minutes')            as is_online,
  coalesce(rb.total_tusd_earned, 0)                           as total_tusd_earned,
  coalesce(bw.blocks_won, 0)                                  as blocks_won,
  coalesce(rb.windows_online, 0)                              as windows_online,
  n.uptime_seconds                                            as uptime_seconds,
  coalesce(n.total_uptime_seconds, 0)                         as total_uptime_seconds,
  least(100, round(
      100.0 * coalesce(rb.windows_online, 0)
      / nullif((select count(*) from mining_blocks b where b.mined_at >= n.created_at), 0)
  ))::int                                                     as uptime_pct,
  n.created_at,
  n.last_seen_at,
  n.twitter_handle,
  n.country,
  n.city,
  (round(n.lat::numeric / 3) * 3)::float8                     as lat,
  (round(n.lng::numeric / 3) * 3)::float8                     as lng,
  -- Winner's favourite community + total community count, so the node-info popup
  -- (device) can show "Part of  SYMBOL (+N)" anywhere a node name is tapped.
  fav.name                                                   as fav_project_name,
  fav.symbol                                                 as fav_project_symbol,
  coalesce((
    select count(*)::int from node_projects np where np.node_id = n.id
  ), 0)                                                      as project_count
from nodes n
left join node_reward_balances rb on rb.node_id = n.id
left join lateral (
  select count(*)::int as blocks_won
  from mining_blocks b
  where b.winner_node_id = n.id
) bw on true
left join lateral (
  select fp.name, fp.symbol
  from node_projects fp
  where fp.node_id = n.id and fp.is_favorite
  limit 1
) fav on true;

grant select on public_node_directory to anon, authenticated;

-- Block ticker / explorer feed. Includes the PENDING block (mined_at NULL) so
-- the web + device can run the countdown for the block being mined right now.
drop view if exists public_mining_feed;
create view public_mining_feed as
select
  b.block_number,
  b.reward_tusd,
  b.mined_at,
  b.created_at,
  b.candidates_count,
  b.randomness_source,
  w.display_name as winner_display_name,
  w.node_code    as winner_node_code,
  w.is_verified  as winner_is_verified,
  w.is_genesis   as winner_is_genesis,
  w.country      as winner_country,
  wp.project_key as winner_project_key,
  wp.kind        as winner_project_kind,
  wp.name        as winner_project_name,
  wp.symbol      as winner_project_symbol,
  wp.image_url   as winner_project_image,
  -- Total communities the winner is part of. The tiles show the favourite by
  -- name and append "(+N)" where N = winner_project_count - 1 (the extras).
  coalesce((
    select count(*)::int from node_projects np where np.node_id = b.winner_node_id
  ), 0)          as winner_project_count
from mining_blocks b
left join nodes w on w.id = b.winner_node_id
left join lateral (
  select fp.project_key, fp.kind, fp.name, fp.symbol, fp.image_url
  from node_projects fp
  where fp.node_id = b.winner_node_id and fp.is_favorite
  limit 1
) wp on true
order by b.block_number desc;

grant select on public_mining_feed to anon, authenticated;

-- A node's tickers, read by the device by node_code.
drop view if exists node_ticker_config;
create view node_ticker_config as
select
  n.node_code,
  t.pool_address,
  t.chain_id,
  t.base_symbol,
  t.base_name,
  t.quote_symbol,
  t.display_order
from node_tickers t
join nodes n on n.id = t.node_id
order by t.display_order;

grant select on node_ticker_config to anon, authenticated;

-- A node's communities (projects), read by node_code. Favourite first.
drop view if exists public_node_projects;
create view public_node_projects as
select
  n.node_code,
  p.project_key,
  p.kind,
  p.name,
  p.symbol,
  p.image_url,
  p.chain,
  p.ref_url,
  p.is_favorite,
  p.display_order,
  p.created_at
from node_projects p
join nodes n on n.id = p.node_id
order by p.is_favorite desc, p.display_order, p.created_at;

grant select on public_node_projects to anon, authenticated;

-- Leaderboard "by communities": every community ranked by the blocks mined by
-- the nodes that added it (favourite or not). Metadata columns prefer the most
-- recently added row's values via max() — good enough since all rows describe
-- the same token/collection.
drop view if exists public_community_leaderboard;
create view public_community_leaderboard as
select
  p.project_key,
  max(p.kind)      as kind,
  max(p.name)      as name,
  max(p.symbol)    as symbol,
  max(p.image_url) as image_url,
  max(p.chain)     as chain,
  count(distinct p.node_id)::int as members_count,
  (count(distinct p.node_id) filter
     (where n.last_seen_at > now() - interval '10 minutes'))::int as members_online,
  (count(distinct p.node_id) filter (where p.is_favorite))::int  as favorites_count,
  coalesce(sum(bw.blocks_won), 0)::int   as blocks_won,
  coalesce(sum(rb.total_tusd_earned), 0) as total_tusd_earned
from node_projects p
join nodes n on n.id = p.node_id
left join node_reward_balances rb on rb.node_id = p.node_id
left join lateral (
  select count(*)::int as blocks_won
  from mining_blocks b
  where b.winner_node_id = p.node_id
) bw on true
group by p.project_key
-- Ties broken by how many nodes picked the community as their ★ favourite
order by blocks_won desc, favorites_count desc, members_count desc;

grant select on public_community_leaderboard to anon, authenticated;

-- Nodes still owed ₸USD (used by rewards-payout, service role only — NOT granted
-- to anon so wallet addresses stay private).
drop view if exists pending_payouts;
create view pending_payouts as
select
  n.id            as node_id,
  n.node_code,
  n.wallet_address,
  (coalesce(rb.total_tusd_earned, 0) - coalesce(rb.tusd_paid, 0)) as pending_tusd
from nodes n
join node_reward_balances rb on rb.node_id = n.id
where n.wallet_address is not null
  and n.is_active
  and (coalesce(rb.total_tusd_earned, 0) - coalesce(rb.tusd_paid, 0)) > 0;

-- ── Row Level Security ────────────────────────────────────────────────────────
-- Everything the web and the devices show comes from the public views above (they run with their owner's rights, so
-- security_invoker stays off). The nodes table holds private data (wallet, exact location, MAC, Telegram ID): with the
-- public key only its public columns can be read.
-- All WRITES go through Edge Functions using the service role, which bypasses RLS.
alter table nodes enable row level security;
revoke all on nodes from anon, authenticated;
grant select (node_code, display_name, bio, twitter_handle, country, city, is_verified, is_genesis, created_at)
  on nodes to anon, authenticated;
drop policy if exists nodes_anon_read on nodes;
create policy nodes_anon_read on nodes for select to anon, authenticated using (true);

-- Who is owed what, and the tables behind the views: nothing with the public key.
revoke all on pending_payouts, node_tickers, node_heartbeats, node_reward_balances, mining_blocks from anon, authenticated;
-- The latest-firmware function reads this one with the public key; nobody writes with it.
revoke insert, update, delete, truncate on latest_firmware from anon, authenticated;

-- Setup tokens: RLS on, no policies, revoke from anon (service role only).
alter table node_setup_tokens enable row level security;
revoke all on node_setup_tokens from anon, authenticated;

-- node_projects: RLS on, no policies — anon reads go through the public views,
-- writes go through the add/remove/favorite Edge Functions (service role).
alter table node_projects enable row level security;
revoke all on node_projects from anon, authenticated;

-- ── Scheduled jobs (pg_cron) ──────────────────────────────────────────────────
-- Replace <PROJECT-REF> and <ANON-KEY> below, then run this section. mine-block
-- opens/mines a block every hour; mining-watchdog restarts a pending block's
-- countdown if its window elapses unmined so the timer can never freeze at 00:00.
--
-- select cron.schedule('mine-block', '0 * * * *', $$
--   select net.http_post(
--     url     := 'https://<PROJECT-REF>.functions.supabase.co/mine-block',
--     headers := jsonb_build_object('Content-Type','application/json',
--                                   'Authorization','Bearer <ANON-KEY>'),
--     body    := '{}'::jsonb);
-- $$);
--
-- select cron.schedule('mining-watchdog', '*/5 * * * *', $$
--   update mining_blocks set created_at = now()
--   where mined_at is null
--     and (created_at is null or created_at < now() - interval '60 minutes');
-- $$);
--
-- Optional daily data syncs:
-- select cron.schedule('sync-debt-history',  '0 6 * * *', $$ select net.http_post(url:='https://<PROJECT-REF>.functions.supabase.co/sync-debt-history',  headers:=jsonb_build_object('Content-Type','application/json','Authorization','Bearer <ANON-KEY>'), body:='{}'::jsonb); $$);
-- select cron.schedule('sync-ohlcv-history', '0 7 * * *', $$ select net.http_post(url:='https://<PROJECT-REF>.functions.supabase.co/sync-ohlcv-history', headers:=jsonb_build_object('Content-Type','application/json','Authorization','Bearer <ANON-KEY>'), body:='{}'::jsonb); $$);
