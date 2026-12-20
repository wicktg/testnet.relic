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
