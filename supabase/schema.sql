-- Relic Mainnet Database Schema for Supabase Postgres
-- Run this once in Supabase Dashboard -> SQL Editor -> New Query

create table if not exists public.relic_users (
  username text primary key,
  address text not null unique,
  updated_at bigint not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_relic_users_address on public.relic_users (address);

create table if not exists public.relic_transfers (
  id text primary key,
  relic_name text not null,
  relic_number bigint not null,
  asset text not null default 'SOL',
  sender text not null,
  receiver text not null,
  receiver_username text,
  amount_base_units text not null,
  payload jsonb not null,
  status text not null default 'pending' check (status in ('pending', 'claimed')),
  claim_tx text,
  created_at bigint not null,
  claimed_at bigint
);

create index if not exists idx_relic_transfers_receiver on public.relic_transfers (receiver, created_at desc);
create index if not exists idx_relic_transfers_sender on public.relic_transfers (sender, created_at desc);
create index if not exists idx_relic_transfers_status on public.relic_transfers (status);
create index if not exists idx_relic_transfers_number on public.relic_transfers (relic_number desc);

-- Enable Row Level Security: only authenticated server routes (service role key) can read/write
alter table public.relic_users enable row level security;
alter table public.relic_transfers enable row level security;

-- User interaction & transaction activity tracking table for analytics & future use cases
create table if not exists public.relic_activity_logs (
  id uuid primary key default gen_random_uuid(),
  event_type text not null,
  category text not null check (category in ('onboarding', 'security', 'transfer', 'vault', 'relic', 'navigation')),
  actor_address text,
  actor_username text,
  counterparty_address text,
  asset text default 'SOL',
  amount_base_units text,
  tx_signature text,
  relic_id text,
  status text not null default 'success' check (status in ('initiated', 'success', 'failed', 'blocked')),
  network text not null default 'solana-mainnet',
  is_online boolean,
  device_platform text,
  session_id text,
  metadata jsonb not null default '{}'::jsonb,
  created_at bigint not null
);

create index if not exists idx_relic_activity_actor_time on public.relic_activity_logs (actor_address, created_at desc);
create index if not exists idx_relic_activity_type_time on public.relic_activity_logs (event_type, created_at desc);
create index if not exists idx_relic_activity_category_time on public.relic_activity_logs (category, created_at desc);
create index if not exists idx_relic_activity_created on public.relic_activity_logs (created_at desc);

alter table public.relic_activity_logs enable row level security;
