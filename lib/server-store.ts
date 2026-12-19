import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { isValidSolanaAddress, normalizeSolanaAddress, type RelicAsset } from '@shared/relic.mjs';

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
}

export type StorageBackendMode = 'redis' | 'local-file' | 'ephemeral';

interface StoreShape {
  users: Record<string, DirectoryUser>;
  relics: RelayedRelic[];
  lastRelicNumber: number;
}

const MEMORY_GLOBAL = globalThis as typeof globalThis & { __relicSolanaServerStore?: StoreShape };

const REDIS_USERS_KEY = 'relic:sol:v1:users';
const REDIS_ADDRS_KEY = 'relic:sol:v1:addrs';
const REDIS_RELICS_KEY = 'relic:sol:v1:relics';
const REDIS_LAST_NUM_KEY = 'relic:sol:v1:last_num';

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
  if (getRedisConfig()) return 'redis';
  if (process.env.VERCEL) return 'ephemeral';
  return 'local-file';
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

export async function getDirectoryUser(usernameRaw: string): Promise<DirectoryUser | null> {
  const username = cleanUsername(usernameRaw);
  if (!username) return null;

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
  addressRaw: string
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
  const record: DirectoryUser = {
    username,
    address: normalizedAddr,
    updatedAt: Date.now(),
  };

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
  let list = store.relics;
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

  const asset: RelicAsset = body.asset === 'USDC' ? 'USDC' : 'SOL';
  const num = typeof body.relicNumber === 'number' ? body.relicNumber : Date.now() % 9000;
  const entry: RelayedRelic = {
    id: body.id,
    relicName: body.relicName,
    relicNumber: num,
    asset,
    sender: normalizeSolanaAddress(body.sender),
    receiver: normalizeSolanaAddress(body.receiver),
    receiverUsername: body.receiverUsername,
    amountBaseUnits: String(body.amountBaseUnits || '0'),
    payload: body.payload,
    status: body.status === 'claimed' ? 'claimed' : 'pending',
    claimTx: body.claimTx,
    createdAt: body.createdAt || Date.now(),
  };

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

export async function markRelicClaimed(id: string, claimTx?: string): Promise<void> {
  if (!id) return;

  if (getRedisConfig()) {
    const existingRaw = await redisExec<string | null>(['HGET', REDIS_RELICS_KEY, id]);
    if (existingRaw) {
      try {
        const parsed = JSON.parse(existingRaw) as RelayedRelic;
        const updated: RelayedRelic = {
          ...parsed,
          status: 'claimed',
          claimTx: claimTx || parsed.claimTx,
        };
        await redisExec(['HSET', REDIS_RELICS_KEY, id, JSON.stringify(updated)]);
      } catch {
        // Ignore parse failure
      }
    }
    return;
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
}
