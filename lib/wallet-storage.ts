import { keccak256, toBytes, toHex } from 'viem';
import {
  english,
  generateMnemonic,
  mnemonicToAccount,
  privateKeyToAccount,
  type PrivateKeyAccount,
} from 'viem/accounts';
import { DEFAULT_VAULT_ADDRESS } from '@shared/voucher.mjs';
import {
  dbClearAll,
  dbDeleteKv,
  dbGetAll,
  dbReplaceStore,
  dbSetKv,
  isIndexedDbAvailable,
  openRelicDb,
} from './local-db';

export interface WalletRecord {
  privateKey: `0x${string}`;
  mnemonic?: string;
  account: PrivateKeyAccount;
}

export interface MnemonicDraft {
  mnemonic: string;
  words: string[];
  privateKey: `0x${string}`;
  address: `0x${string}`;
  challengeIndices: [number, number];
  challengeOptions: [string[], string[]];
}

export interface VoucherPayload {
  protocol: string;
  version: string;
  chainId: number;
  vault: string;
  fingerprint: string;
  voucher: {
    sender: string;
    receiver: string;
    amount: string;
    nonce: string;
    expiry: string;
  };
  signature: `0x${string}`;
}

export interface InboxEntry {
  id: string;
  relicName: string;
  relicNumber?: number;
  payload: VoucherPayload;
  acceptedAt: number;
  status: 'pending' | 'claimed';
  claimTx?: string;
}

export interface SentEntry {
  id: string;
  relicName: string;
  relicNumber?: number;
  receiverUsername?: string;
  payload: VoucherPayload;
  status?: 'pending' | 'claimed';
  createdAt: number;
}

export interface DirectoryEntry {
  username: string;
  address: `0x${string}`;
  updatedAt: number;
}

const KEYS = {
  burnerPk: 'relic:burner_pk:v1',
  mnemonic: 'relic:mnemonic:v1',
  walletOpened: 'relic:wallet_opened:v1',
  username: 'relic:username:v1',
  relicCounter: 'relic:counter:v1',
  directory: 'relic:directory:v1',
  outbox: 'relic:outbox:v1',
  vaultAddress: 'relic:vault_address:v1',
  seenNonces: 'relic:seen_nonces:v1',
  inbox: 'relic:inbox:v1',
  sent: 'relic:sent:v1',
  pwHash: 'relic:pw_hash:v1',
  pwSalt: 'relic:pw_salt:v1',
  notifications: 'relic:notifications:v1',
  cachedBalances: 'relic:cached_balances:v1',
  balanceHistory: 'relic:balance_history:v1',
};

export interface BalanceHistoryPoint {
  time: number;
  totalEth: number;
  vaultEth: number;
}

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown): void {
  localStorage.setItem(key, JSON.stringify(value));
}

function shuffleWords(items: string[]): string[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function buildOptionsForIndex(words: string[], targetIdx: number): string[] {
  const target = words[targetIdx];
  const distractors = new Set<string>();
  const otherPhraseWords = shuffleWords(words.filter((_, i) => i !== targetIdx));
  for (const w of otherPhraseWords) {
    if (w !== target && distractors.size < 2) distractors.add(w);
  }
  while (distractors.size < 3) {
    const candidate = english[Math.floor(Math.random() * english.length)];
    if (candidate !== target) distractors.add(candidate);
  }
  return shuffleWords([target, ...distractors]);
}

export function deriveFromMnemonic(rawMnemonic: string): {
  mnemonic: string;
  privateKey: `0x${string}`;
  account: PrivateKeyAccount;
} {
  const normalized = rawMnemonic
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .join(' ');
  const words = normalized.split(' ');
  if (words.length !== 12 && words.length !== 24) {
    throw new Error('Recovery phrase must be 12 or 24 words');
  }
  for (const w of words) {
    if (!english.includes(w)) {
      throw new Error(`Unknown BIP-39 word: "${w}"`);
    }
  }
  const account = mnemonicToAccount(normalized);
  const rawKey = account.getHdKey().privateKey;
  if (!rawKey) throw new Error('Could not derive private key from mnemonic');
  const privateKey = toHex(rawKey);
  return { mnemonic: normalized, privateKey, account: privateKeyToAccount(privateKey) };
}

export function createMnemonicDraft(): MnemonicDraft {
  const mnemonic = generateMnemonic(english);
  const words = mnemonic.split(' ');
  const derived = deriveFromMnemonic(mnemonic);

  const first = Math.floor(Math.random() * 6); // 0..5
  const second = 6 + Math.floor(Math.random() * 6); // 6..11
  const challengeIndices: [number, number] = [first, second];
  const challengeOptions: [string[], string[]] = [
    buildOptionsForIndex(words, first),
    buildOptionsForIndex(words, second),
  ];

  return {
    mnemonic,
    words,
    privateKey: derived.privateKey,
    address: derived.account.address,
    challengeIndices,
    challengeOptions,
  };
}

export function commitCreatedWallet(mnemonic: string, privateKey: `0x${string}`): WalletRecord {
  localStorage.setItem(KEYS.burnerPk, privateKey);
  localStorage.setItem(KEYS.mnemonic, mnemonic);
  localStorage.setItem(KEYS.walletOpened, '1');
  void dbSetKv(KEYS.burnerPk, privateKey);
  void dbSetKv(KEYS.mnemonic, mnemonic);
  void dbSetKv(KEYS.walletOpened, '1');
  return {
    privateKey,
    mnemonic,
    account: privateKeyToAccount(privateKey),
  };
}

export function importWalletSecret(secret: string): WalletRecord {
  const trimmed = String(secret || '').trim();
  if (!trimmed) throw new Error('Enter a 12-word phrase or 0x private key');

  if (trimmed.includes(' ')) {
    const derived = deriveFromMnemonic(trimmed);
    return commitCreatedWallet(derived.mnemonic, derived.privateKey);
  }

  const normalized = (trimmed.startsWith('0x') ? trimmed : `0x${trimmed}`) as `0x${string}`;
  if (!/^0x[0-9a-fA-F]{64}$/.test(normalized)) {
    throw new Error('Enter a valid 12-word recovery phrase or 64-hex-char private key');
  }
  const account = privateKeyToAccount(normalized);
  localStorage.setItem(KEYS.burnerPk, normalized);
  localStorage.removeItem(KEYS.mnemonic);
  localStorage.setItem(KEYS.walletOpened, '1');
  void dbSetKv(KEYS.burnerPk, normalized);
  void dbDeleteKv(KEYS.mnemonic);
  void dbSetKv(KEYS.walletOpened, '1');
  return { privateKey: normalized, account };
}

export function hasWalletSetup(): boolean {
  const pk = localStorage.getItem(KEYS.burnerPk);
  const opened = localStorage.getItem(KEYS.walletOpened) === '1';
  return Boolean(opened && pk && /^0x[0-9a-fA-F]{64}$/.test(pk));
}

export function getSavedWallet(): WalletRecord | null {
  const pk = localStorage.getItem(KEYS.burnerPk);
  if (!pk || !/^0x[0-9a-fA-F]{64}$/.test(pk)) return null;
  const typedPk = pk as `0x${string}`;
  const mnemonic = localStorage.getItem(KEYS.mnemonic) || undefined;
  return { privateKey: typedPk, mnemonic, account: privateKeyToAccount(typedPk) };
}

export function lockWalletSession(): void {
  localStorage.removeItem(KEYS.walletOpened);
  void dbDeleteKv(KEYS.walletOpened);
}

export function getVaultAddress(): string {
  return localStorage.getItem(KEYS.vaultAddress) || DEFAULT_VAULT_ADDRESS;
}

export function setVaultAddress(addr: string): void {
  localStorage.setItem(KEYS.vaultAddress, addr);
  void dbSetKv(KEYS.vaultAddress, addr);
}

export function getSeenNoncesSet(): Set<string> {
  return new Set(readJson<string[]>(KEYS.seenNonces, []));
}

export function saveSeenNoncesSet(set: Set<string>): void {
  const list = [...set];
  writeJson(KEYS.seenNonces, list);
  void dbReplaceStore(
    'seen_nonces',
    list.map((key) => ({ key }))
  );
}

export function getInbox(): InboxEntry[] {
  return readJson<InboxEntry[]>(KEYS.inbox, []);
}

export function saveInbox(items: InboxEntry[]): void {
  writeJson(KEYS.inbox, items);
  void dbReplaceStore(
    'inbox',
    items.map((item, idx) => ({
      ...item,
      id: item.id || `${item.payload.fingerprint}-${item.acceptedAt}-${idx}`,
    }))
  );
}

export function getSentVouchers(): SentEntry[] {
  return readJson<SentEntry[]>(KEYS.sent, []);
}

export function allocateNextRelicName(): { relicName: string; relicNumber: number } {
  const existing = Number(localStorage.getItem(KEYS.relicCounter) || '0');
  const next = existing > 0 ? existing + 1 : 1000 + Math.floor(Math.random() * 8000);
  localStorage.setItem(KEYS.relicCounter, String(next));
  void dbSetKv(KEYS.relicCounter, String(next));
  return { relicName: `Relic#${next}`, relicNumber: next };
}

export function saveSentVoucher(
  payload: VoucherPayload,
  meta?: { relicName?: string; relicNumber?: number; receiverUsername?: string }
): SentEntry {
  const list = getSentVouchers();
  const allocated = meta?.relicName && meta?.relicNumber
    ? { relicName: meta.relicName, relicNumber: meta.relicNumber }
    : allocateNextRelicName();
  const entry: SentEntry = {
    id: `${payload.fingerprint}-${Date.now()}`,
    relicName: allocated.relicName,
    relicNumber: allocated.relicNumber,
    receiverUsername: meta?.receiverUsername,
    payload,
    status: 'pending',
    createdAt: Date.now(),
  };
  list.unshift(entry);
  const trimmed = list.slice(0, 30);
  writeJson(KEYS.sent, trimmed);
  void dbReplaceStore(
    'sent_vouchers',
    trimmed.map((item, idx) => ({
      ...item,
      id: item.id || `${item.payload.fingerprint}-${item.createdAt}-${idx}`,
    }))
  );
  return entry;
}

export function normalizeUsername(raw: string): string {
  return String(raw || '')
    .trim()
    .replace(/^@+/, '')
    .toLowerCase();
}

export function validateUsername(raw: string): string | null {
  const clean = normalizeUsername(raw);
  if (!/^[a-z0-9_]{3,18}$/.test(clean)) {
    return 'Username needs 3-18 letters, numbers, or _';
  }
  return null;
}

export function getSavedUsername(): string | null {
  const val = localStorage.getItem(KEYS.username);
  return val ? normalizeUsername(val) : null;
}

export function getLocalDirectory(): Record<string, DirectoryEntry> {
  return readJson<Record<string, DirectoryEntry>>(KEYS.directory, {});
}

export function saveLocalDirectoryEntry(username: string, address: `0x${string}`): void {
  const clean = normalizeUsername(username);
  if (!clean) return;
  const dir = getLocalDirectory();
  for (const [k, v] of Object.entries(dir)) {
    if (v.address.toLowerCase() === address.toLowerCase() && k !== clean) {
      delete dir[k];
    }
  }
  dir[clean] = { username: clean, address, updatedAt: Date.now() };
  writeJson(KEYS.directory, dir);
  void dbReplaceStore(
    'directory',
    Object.values(dir) as unknown as Record<string, unknown>[]
  );
}

export async function saveAndRegisterUsername(
  username: string,
  address: `0x${string}`
): Promise<{ ok: boolean; username: string; error?: string }> {
  const clean = normalizeUsername(username);
  const err = validateUsername(clean);
  if (err) return { ok: false, username: clean, error: err };

  const localDir = getLocalDirectory();
  const localTaken = localDir[clean];
  if (localTaken && localTaken.address.toLowerCase() !== address.toLowerCase()) {
    return { ok: false, username: clean, error: 'Username is already taken.' };
  }

  try {
    const res = await fetch('/api/network', {
      method: 'POST',
      cache: 'no-store',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'register', username: clean, address }),
    });
    if (res.status === 409) {
      return { ok: false, username: clean, error: 'Username is already taken.' };
    }
  } catch {
    // Offline-safe: still persist locally and sync when online
  }

  localStorage.setItem(KEYS.username, clean);
  void dbSetKv(KEYS.username, clean);
  saveLocalDirectoryEntry(clean, address);
  return { ok: true, username: clean };
}

export async function lookupRecipientUsername(
  query: string
): Promise<{ found: boolean; username?: string; address?: `0x${string}` }> {
  const clean = normalizeUsername(query);
  if (!clean || clean.startsWith('0x')) return { found: false };

  const localDir = getLocalDirectory();
  const localHit = localDir[clean];

  try {
    const res = await fetch(`/api/network?type=directory&q=${encodeURIComponent(clean)}`, {
      cache: 'no-store',
    });
    if (res.ok) {
      const data = (await res.json()) as {
        found?: boolean;
        username?: string;
        address?: `0x${string}`;
      };
      if (data.found && data.username && data.address) {
        saveLocalDirectoryEntry(data.username, data.address);
        return { found: true, username: data.username, address: data.address };
      }
    }
  } catch {
    // Fallback to IndexedDB/local directory when offline
  }

  if (localHit) {
    return { found: true, username: localHit.username, address: localHit.address };
  }
  return { found: false };
}

export async function syncRelicSendAndOutbox(entry: SentEntry): Promise<void> {
  const queue = readJson<SentEntry[]>(KEYS.outbox, []);
  const existsInQueue = queue.some((q) => q.id === entry.id);
  const nextQueue = existsInQueue ? queue : [entry, ...queue];
  writeJson(KEYS.outbox, nextQueue);
  void dbReplaceStore(
    'outbox',
    nextQueue.map((item) => ({ ...item })) as unknown as Record<string, unknown>[]
  );
  await flushRelicOutbox();
}

export async function flushRelicOutbox(): Promise<void> {
  const queue = readJson<SentEntry[]>(KEYS.outbox, []);
  if (queue.length === 0) return;

  const remaining: SentEntry[] = [];
  for (const item of queue) {
    try {
      const res = await fetch('/api/network', {
        method: 'POST',
        cache: 'no-store',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'send-relic',
          id: item.id,
          relicName: item.relicName,
          relicNumber: item.relicNumber,
          sender: item.payload.voucher.sender,
          receiver: item.payload.voucher.receiver,
          receiverUsername: item.receiverUsername,
          amountWei: item.payload.voucher.amount,
          payload: item.payload,
          status: item.status || 'pending',
          createdAt: item.createdAt,
        }),
      });
      if (!res.ok) remaining.push(item);
    } catch {
      remaining.push(item);
    }
  }
  writeJson(KEYS.outbox, remaining);
  void dbReplaceStore(
    'outbox',
    remaining.map((item) => ({ ...item })) as unknown as Record<string, unknown>[]
  );
}

export async function syncIncomingRelicsFromServer(
  myAddress: string
): Promise<{
  inbox: InboxEntry[];
  newlyArrived: InboxEntry[];
  storageMode?: 'redis' | 'local-file' | 'ephemeral';
}> {
  const local = getInbox();
  try {
    const res = await fetch(`/api/network?type=sync&address=${encodeURIComponent(myAddress)}`, {
      cache: 'no-store',
    });
    if (!res.ok) return { inbox: local, newlyArrived: [] };
    const data = (await res.json()) as {
      incoming?: Array<{
        id: string;
        relicName: string;
        relicNumber?: number;
        payload: VoucherPayload;
        status: 'pending' | 'claimed';
        claimTx?: string;
        createdAt: number;
      }>;
      outgoingIds?: string[];
      lastRelicNumber?: number;
      storageMode?: 'redis' | 'local-file' | 'ephemeral';
    };

    // Self-heal outgoing non-expired Relics if serverless cold start dropped them
    const remoteOutgoingSet = new Set(data.outgoingIds || []);
    const nowSec = Math.floor(Date.now() / 1000);
    const localSent = getSentVouchers();
    for (const s of localSent) {
      const id = s.id || `${s.payload.voucher.sender.toLowerCase()}:${s.payload.voucher.nonce}`;
      const exp = Number(s.payload.voucher.expiry || '0');
      if (s.status !== 'claimed' && exp > nowSec && !remoteOutgoingSet.has(id)) {
        void fetch('/api/network', {
          method: 'POST',
          cache: 'no-store',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'send-relic',
            id,
            relicName: s.relicName,
            relicNumber: s.relicNumber,
            sender: s.payload.voucher.sender,
            receiver: s.payload.voucher.receiver,
            receiverUsername: s.receiverUsername,
            amountWei: s.payload.voucher.amount,
            payload: s.payload,
            status: 'pending',
            createdAt: s.createdAt,
          }),
        }).catch(() => {});
      }
    }

    if (data.lastRelicNumber && data.lastRelicNumber > 0) {
      const curCounter = Number(localStorage.getItem(KEYS.relicCounter) || '0');
      if (data.lastRelicNumber > curCounter) {
        localStorage.setItem(KEYS.relicCounter, String(data.lastRelicNumber));
        void dbSetKv(KEYS.relicCounter, String(data.lastRelicNumber));
      }
    }

    const remote = data.incoming || [];
    const byId = new Map<string, InboxEntry>();
    for (const item of local) {
      const key = item.id || item.payload.fingerprint;
      byId.set(key, item);
    }

    const newlyArrived: InboxEntry[] = [];
    for (const r of remote) {
      const existing = byId.get(r.id) || byId.get(r.payload.fingerprint);
      if (!existing) {
        const created: InboxEntry = {
          id: r.id,
          relicName: r.relicName,
          relicNumber: r.relicNumber,
          payload: r.payload,
          acceptedAt: r.createdAt || Date.now(),
          status: r.status || 'pending',
          claimTx: r.claimTx,
        };
        byId.set(r.id, created);
        newlyArrived.push(created);
      } else if (r.status === 'claimed' && existing.status !== 'claimed') {
        byId.set(existing.id || r.id, {
          ...existing,
          status: 'claimed',
          claimTx: r.claimTx || existing.claimTx,
        });
      }
    }

    const merged = [...byId.values()].sort((a, b) => b.acceptedAt - a.acceptedAt);
    saveInbox(merged);
    return { inbox: merged, newlyArrived, storageMode: data.storageMode };
  } catch {
    return { inbox: local, newlyArrived: [] };
  }
}

export async function markServerRelicClaimed(id: string, claimTx?: string): Promise<void> {
  try {
    await fetch('/api/network', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, status: 'claimed', claimTx }),
    });
  } catch {
    // Offline-tolerant
  }
}

export interface CachedBalanceSnapshot {
  eoaWei: bigint;
  vaultWei: bigint;
  pendingText: string;
  updatedAt: number;
}

export function getBalanceHistory(): BalanceHistoryPoint[] {
  return readJson<BalanceHistoryPoint[]>(KEYS.balanceHistory, []);
}

export function recordBalancePoint(totalEth: number, vaultEth: number): BalanceHistoryPoint[] {
  const list = getBalanceHistory();
  const safeTotal = Number.isFinite(totalEth) ? Math.max(0, totalEth) : 0;
  const safeVault = Number.isFinite(vaultEth) ? Math.max(0, vaultEth) : 0;
  const now = Date.now();
  const last = list[list.length - 1];

  const changed =
    !last ||
    Math.abs(last.totalEth - safeTotal) > 1e-7 ||
    Math.abs(last.vaultEth - safeVault) > 1e-7 ||
    now - last.time >= 120_000;

  if (!changed) return list;

  const next = [...list, { time: now, totalEth: safeTotal, vaultEth: safeVault }].slice(-36);
  writeJson(KEYS.balanceHistory, next);
  void dbSetKv(KEYS.balanceHistory, JSON.stringify(next));
  return next;
}

export function saveCachedBalances(eoaWei: bigint, vaultWei: bigint, pendingText: string): void {
  const raw = JSON.stringify({
    eoaWei: eoaWei.toString(),
    vaultWei: vaultWei.toString(),
    pendingText,
    updatedAt: Date.now(),
  });
  localStorage.setItem(KEYS.cachedBalances, raw);
  void dbSetKv(KEYS.cachedBalances, raw);
  const eoaNum = Number(eoaWei) / 1e18;
  const vaultNum = Number(vaultWei) / 1e18;
  recordBalancePoint(eoaNum + vaultNum, vaultNum);
}

export function getCachedBalances(): CachedBalanceSnapshot | null {
  try {
    const raw = localStorage.getItem(KEYS.cachedBalances);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as {
      eoaWei?: string;
      vaultWei?: string;
      pendingText?: string;
      updatedAt?: number;
    };
    return {
      eoaWei: BigInt(parsed.eoaWei || '0'),
      vaultWei: BigInt(parsed.vaultWei || '0'),
      pendingText: parsed.pendingText || 'None',
      updatedAt: parsed.updatedAt || Date.now(),
    };
  } catch {
    return null;
  }
}

export interface WalletNotification {
  id: string;
  kind: 'received' | 'sent' | 'vault' | 'system';
  title: string;
  detail: string;
  time: number;
  read: boolean;
}

function makeSaltHex(): string {
  if (typeof window !== 'undefined' && window.crypto?.getRandomValues) {
    const bytes = new Uint8Array(16);
    window.crypto.getRandomValues(bytes);
    return toHex(bytes);
  }
  return `0x${Date.now().toString(16)}${Math.random().toString(16).slice(2)}`;
}

export function validatePassword(pw: string): string | null {
  if (pw.length < 8) return 'Password must be at least 8 characters.';
  return null;
}

export function hasPasswordSet(): boolean {
  const hash = localStorage.getItem(KEYS.pwHash);
  const salt = localStorage.getItem(KEYS.pwSalt);
  return Boolean(hash && salt);
}

export function setWalletPassword(pw: string): void {
  const err = validatePassword(pw);
  if (err) throw new Error(err);
  const salt = makeSaltHex();
  const hash = keccak256(toBytes(`${salt}:${pw}`));
  localStorage.setItem(KEYS.pwSalt, salt);
  localStorage.setItem(KEYS.pwHash, hash);
  void dbSetKv(KEYS.pwSalt, salt);
  void dbSetKv(KEYS.pwHash, hash);
}

export function verifyWalletPassword(pw: string): boolean {
  const salt = localStorage.getItem(KEYS.pwSalt);
  const hash = localStorage.getItem(KEYS.pwHash);
  if (!salt || !hash || !pw) return false;
  return keccak256(toBytes(`${salt}:${pw}`)) === hash;
}

export function unlockWalletWithPassword(pw: string): WalletRecord {
  if (!verifyWalletPassword(pw)) {
    throw new Error('Incorrect password. Please try again.');
  }
  const saved = getSavedWallet();
  if (!saved) {
    throw new Error('No saved wallet found on this device.');
  }
  localStorage.setItem(KEYS.walletOpened, '1');
  void dbSetKv(KEYS.walletOpened, '1');
  return saved;
}

export function resetAllWalletData(): void {
  Object.values(KEYS).forEach((key) => {
    localStorage.removeItem(key);
  });
  void dbClearAll();
}

export function getNotifications(): WalletNotification[] {
  return readJson<WalletNotification[]>(KEYS.notifications, []);
}

export function addNotification(
  entry: Omit<WalletNotification, 'id' | 'time' | 'read'>
): WalletNotification[] {
  const current = getNotifications();
  const item: WalletNotification = {
    ...entry,
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    time: Date.now(),
    read: false,
  };
  const next = [item, ...current].slice(0, 40);
  writeJson(KEYS.notifications, next);
  void dbReplaceStore('notifications', next as unknown as Record<string, unknown>[]);
  return next;
}

export function markAllNotificationsRead(): WalletNotification[] {
  const next = getNotifications().map((n) => (n.read ? n : { ...n, read: true }));
  writeJson(KEYS.notifications, next);
  void dbReplaceStore('notifications', next as unknown as Record<string, unknown>[]);
  return next;
}

export function clearNotifications(): WalletNotification[] {
  writeJson(KEYS.notifications, []);
  void dbReplaceStore('notifications', []);
  return [];
}

export async function hydrateLocalDatabase(): Promise<{
  engine: 'IndexedDB' | 'Local Cache';
  ready: boolean;
}> {
  if (!isIndexedDbAvailable()) {
    return { engine: 'Local Cache', ready: true };
  }
  const db = await openRelicDb();
  if (!db) {
    return { engine: 'Local Cache', ready: true };
  }

  try {
    const [kvRows, sentRows, inboxRows, notifRows, nonceRows, dirRows, outboxRows] = await Promise.all([
      dbGetAll<{ key: string; value: string }>('kv'),
      dbGetAll<SentEntry>('sent_vouchers'),
      dbGetAll<InboxEntry>('inbox'),
      dbGetAll<WalletNotification>('notifications'),
      dbGetAll<{ key: string }>('seen_nonces'),
      dbGetAll<DirectoryEntry>('directory'),
      dbGetAll<SentEntry>('outbox'),
    ]);

    for (const row of kvRows) {
      if (row.key && typeof row.value === 'string' && !localStorage.getItem(row.key)) {
        localStorage.setItem(row.key, row.value);
      }
    }

    // Backfill IndexedDB if localStorage already has data before DB init
    const mirrorKeys = [
      KEYS.burnerPk,
      KEYS.mnemonic,
      KEYS.walletOpened,
      KEYS.username,
      KEYS.relicCounter,
      KEYS.vaultAddress,
      KEYS.pwSalt,
      KEYS.pwHash,
      KEYS.cachedBalances,
      KEYS.balanceHistory,
    ];
    for (const k of mirrorKeys) {
      const val = localStorage.getItem(k);
      if (val && !kvRows.some((r) => r.key === k)) {
        await dbSetKv(k, val);
      }
    }

    if (dirRows.length > 0 && Object.keys(getLocalDirectory()).length === 0) {
      const dirMap: Record<string, DirectoryEntry> = {};
      for (const d of dirRows) dirMap[d.username] = d;
      writeJson(KEYS.directory, dirMap);
    }

    if (outboxRows.length > 0 && readJson<SentEntry[]>(KEYS.outbox, []).length === 0) {
      writeJson(KEYS.outbox, outboxRows);
    }

    if (sentRows.length > 0 && getSentVouchers().length === 0) {
      const clean = [...sentRows].sort((a, b) => b.createdAt - a.createdAt);
      writeJson(KEYS.sent, clean);
    } else if (getSentVouchers().length > 0 && sentRows.length === 0) {
      await dbReplaceStore(
        'sent_vouchers',
        getSentVouchers().map((item, idx) => ({
          ...item,
          id: item.id || `${item.payload.fingerprint}-${item.createdAt}-${idx}`,
        }))
      );
    }

    if (inboxRows.length > 0 && getInbox().length === 0) {
      const clean = [...inboxRows].sort((a, b) => b.acceptedAt - a.acceptedAt);
      writeJson(KEYS.inbox, clean);
    } else if (getInbox().length > 0 && inboxRows.length === 0) {
      await dbReplaceStore(
        'inbox',
        getInbox().map((item, idx) => ({
          ...item,
          id: item.id || `${item.payload.fingerprint}-${item.acceptedAt}-${idx}`,
        }))
      );
    }

    if (notifRows.length > 0 && getNotifications().length === 0) {
      const sorted = [...notifRows].sort((a, b) => b.time - a.time);
      writeJson(KEYS.notifications, sorted);
    } else if (getNotifications().length > 0 && notifRows.length === 0) {
      await dbReplaceStore(
        'notifications',
        getNotifications() as unknown as Record<string, unknown>[]
      );
    }

    if (nonceRows.length > 0 && getSeenNoncesSet().size === 0) {
      writeJson(
        KEYS.seenNonces,
        nonceRows.map((r) => r.key)
      );
    }
  } catch {
    return { engine: 'Local Cache', ready: true };
  }

  return { engine: 'IndexedDB', ready: true };
}
