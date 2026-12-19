import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export interface DirectoryUser {
  username: string;
  address: string;
  updatedAt: number;
}

export interface RelayedRelic {
  id: string;
  relicName: string;
  relicNumber: number;
  sender: string;
  receiver: string;
  receiverUsername?: string;
  amountWei: string;
  payload: Record<string, unknown>;
  status: 'pending' | 'claimed';
  claimTx?: string;
  createdAt: number;
}

interface StoreShape {
  users: Record<string, DirectoryUser>;
  relics: RelayedRelic[];
  lastRelicNumber: number;
}

const MEMORY_GLOBAL = globalThis as typeof globalThis & { __relicServerStore?: StoreShape };

function getStorePath(): string {
  if (process.env.VERCEL) {
    return path.join(os.tmpdir(), 'relic-network-store.json');
  }
  return path.join(process.cwd(), '.relic', 'network-store.json');
}

function defaultStore(): StoreShape {
  return {
    users: {},
    relics: [],
    lastRelicNumber: 0,
  };
}

export function readServerStore(): StoreShape {
  if (MEMORY_GLOBAL.__relicServerStore) {
    return MEMORY_GLOBAL.__relicServerStore;
  }
  try {
    const file = getStorePath();
    if (fs.existsSync(file)) {
      const parsed = JSON.parse(fs.readFileSync(file, 'utf8')) as StoreShape;
      MEMORY_GLOBAL.__relicServerStore = {
        users: parsed.users || {},
        relics: Array.isArray(parsed.relics) ? parsed.relics : [],
        lastRelicNumber: typeof parsed.lastRelicNumber === 'number' ? parsed.lastRelicNumber : 0,
      };
      return MEMORY_GLOBAL.__relicServerStore;
    }
  } catch {
    // Fallback to memory store
  }
  MEMORY_GLOBAL.__relicServerStore = defaultStore();
  return MEMORY_GLOBAL.__relicServerStore;
}

export function writeServerStore(next: StoreShape): void {
  MEMORY_GLOBAL.__relicServerStore = next;
  try {
    const file = getStorePath();
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify(next, null, 2));
  } catch {
    // Safe fallback in read-only edge/serverless environments
  }
}
