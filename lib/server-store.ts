import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Transaction } from '@solana/web3.js';
import bs58 from 'bs58';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import {
  PROTOCOL_NETWORK,
  type RelicAsset,
  type SolanaRelicPayload,
  buildAttachTxAuthMessage,
  buildClaimAuthMessage,
  buildRegisterAuthMessage,
  fetchVaultNoncePoolStates,
  getServerSolanaRpcUrl,
  getSolanaConnection,
  isValidSolanaAddress,
  nonceKey,
  normalizeSolanaAddress,
  verifyAuthSignature,
  verifyRelicOffline,
} from '@shared/relic.mjs';

export interface DirectoryUser {
  username: string;
  address: string;
  updatedAt: number;
}

export interface RelayedRelic {
  id: string;
  relicName: string;
  relicNumber: number;
  asset: RelicAsset;
  sender: string;
  receiver: string;
  receiverUsername?: string;
  amountBaseUnits: string;
  payload: Record<string, unknown>;
  status: 'pending' | 'claimed';
  claimTx?: string;
  createdAt: number;
  nonceSpent?: boolean;
}

export type ActivityCategory =
  | 'onboarding'
  | 'security'
  | 'transfer'
  | 'vault'
  | 'relic'
  | 'navigation';

export type ActivityStatus = 'initiated' | 'success' | 'failed' | 'blocked';

export interface ActivityEventRecord {
  id?: string;
  eventType: string;
  category: ActivityCategory;
  actorAddress?: string;
  actorUsername?: string;
  counterpartyAddress?: string;
  asset?: string;
  amountBaseUnits?: string;
  txSignature?: string;
  relicId?: string;
  status: ActivityStatus;
  network?: string;
  isOnline?: boolean;
  devicePlatform?: string;
  sessionId?: string;
  metadata?: Record<string, unknown>;
  createdAt: number;
}

export type StorageBackendMode = 'supabase' | 'redis' | 'local-file' | 'ephemeral';

interface StoreShape {
  users: Record<string, DirectoryUser>;
  relics: RelayedRelic[];
  lastRelicNumber: number;
  activities?: ActivityEventRecord[];
}

const MEMORY_GLOBAL = globalThis as typeof globalThis & {
  __relicSolanaServerStore?: StoreShape;
  __relicSupabaseAdmin?: { url: string; key: string; client: SupabaseClient };
};

const REDIS_USERS_KEY = 'relic:sol:v1:users';
const REDIS_ADDRS_KEY = 'relic:sol:v1:addrs';
const REDIS_RELICS_KEY = 'relic:sol:v1:relics';
const REDIS_LAST_NUM_KEY = 'relic:sol:v1:last_num';
const REDIS_ACTIVITY_KEY = 'relic:sol:v1:activity';

const VALID_CATEGORIES = new Set<ActivityCategory>([
  'onboarding',
  'security',
  'transfer',
  'vault',
  'relic',
  'navigation',
]);
const VALID_STATUSES = new Set<ActivityStatus>(['initiated', 'success', 'failed', 'blocked']);

const AUTH_MAX_SKEW_MS = 5 * 60_000;

export function getSupabaseConfig(): { url: string; serviceKey: string } | null {
  const url = (
    process.env.SUPABASE_URL ||
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
    ''
  )
    .trim()
    .replace(/\/+$/, '');
  const serviceKey = (
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_SECRET_KEY ||
    ''
  ).trim();

  if (url && serviceKey) {
    return { url, serviceKey };
  }
  return null;
}

function getSupabaseAdmin(): SupabaseClient | null {
  const cfg = getSupabaseConfig();
  if (!cfg) return null;
  if (
    MEMORY_GLOBAL.__relicSupabaseAdmin &&
    MEMORY_GLOBAL.__relicSupabaseAdmin.url === cfg.url &&
    MEMORY_GLOBAL.__relicSupabaseAdmin.key === cfg.serviceKey
  ) {
    return MEMORY_GLOBAL.__relicSupabaseAdmin.client;
  }
  const client = createClient(cfg.url, cfg.serviceKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
  MEMORY_GLOBAL.__relicSupabaseAdmin = { url: cfg.url, key: cfg.serviceKey, client };
  return client;
}

export function getRedisConfig(): { url: string; token: string; keySource: string } | null {
  const candidates: Array<[string, string]> = [
    ['UPSTASH_REDIS_REST_URL', 'UPSTASH_REDIS_REST_TOKEN'],
    ['KV_REST_API_URL', 'KV_REST_API_TOKEN'],
    ['STORAGE_KV_REST_API_URL', 'STORAGE_KV_REST_API_TOKEN'],
    ['STORAGE_REST_API_URL', 'STORAGE_REST_API_TOKEN'],
    ['STORAGE_UPSTASH_REDIS_REST_URL', 'STORAGE_UPSTASH_REDIS_REST_TOKEN'],
    ['STORAGE_REDIS_REST_URL', 'STORAGE_REDIS_REST_TOKEN'],
    ['RELIC_KV_REST_URL', 'RELIC_KV_REST_TOKEN'],
  ];

  for (const [urlKey, tokKey] of candidates) {
    const url = (process.env[urlKey] || '').trim().replace(/\/+$/, '');
    const token = (process.env[tokKey] || '').trim();
    if (url && token) return { url, token, keySource: urlKey };
  }

  for (const key of Object.keys(process.env)) {
    if (key.endsWith('_REST_API_URL') || key.endsWith('_REDIS_REST_URL')) {
      const prefix = key.slice(0, -'_URL'.length);
      const url = (process.env[key] || '').trim().replace(/\/+$/, '');
      const token = (process.env[`${prefix}_TOKEN`] || '').trim();
      if (url && token) return { url, token, keySource: key };
    }
  }

  return null;
}

export function getStorageBackendMode(): StorageBackendMode {
  if (getSupabaseConfig()) return 'supabase';
  if (getRedisConfig()) return 'redis';
  if (process.env.VERCEL) return 'ephemeral';
  return 'local-file';
}

export function isHeliusConfigured(): boolean {
  return Boolean((process.env.HELIUS_API_KEY || process.env.HELIUS_RPC_URL || '').trim());
}

async function redisExec<T = unknown>(args: Array<string | number>): Promise<T> {
  const cfg = getRedisConfig();
  if (!cfg) throw new Error('Redis REST not configured');

  const res = await fetch(cfg.url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${cfg.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(args),
    cache: 'no-store',
  });

  if (!res.ok) {
    throw new Error(`Redis REST HTTP ${res.status}`);
  }
  const data = (await res.json()) as { result?: T; error?: string };
  if (data.error) throw new Error(data.error);
  return data.result as T;
}

async function redisPipeline(commands: Array<Array<string | number>>): Promise<unknown[]> {
  const cfg = getRedisConfig();
  if (!cfg) throw new Error('Redis REST not configured');

  const res = await fetch(`${cfg.url}/pipeline`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${cfg.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(commands),
    cache: 'no-store',
  });

  if (!res.ok) {
    throw new Error(`Redis pipeline HTTP ${res.status}`);
  }
  const rows = (await res.json()) as Array<{ result?: unknown; error?: string }>;
  return rows.map((r) => {
    if (r.error) throw new Error(r.error);
    return r.result;
  });
}

function getLocalStorePath(): string {
  if (process.env.VERCEL) {
    return path.join(os.tmpdir(), 'relic-solana-store.json');
  }
  return path.join(process.cwd(), '.relic', 'solana-network-store.json');
}

function defaultStore(): StoreShape {
  return {
    users: {},
    relics: [],
    lastRelicNumber: 0,
    activities: [],
  };
}

export function readLocalFallbackStore(): StoreShape {
  if (MEMORY_GLOBAL.__relicSolanaServerStore) {
    return MEMORY_GLOBAL.__relicSolanaServerStore;
  }
  try {
    const file = getLocalStorePath();
    if (fs.existsSync(file)) {
      const parsed = JSON.parse(fs.readFileSync(file, 'utf8')) as StoreShape;
      MEMORY_GLOBAL.__relicSolanaServerStore = {
        users: parsed.users || {},
        relics: Array.isArray(parsed.relics) ? parsed.relics : [],
        lastRelicNumber: typeof parsed.lastRelicNumber === 'number' ? parsed.lastRelicNumber : 0,
        activities: Array.isArray(parsed.activities) ? parsed.activities : [],
      };
      return MEMORY_GLOBAL.__relicSolanaServerStore;
    }
  } catch {
    // Fallback to memory store
  }
  MEMORY_GLOBAL.__relicSolanaServerStore = defaultStore();
  return MEMORY_GLOBAL.__relicSolanaServerStore;
}

export function writeLocalFallbackStore(next: StoreShape): void {
  MEMORY_GLOBAL.__relicSolanaServerStore = next;
  try {
    const file = getLocalStorePath();
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify(next, null, 2));
  } catch {
    // Safe fallback if filesystem is unavailable
  }
}

export function cleanUsername(raw: string): string {
  return String(raw || '')
    .trim()
    .replace(/^@+/, '')
    .toLowerCase();
}

function parseHgetallPairs(raw: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  if (Array.isArray(raw)) {
    for (let i = 0; i + 1 < raw.length; i += 2) {
      out[String(raw[i])] = String(raw[i + 1]);
    }
  } else if (raw && typeof raw === 'object') {
    for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
      out[k] = String(v);
    }
  }
  return out;
}

function mapSupabaseRelicRow(row: Record<string, unknown>): RelayedRelic {
  return {
    id: String(row.id),
    relicName: String(row.relic_name),
    relicNumber: Number(row.relic_number || 0),
    asset: 'SOL',
    sender: String(row.sender),
    receiver: String(row.receiver),
    receiverUsername: row.receiver_username ? String(row.receiver_username) : undefined,
    amountBaseUnits: String(row.amount_base_units || '0'),
    payload: (row.payload || {}) as Record<string, unknown>,
    status: row.status === 'claimed' ? 'claimed' : 'pending',
    claimTx: row.claim_tx ? String(row.claim_tx) : undefined,
    createdAt: Number(row.created_at || 0),
  };
}

export async function getDirectoryUser(usernameRaw: string): Promise<DirectoryUser | null> {
  const username = cleanUsername(usernameRaw);
  if (!username) return null;

  const sb = getSupabaseAdmin();
  if (sb) {
    const { data, error } = await sb
      .from('relic_users')
      .select('username, address, updated_at')
      .eq('username', username)
      .maybeSingle();
    if (error || !data) return null;
    return {
      username: String(data.username),
      address: String(data.address),
      updatedAt: Number(data.updated_at || Date.now()),
    };
  }

  if (getRedisConfig()) {
    const raw = await redisExec<string | null>(['HGET', REDIS_USERS_KEY, username]);
    if (!raw) return null;
    try {
      return JSON.parse(raw) as DirectoryUser;
    } catch {
      return null;
    }
  }

  const store = readLocalFallbackStore();
  return store.users[username] || null;
}

export async function getDirectoryByAddress(addressRaw: string): Promise<DirectoryUser | null> {
  if (!isValidSolanaAddress(addressRaw)) return null;
  const norm = normalizeSolanaAddress(addressRaw);

  const sb = getSupabaseAdmin();
  if (sb) {
    const { data, error } = await sb
      .from('relic_users')
      .select('username, address, updated_at')
      .eq('address', norm)
      .maybeSingle();
    if (error || !data) return null;
    return {
      username: String(data.username),
      address: String(data.address),
      updatedAt: Number(data.updated_at || Date.now()),
    };
  }

  if (getRedisConfig()) {
    const username = await redisExec<string | null>(['HGET', REDIS_ADDRS_KEY, norm]);
    if (!username) return null;
    return getDirectoryUser(username);
  }

  const store = readLocalFallbackStore();
  const match = Object.values(store.users).find((u) => u.address === norm);
  return match || null;
}

export async function listDirectoryUsers(): Promise<DirectoryUser[]> {
  const sb = getSupabaseAdmin();
  if (sb) {
    const { data, error } = await sb
      .from('relic_users')
      .select('username, address, updated_at')
      .order('updated_at', { ascending: false })
      .limit(200);
    if (error || !data) return [];
    return data.map((row) => ({
      username: String(row.username),
      address: String(row.address),
      updatedAt: Number(row.updated_at || Date.now()),
    }));
  }

  if (getRedisConfig()) {
    const raw = await redisExec(['HGETALL', REDIS_USERS_KEY]);
    const pairs = parseHgetallPairs(raw);
    const list: DirectoryUser[] = [];
    for (const jsonStr of Object.values(pairs)) {
      try {
        list.push(JSON.parse(jsonStr) as DirectoryUser);
      } catch {
        // Ignore malformed entry
      }
    }
    return list;
  }

  return Object.values(readLocalFallbackStore().users);
}

export async function upsertDirectoryUser(
  usernameRaw: string,
  addressRaw: string,
  auth?: { timestamp?: number; signature?: string }
): Promise<{ ok: true; username: string; address: string } | { ok: false; status: number; error: string }> {
  const username = cleanUsername(usernameRaw);
  const addressTrimmed = String(addressRaw || '').trim();

  if (!/^[a-z0-9_]{3,18}$/.test(username)) {
    return { ok: false, status: 400, error: 'Username must be 3-18 letters, numbers, or underscores.' };
  }
  if (!isValidSolanaAddress(addressTrimmed)) {
    return { ok: false, status: 400, error: 'Invalid Solana wallet address.' };
  }

  const normalizedAddr = normalizeSolanaAddress(addressTrimmed);

  // Cryptographic ownership proof: verify wallet signature before registering or mutating a handle
  const ts = Number(auth?.timestamp || 0);
  const sig = String(auth?.signature || '').trim();
  if (!ts || !sig || Math.abs(Date.now() - ts) > AUTH_MAX_SKEW_MS) {
    return { ok: false, status: 401, error: 'Wallet signature required to register username.' };
  }
  const msg = buildRegisterAuthMessage(username, normalizedAddr, ts);
  if (!verifyAuthSignature(normalizedAddr, msg, sig)) {
    return { ok: false, status: 401, error: 'Invalid wallet authentication signature.' };
  }

  const record: DirectoryUser = {
    username,
    address: normalizedAddr,
    updatedAt: Date.now(),
  };

  const sb = getSupabaseAdmin();
  if (sb) {
    const { data: existingByName } = await sb
      .from('relic_users')
      .select('username, address')
      .eq('username', username)
      .maybeSingle();

    if (existingByName && existingByName.address !== normalizedAddr) {
      return { ok: false, status: 409, error: 'Username is already taken.' };
    }

    // Remove previous handle owned by this address if switching handles
    await sb
      .from('relic_users')
      .delete()
      .eq('address', normalizedAddr)
      .neq('username', username);

    const { error } = await sb.from('relic_users').upsert(
      {
        username,
        address: normalizedAddr,
        updated_at: record.updatedAt,
      },
      { onConflict: 'username' }
    );

    if (error) {
      return { ok: false, status: 500, error: 'Could not save username to database.' };
    }
    return { ok: true, username, address: normalizedAddr };
  }

  if (getRedisConfig()) {
    const [existingUserRaw, prevUsername] = (await redisPipeline([
      ['HGET', REDIS_USERS_KEY, username],
      ['HGET', REDIS_ADDRS_KEY, normalizedAddr],
    ])) as [string | null, string | null];

    if (existingUserRaw) {
      try {
        const existing = JSON.parse(existingUserRaw) as DirectoryUser;
        if (existing.address !== normalizedAddr) {
          return { ok: false, status: 409, error: 'Username is already taken.' };
        }
      } catch {
        // Overwrite broken entry
      }
    }

    const cmds: Array<Array<string | number>> = [];
    if (prevUsername && prevUsername !== username) {
      cmds.push(['HDEL', REDIS_USERS_KEY, prevUsername]);
    }
    cmds.push(['HSET', REDIS_USERS_KEY, username, JSON.stringify(record)]);
    cmds.push(['HSET', REDIS_ADDRS_KEY, normalizedAddr, username]);
    await redisPipeline(cmds);
    return { ok: true, username, address: normalizedAddr };
  }

  const store = readLocalFallbackStore();
  const existing = store.users[username];
  if (existing && existing.address !== normalizedAddr) {
    return { ok: false, status: 409, error: 'Username is already taken.' };
  }
  for (const [key, val] of Object.entries(store.users)) {
    if (val.address === normalizedAddr && key !== username) {
      delete store.users[key];
    }
  }
  store.users[username] = record;
  writeLocalFallbackStore(store);

  return { ok: true, username, address: normalizedAddr };
}

const RETIRED_RELIC_IDS = new Set([
  'GzeqrHgMyZAqktvSHrP3PbicQxtJEHqEL2UkJhdADGEw:1797777401224',
]);

function isRetiredRelicRecord(item: {
  id?: string;
  relicName?: string;
  relicNumber?: number;
}): boolean {
  return Boolean(
    (item.id && RETIRED_RELIC_IDS.has(item.id)) ||
      item.relicName === 'Relic#1911' ||
      item.relicNumber === 1911
  );
}

export async function listRelics(filters?: {
  receiver?: string;
  sender?: string;
}): Promise<{ relics: RelayedRelic[]; lastRelicNumber: number }> {
  const receiverNorm =
    filters?.receiver && isValidSolanaAddress(filters.receiver)
      ? normalizeSolanaAddress(filters.receiver)
      : null;
  const senderNorm =
    filters?.sender && isValidSolanaAddress(filters.sender)
      ? normalizeSolanaAddress(filters.sender)
      : null;

  const sb = getSupabaseAdmin();
  if (sb) {
    let query = sb
      .from('relic_transfers')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(60);

    if (receiverNorm) query = query.eq('receiver', receiverNorm);
    if (senderNorm) query = query.eq('sender', senderNorm);

    const [{ data: rows }, { data: maxRow }] = await Promise.all([
      query,
      sb
        .from('relic_transfers')
        .select('relic_number')
        .order('relic_number', { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]);

    return {
      relics: (rows || [])
        .map((r) => mapSupabaseRelicRow(r as Record<string, unknown>))
        .filter((r) => !isRetiredRelicRecord(r)),
      lastRelicNumber: Number(maxRow?.relic_number || 0),
    };
  }

  if (getRedisConfig()) {
    const [rawRelics, rawLastNum] = (await redisPipeline([
      ['HGETALL', REDIS_RELICS_KEY],
      ['GET', REDIS_LAST_NUM_KEY],
    ])) as [unknown, string | number | null];

    const pairs = parseHgetallPairs(rawRelics);
    let list: RelayedRelic[] = [];
    for (const jsonStr of Object.values(pairs)) {
      try {
        list.push(JSON.parse(jsonStr) as RelayedRelic);
      } catch {
        // Ignore broken item
      }
    }
    list.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    list = list.filter((r) => !isRetiredRelicRecord(r));
    if (receiverNorm) {
      list = list.filter((r) => r.receiver === receiverNorm);
    }
    if (senderNorm) {
      list = list.filter((r) => r.sender === senderNorm);
    }

    return {
      relics: list.slice(0, 60),
      lastRelicNumber: Number(rawLastNum || 0),
    };
  }

  const store = readLocalFallbackStore();
  let list = store.relics.filter((r) => !isRetiredRelicRecord(r));
  if (receiverNorm) {
    list = list.filter((r) => r.receiver === receiverNorm);
  }
  if (senderNorm) {
    list = list.filter((r) => r.sender === senderNorm);
  }
  return {
    relics: list.slice(0, 60),
    lastRelicNumber: store.lastRelicNumber,
  };
}

export async function saveRelayedRelic(
  body: Partial<RelayedRelic>
): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
  if (!body.id || !body.relicName || !body.sender || !body.receiver || !body.payload) {
    return { ok: false, status: 400, error: 'Missing required Relic fields.' };
  }
  if (!isValidSolanaAddress(body.sender) || !isValidSolanaAddress(body.receiver)) {
    return { ok: false, status: 400, error: 'Invalid Solana sender or receiver address.' };
  }

  const payload = body.payload as unknown as SolanaRelicPayload;
  const check = await verifyRelicOffline(payload, {
    minTtlSeconds: 0,
    ignoreExpiry: Boolean(payload?.durableTxBase64),
  });
  if (!check.valid) {
    return { ok: false, status: 403, error: check.reason || 'Invalid Relic signature.' };
  }

  const senderNorm = normalizeSolanaAddress(body.sender);
  const receiverNorm = normalizeSolanaAddress(body.receiver);
  if (
    normalizeSolanaAddress(payload.relic.sender) !== senderNorm ||
    normalizeSolanaAddress(payload.relic.receiver) !== receiverNorm
  ) {
    return { ok: false, status: 400, error: 'Relic metadata mismatch.' };
  }

  const expectedId = nonceKey(payload.relic.vault, payload.relic.nonce);
  const entryId = String(body.id) === payload.fingerprint ? expectedId : String(body.id);
  if (entryId !== expectedId) {
    return { ok: false, status: 400, error: 'Invalid Relic nonce identifier.' };
  }

  const num = typeof body.relicNumber === 'number' ? body.relicNumber : Date.now() % 9000;
  if (isRetiredRelicRecord({ id: entryId, relicName: body.relicName, relicNumber: num })) {
    return { ok: true };
  }
  const entry: RelayedRelic = {
    id: entryId,
    relicName: body.relicName,
    relicNumber: num,
    asset: 'SOL',
    sender: senderNorm,
    receiver: receiverNorm,
    receiverUsername: body.receiverUsername,
    amountBaseUnits: String(payload.relic.amount),
    payload: body.payload,
    status: 'pending',
    claimTx: undefined,
    createdAt: body.createdAt || Date.now(),
  };

  const sb = getSupabaseAdmin();
  if (sb) {
    const { data: existing } = await sb
      .from('relic_transfers')
      .select('id')
      .eq('id', entry.id)
      .maybeSingle();

    if (!existing) {
      const { error } = await sb.from('relic_transfers').insert({
        id: entry.id,
        relic_name: entry.relicName,
        relic_number: entry.relicNumber,
        asset: 'SOL',
        sender: entry.sender,
        receiver: entry.receiver,
        receiver_username: entry.receiverUsername || null,
        amount_base_units: entry.amountBaseUnits,
        payload: entry.payload,
        status: entry.status,
        claim_tx: null,
        created_at: entry.createdAt,
        claimed_at: null,
      });
      if (error) {
        return { ok: false, status: 500, error: 'Failed to store Relic in Supabase.' };
      }
    }
    return { ok: true };
  }

  if (getRedisConfig()) {
    const [existingRaw, rawLastNum] = (await redisPipeline([
      ['HGET', REDIS_RELICS_KEY, entry.id],
      ['GET', REDIS_LAST_NUM_KEY],
    ])) as [string | null, string | number | null];

    if (!existingRaw) {
      const cmds: Array<Array<string | number>> = [
        ['HSET', REDIS_RELICS_KEY, entry.id, JSON.stringify(entry)],
      ];
      if (num > Number(rawLastNum || 0)) {
        cmds.push(['SET', REDIS_LAST_NUM_KEY, num]);
      }
      await redisPipeline(cmds);
    }
    return { ok: true };
  }

  const store = readLocalFallbackStore();
  const exists = store.relics.some((r) => r.id === entry.id);
  if (!exists) {
    store.relics.unshift(entry);
    store.relics = store.relics.slice(0, 200);
    if (num > store.lastRelicNumber) store.lastRelicNumber = num;
    writeLocalFallbackStore(store);
  }
  return { ok: true };
}

async function getStoredRelicById(id: string): Promise<RelayedRelic | null> {
  const sb = getSupabaseAdmin();
  if (sb) {
    const { data } = await sb.from('relic_transfers').select('*').eq('id', id).maybeSingle();
    return data ? mapSupabaseRelicRow(data as Record<string, unknown>) : null;
  }

  if (getRedisConfig()) {
    const raw = await redisExec<string | null>(['HGET', REDIS_RELICS_KEY, id]);
    if (!raw) return null;
    try {
      return JSON.parse(raw) as RelayedRelic;
    } catch {
      return null;
    }
  }

  const store = readLocalFallbackStore();
  return store.relics.find((r) => r.id === id) || null;
}

async function verifyOnChainClaimTx(claimTx: string, relic: RelayedRelic): Promise<boolean> {
  try {
    const conn = getSolanaConnection(getServerSolanaRpcUrl());
    const tx = await conn.getTransaction(claimTx, {
      commitment: 'confirmed',
      maxSupportedTransactionVersion: 0,
    });
    if (!tx || tx.meta?.err) return false;
    const keys = tx.transaction.message.getAccountKeys().staticAccountKeys.map((k) => k.toBase58());
    const payload = relic.payload as unknown as SolanaRelicPayload;
    const vaultAddr = payload?.relic?.vault;
    return keys.includes(relic.receiver) && (!vaultAddr || keys.includes(vaultAddr));
  } catch {
    return false;
  }
}

export async function markRelicClaimed(
  id: string,
  claimTx?: string,
  auth?: { signer?: string; timestamp?: number; signature?: string }
): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
  if (!id) return { ok: false, status: 400, error: 'Missing Relic id.' };

  const existing = await getStoredRelicById(id);
  if (!existing) {
    return { ok: false, status: 404, error: 'Relic not found.' };
  }
  if (existing.status === 'claimed') {
    return { ok: true };
  }

  const payload = existing.payload as unknown as SolanaRelicPayload;
  const vaultAddr = payload?.relic?.vault;
  const allowedSigners = [existing.receiver, existing.sender, vaultAddr].filter(Boolean) as string[];

  let authorized = false;

  // 1. Verify signed claim proof from receiver, sender, or vault
  const ts = Number(auth?.timestamp || 0);
  const sig = String(auth?.signature || '').trim();
  const signer = auth?.signer && isValidSolanaAddress(auth.signer) ? normalizeSolanaAddress(auth.signer) : '';
  if (
    signer &&
    allowedSigners.includes(signer) &&
    ts &&
    Math.abs(Date.now() - ts) <= AUTH_MAX_SKEW_MS
  ) {
    const msg = buildClaimAuthMessage(id, claimTx || '', signer, ts);
    if (verifyAuthSignature(signer, msg, sig)) {
      authorized = true;
    }
  }

  // 2. Or verify on-chain settlement directly against Solana Helius RPC
  if (!authorized && claimTx) {
    authorized = await verifyOnChainClaimTx(claimTx, existing);
  }

  if (!authorized) {
    return { ok: false, status: 401, error: 'Unauthorized claim confirmation.' };
  }

  const claimedAt = Date.now();
  const sb = getSupabaseAdmin();
  if (sb) {
    const { error } = await sb
      .from('relic_transfers')
      .update({
        status: 'claimed',
        claim_tx: claimTx || existing.claimTx || null,
        claimed_at: claimedAt,
      })
      .eq('id', id);
    if (error) {
      return { ok: false, status: 500, error: 'Failed to update Relic in Supabase.' };
    }
    return { ok: true };
  }

  if (getRedisConfig()) {
    const updated: RelayedRelic = {
      ...existing,
      status: 'claimed',
      claimTx: claimTx || existing.claimTx,
    };
    await redisExec(['HSET', REDIS_RELICS_KEY, id, JSON.stringify(updated)]);
    return { ok: true };
  }

  const store = readLocalFallbackStore();
  const idx = store.relics.findIndex((r) => r.id === id);
  if (idx !== -1) {
    store.relics[idx] = {
      ...store.relics[idx],
      status: 'claimed',
      claimTx: claimTx || store.relics[idx].claimTx,
    };
    writeLocalFallbackStore(store);
  }
  return { ok: true };
}

export async function attachRelicDurableTx(
  id: string,
  nextPayload: Record<string, unknown>,
  auth?: { signer?: string; timestamp?: number; signature?: string }
): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
  if (!id || !nextPayload || typeof nextPayload !== 'object') {
    return { ok: false, status: 400, error: 'Missing Relic payload.' };
  }

  const existing = await getStoredRelicById(id);
  if (!existing) {
    return { ok: false, status: 404, error: 'Relic not found.' };
  }
  if (existing.status === 'claimed') {
    return { ok: true };
  }

  const oldPayload = existing.payload as unknown as SolanaRelicPayload;
  const parsed = nextPayload as unknown as SolanaRelicPayload;
  if (!parsed?.durableTxBase64) {
    return { ok: false, status: 400, error: 'Missing signed durable transaction.' };
  }

  const vaultAddr = oldPayload?.relic?.vault;
  const allowedSigners = [existing.sender, vaultAddr].filter(Boolean) as string[];
  const ts = Number(auth?.timestamp || 0);
  const sig = String(auth?.signature || '').trim();
  const signer =
    auth?.signer && isValidSolanaAddress(auth.signer) ? normalizeSolanaAddress(auth.signer) : '';

  if (
    !signer ||
    !allowedSigners.includes(signer) ||
    !ts ||
    Math.abs(Date.now() - ts) > AUTH_MAX_SKEW_MS ||
    !verifyAuthSignature(signer, buildAttachTxAuthMessage(id, signer, ts), sig)
  ) {
    return { ok: false, status: 401, error: 'Unauthorized payload update.' };
  }

  if (
    normalizeSolanaAddress(parsed?.relic?.vault || '') !== normalizeSolanaAddress(vaultAddr || '') ||
    normalizeSolanaAddress(parsed?.relic?.receiver || '') !== normalizeSolanaAddress(existing.receiver) ||
    String(parsed?.relic?.amount || '') !== String(existing.amountBaseUnits) ||
    String(parsed?.relic?.nonce || '') !== String(oldPayload?.relic?.nonce || '')
  ) {
    return { ok: false, status: 400, error: 'Updated payload does not match original Relic terms.' };
  }

  const verification = await verifyRelicOffline(parsed, {
    minTtlSeconds: 0,
    ignoreExpiry: true,
  });
  if (!verification.valid) {
    return { ok: false, status: 400, error: verification.reason || 'Invalid Relic signature.' };
  }

  const sb = getSupabaseAdmin();
  if (sb) {
    const { error } = await sb
      .from('relic_transfers')
      .update({ payload: parsed })
      .eq('id', id);
    if (error) {
      return { ok: false, status: 500, error: 'Failed to update Relic in Supabase.' };
    }
    return { ok: true };
  }

  if (getRedisConfig()) {
    const updated: RelayedRelic = {
      ...existing,
      payload: parsed as unknown as Record<string, unknown>,
    };
    await redisExec(['HSET', REDIS_RELICS_KEY, id, JSON.stringify(updated)]);
    return { ok: true };
  }

  const store = readLocalFallbackStore();
  const idx = store.relics.findIndex((r) => r.id === id);
  if (idx !== -1) {
    store.relics[idx] = {
      ...store.relics[idx],
      payload: parsed as unknown as Record<string, unknown>,
    };
    writeLocalFallbackStore(store);
  }
  return { ok: true };
}

async function persistConfirmedRelicSettlement(id: string, claimTx: string): Promise<void> {
  const claimedAt = Date.now();
  const sb = getSupabaseAdmin();
  if (sb) {
    await sb
      .from('relic_transfers')
      .update({ status: 'claimed', claim_tx: claimTx, claimed_at: claimedAt })
      .eq('id', id);
    return;
  }

  if (getRedisConfig()) {
    const raw = await redisExec<string | null>(['HGET', REDIS_RELICS_KEY, id]);
    if (raw) {
      try {
        const parsed = JSON.parse(raw) as RelayedRelic;
        parsed.status = 'claimed';
        parsed.claimTx = claimTx;
        await redisExec(['HSET', REDIS_RELICS_KEY, id, JSON.stringify(parsed)]);
      } catch {
        // Ignore parse error
      }
    }
    return;
  }

  const store = readLocalFallbackStore();
  const idx = store.relics.findIndex((r) => r.id === id);
  if (idx !== -1) {
    store.relics[idx] = { ...store.relics[idx], status: 'claimed', claimTx };
    writeLocalFallbackStore(store);
  }
}

/**
 * Reconciles pending Relics whose own embedded durable-nonce tx signature has ALREADY confirmed on-chain
 * (for example if the claimer closed the browser right after broadcast before PATCH /api/network ran).
 * Never auto-removes Relics whose own transaction has not settled on-chain.
 */
export async function reconcilePendingRelicsOnChain(relics: RelayedRelic[]): Promise<RelayedRelic[]> {
  const sigCandidates: Array<{ idx: number; relic: RelayedRelic; sig: string }> = [];
  const nonceCandidates: Array<{ idx: number; nonceAccount: string; expectedNonce: string }> = [];

  for (let i = 0; i < relics.length && sigCandidates.length < 20; i++) {
    const r = relics[i];
    if (r.status !== 'pending') continue;
    const b64 = (r.payload as unknown as SolanaRelicPayload)?.durableTxBase64;
    if (!b64) continue;
    try {
      const tx = Transaction.from(Buffer.from(b64, 'base64'));
      const rawSig = tx.signatures?.[0]?.signature;
      if (rawSig) {
        sigCandidates.push({ idx: i, relic: r, sig: bs58.encode(rawSig) });
      }
      const ix0 = tx.instructions?.[0];
      const noncePubkey = ix0?.keys?.[0]?.pubkey?.toBase58();
      if (noncePubkey && tx.recentBlockhash) {
        nonceCandidates.push({
          idx: i,
          nonceAccount: noncePubkey,
          expectedNonce: tx.recentBlockhash,
        });
      }
    } catch {
      // Skip malformed durableTxBase64
    }
  }

  if (sigCandidates.length === 0 && nonceCandidates.length === 0) return relics;

  try {
    const conn = getSolanaConnection(getServerSolanaRpcUrl());
    const [stRes, nonceStates] = await Promise.all([
      sigCandidates.length > 0
        ? conn.getSignatureStatuses(
            sigCandidates.map((c) => c.sig),
            { searchTransactionHistory: true }
          )
        : Promise.resolve(null),
      nonceCandidates.length > 0
        ? fetchVaultNoncePoolStates(
            conn,
            nonceCandidates.map((n) => n.nonceAccount)
          )
        : Promise.resolve(new Map()),
    ]);
    const values = stRes?.value || [];
    const next = [...relics];
    const updates: Array<Promise<void>> = [];

    for (let i = 0; i < sigCandidates.length; i++) {
      const st = values[i];
      if (
        st &&
        !st.err &&
        (st.confirmationStatus === 'confirmed' || st.confirmationStatus === 'finalized')
      ) {
        const { idx, relic, sig } = sigCandidates[i];
        next[idx] = { ...relic, status: 'claimed', claimTx: sig };
        updates.push(persistConfirmedRelicSettlement(relic.id, sig));
      }
    }

    for (const nc of nonceCandidates) {
      if (next[nc.idx].status === 'claimed') continue;
      const state = nonceStates.get(nc.nonceAccount);
      if (state === null || (state && state.nonce !== nc.expectedNonce)) {
        next[nc.idx] = { ...next[nc.idx], nonceSpent: true };
      }
    }

    if (updates.length > 0) {
      await Promise.allSettled(updates);
    }
    return next;
  } catch {
    return relics;
  }
}

function sanitizeActivityEvent(raw: Partial<ActivityEventRecord>): ActivityEventRecord | null {
  const eventType = String(raw.eventType || '').trim().slice(0, 64);
  if (!eventType) return null;

  const category = VALID_CATEGORIES.has(raw.category as ActivityCategory)
    ? (raw.category as ActivityCategory)
    : 'navigation';
  const status = VALID_STATUSES.has(raw.status as ActivityStatus)
    ? (raw.status as ActivityStatus)
    : 'success';

  const actorAddress =
    raw.actorAddress && isValidSolanaAddress(raw.actorAddress)
      ? normalizeSolanaAddress(raw.actorAddress)
      : undefined;
  const counterpartyAddress =
    raw.counterpartyAddress && isValidSolanaAddress(raw.counterpartyAddress)
      ? normalizeSolanaAddress(raw.counterpartyAddress)
      : undefined;

  return {
    eventType,
    category,
    actorAddress,
    actorUsername: raw.actorUsername ? cleanUsername(raw.actorUsername).slice(0, 32) : undefined,
    counterpartyAddress,
    asset: raw.asset ? String(raw.asset).slice(0, 12) : 'SOL',
    amountBaseUnits: raw.amountBaseUnits ? String(raw.amountBaseUnits).slice(0, 36) : undefined,
    txSignature: raw.txSignature ? String(raw.txSignature).slice(0, 128) : undefined,
    relicId: raw.relicId ? String(raw.relicId).slice(0, 128) : undefined,
    status,
    network: raw.network ? String(raw.network).slice(0, 32) : PROTOCOL_NETWORK,
    isOnline: typeof raw.isOnline === 'boolean' ? raw.isOnline : undefined,
    devicePlatform: raw.devicePlatform ? String(raw.devicePlatform).slice(0, 32) : undefined,
    sessionId: raw.sessionId ? String(raw.sessionId).slice(0, 64) : undefined,
    metadata:
      raw.metadata && typeof raw.metadata === 'object' && !Array.isArray(raw.metadata)
        ? raw.metadata
        : {},
    createdAt: typeof raw.createdAt === 'number' && Number.isFinite(raw.createdAt) ? raw.createdAt : Date.now(),
  };
}

export async function saveActivityBatch(
  rawEvents: Array<Partial<ActivityEventRecord>>
): Promise<{ ok: boolean; count: number }> {
  const cleaned = rawEvents
    .slice(0, 50)
    .map(sanitizeActivityEvent)
    .filter((e): e is ActivityEventRecord => Boolean(e));

  if (cleaned.length === 0) return { ok: true, count: 0 };

  const sb = getSupabaseAdmin();
  if (sb) {
    const rows = cleaned.map((ev) => ({
      event_type: ev.eventType,
      category: ev.category,
      actor_address: ev.actorAddress || null,
      actor_username: ev.actorUsername || null,
      counterparty_address: ev.counterpartyAddress || null,
      asset: ev.asset || 'SOL',
      amount_base_units: ev.amountBaseUnits || null,
      tx_signature: ev.txSignature || null,
      relic_id: ev.relicId || null,
      status: ev.status,
      network: ev.network || PROTOCOL_NETWORK,
      is_online: typeof ev.isOnline === 'boolean' ? ev.isOnline : null,
      device_platform: ev.devicePlatform || null,
      session_id: ev.sessionId || null,
      metadata: ev.metadata || {},
      created_at: ev.createdAt,
    }));
    const { error } = await sb.from('relic_activity_logs').insert(rows);
    if (!error) {
      return { ok: true, count: cleaned.length };
    }
    // If table hasn't been migrated in SQL Editor yet, fall back to local store without failing client UX
  }

  if (getRedisConfig()) {
    const cmds: Array<Array<string | number>> = cleaned.map((ev) => [
      'LPUSH',
      REDIS_ACTIVITY_KEY,
      JSON.stringify(ev),
    ]);
    cmds.push(['LTRIM', REDIS_ACTIVITY_KEY, 0, 999]);
    await redisPipeline(cmds);
    return { ok: true, count: cleaned.length };
  }

  const store = readLocalFallbackStore();
  const prev = Array.isArray(store.activities) ? store.activities : [];
  store.activities = [...cleaned.reverse(), ...prev].slice(0, 500);
  writeLocalFallbackStore(store);
  return { ok: true, count: cleaned.length };
}

export async function listActivityEvents(filters?: {
  address?: string;
  eventType?: string;
  category?: string;
  limit?: number;
}): Promise<ActivityEventRecord[]> {
  const limit = Math.max(1, Math.min(200, Number(filters?.limit || 50)));
  const addrNorm =
    filters?.address && isValidSolanaAddress(filters.address)
      ? normalizeSolanaAddress(filters.address)
      : null;

  const sb = getSupabaseAdmin();
  if (sb) {
    let query = sb
      .from('relic_activity_logs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(limit);

    if (addrNorm) query = query.eq('actor_address', addrNorm);
    if (filters?.eventType) query = query.eq('event_type', filters.eventType);
    if (filters?.category) query = query.eq('category', filters.category);

    const { data, error } = await query;
    if (!error && data) {
      return data.map((row) => ({
        id: row.id ? String(row.id) : undefined,
        eventType: String(row.event_type),
        category: String(row.category) as ActivityCategory,
        actorAddress: row.actor_address ? String(row.actor_address) : undefined,
        actorUsername: row.actor_username ? String(row.actor_username) : undefined,
        counterpartyAddress: row.counterparty_address ? String(row.counterparty_address) : undefined,
        asset: row.asset ? String(row.asset) : 'SOL',
        amountBaseUnits: row.amount_base_units ? String(row.amount_base_units) : undefined,
        txSignature: row.tx_signature ? String(row.tx_signature) : undefined,
        relicId: row.relic_id ? String(row.relic_id) : undefined,
        status: String(row.status) as ActivityStatus,
        network: row.network ? String(row.network) : PROTOCOL_NETWORK,
        isOnline: typeof row.is_online === 'boolean' ? row.is_online : undefined,
        devicePlatform: row.device_platform ? String(row.device_platform) : undefined,
        sessionId: row.session_id ? String(row.session_id) : undefined,
        metadata: (row.metadata || {}) as Record<string, unknown>,
        createdAt: Number(row.created_at || 0),
      }));
    }
  }

  if (getRedisConfig()) {
    const rawList = await redisExec<string[]>(['LRANGE', REDIS_ACTIVITY_KEY, 0, limit - 1]);
    return (rawList || [])
      .map((s) => {
        try {
          return JSON.parse(s) as ActivityEventRecord;
        } catch {
          return null;
        }
      })
      .filter((e): e is ActivityEventRecord => Boolean(e))
      .filter((e) => (!addrNorm || e.actorAddress === addrNorm) && (!filters?.eventType || e.eventType === filters.eventType));
  }

  const store = readLocalFallbackStore();
  return (store.activities || [])
    .filter((e) => (!addrNorm || e.actorAddress === addrNorm) && (!filters?.eventType || e.eventType === filters.eventType))
    .slice(0, limit);
}
