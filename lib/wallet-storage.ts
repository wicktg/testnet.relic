import type { Keypair } from '@solana/web3.js';
import { pbkdf2 } from '@noble/hashes/pbkdf2.js';
import { sha256 } from '@noble/hashes/sha2.js';
import nacl from 'tweetnacl';
import bs58 from 'bs58';
import {
  type RelicAsset,
  type SolanaRelicPayload,
  buildAttachTxAuthMessage,
  buildClaimAuthMessage,
  buildRegisterAuthMessage,
  deriveWalletsFromMnemonic,
  deriveWalletsFromSecretKey,
  generateNewSolanaMnemonic,
  hashSha256Hex,
  isValidMnemonicPhrase,
  isValidSolanaAddress,
  signAuthMessage,
} from '@shared/relic.mjs';
import {
  type StoredBiometricCredential,
  enrollBiometricCredential,
  verifyBiometricCredential,
} from './biometrics';
import {
  dbClearAll,
  dbDeleteKv,
  dbGetAll,
  dbReplaceStore,
  dbSetKv,
  isIndexedDbAvailable,
  openRelicDb,
} from './local-db';

export type { RelicAsset, SolanaRelicPayload };

export interface WalletRecord {
  address: string;
  vaultAddress: string;
  secretKeyBase58: string;
  vaultSecretKeyBase58: string;
  mnemonic?: string;
  mainKeypair: Keypair;
  vaultKeypair: Keypair;
}

export interface MnemonicDraft {
  mnemonic: string;
  words: string[];
  address: string;
  vaultAddress: string;
  secretKeyBase58: string;
  vaultSecretKeyBase58: string;
  challengeIndices: [number, number];
  challengeOptions: [string[], string[]];
}

export interface InboxEntry {
  id: string;
  relicName: string;
  relicNumber?: number;
  asset: RelicAsset;
  payload: SolanaRelicPayload;
  acceptedAt: number;
  status: 'pending' | 'claimed';
  claimTx?: string;
  syncedFromServer?: boolean;
  offlineImported?: boolean;
  nonceSpent?: boolean;
}

export interface SentEntry {
  id: string;
  relicName: string;
  relicNumber: number;
  asset: RelicAsset;
  receiverUsername?: string;
  payload: SolanaRelicPayload;
  createdAt: number;
  status?: 'pending' | 'claimed';
  claimTx?: string;
  syncedToServer?: boolean;
  durableNonceAccount?: string;
}

export interface DirectoryEntry {
  username: string;
  address: string;
  updatedAt: number;
}

export interface RecentRecipientEntry {
  address: string;
  username?: string;
  lastSentAt: number;
}

export interface VaultNonceCache {
  nonceAccountAddress: string;
  durableNonceValue: string;
  updatedAt: number;
  reservedByRelicId?: string;
  usedNonceValue?: string;
}

export interface WalletTxHistoryEntry {
  id: string;
  kind: 'send' | 'lock' | 'unlock';
  title: string;
  subtitle: string;
  amount: string;
  time: number;
  status: 'done';
  txSignature?: string;
}

const RETIRED_RELIC_IDS = new Set([
  'GzeqrHgMyZAqktvSHrP3PbicQxtJEHqEL2UkJhdADGEw:1797777401224',
]);

function isRetiredRelicEntry(item: {
  id?: string;
  relicName?: string;
  relicNumber?: number;
  payload?: SolanaRelicPayload;
} | null | undefined): boolean {
  if (!item) return false;
  const derivedId =
    item.payload?.relic?.vault && item.payload?.relic?.nonce
      ? `${item.payload.relic.vault}:${item.payload.relic.nonce}`
      : '';
  return Boolean(
    (item.id && RETIRED_RELIC_IDS.has(item.id)) ||
      (derivedId && RETIRED_RELIC_IDS.has(derivedId)) ||
      item.relicName === 'Relic#1911' ||
      item.relicNumber === 1911
  );
}

const KEYS = {
  secretKey: 'relic:sol:secret_key:v2',
  mnemonic: 'relic:sol:mnemonic:v2',
  walletOpened: 'relic:sol:wallet_opened:v2',
  username: 'relic:sol:username:v2',
  relicCounter: 'relic:sol:counter:v2',
  directory: 'relic:sol:directory:v2',
  outbox: 'relic:sol:outbox:v2',
  seenNonces: 'relic:sol:seen_nonces:v2',
  inbox: 'relic:sol:inbox:v2',
  sent: 'relic:sol:sent:v2',
  txHistory: 'relic:sol:tx_history:v1',
  pwHash: 'relic:sol:pw_hash:v2',
  pwSalt: 'relic:sol:pw_salt:v2',
  bioCred: 'relic:sol:bio_cred:v4',
  bioWrapKey: 'relic:sol:bio_wrap:v4',
  vaultCipher: 'relic:sol:vault_cipher:v3',
  publicMeta: 'relic:sol:public_meta:v3',
  notifications: 'relic:sol:notifications:v2',
  cachedBalances: 'relic:sol:cached_balances:v2',
  balanceHistory: 'relic:sol:balance_history:v2',
  vaultNonce: 'relic:sol:vault_nonce:v2',
  vaultNoncePool: 'relic:sol:vault_nonce_pool:v3',
  recentRecipients: 'relic:sol:recent_recipients:v2',
};

const SESSION_KEYS = {
  secretKey: 'relic:sol:sess_sk:v3',
  mnemonic: 'relic:sol:sess_mn:v3',
  boxKey: 'relic:sol:sess_bk:v3',
};

let memoryActiveKeypairSecrets: { secretKeyBase58?: string; mnemonic?: string; boxKeyB58?: string } = {};

function deriveVaultBoxKey(pw: string, saltHex: string): Uint8Array {
  return pbkdf2(sha256, new TextEncoder().encode(pw), new TextEncoder().encode(saltHex), {
    c: 40_000,
    dkLen: 32,
  });
}

function clearPerWalletLocalCache(): void {
  const staleKeys = [
    KEYS.inbox,
    KEYS.sent,
    KEYS.txHistory,
    KEYS.outbox,
    KEYS.vaultNonce,
    KEYS.vaultNoncePool,
    KEYS.cachedBalances,
    KEYS.balanceHistory,
    KEYS.recentRecipients,
    KEYS.notifications,
  ];
  for (const k of staleKeys) {
    localStorage.removeItem(k);
    void dbDeleteKv(k);
  }
  void dbReplaceStore('inbox', []);
  void dbReplaceStore('sent_relics', []);
  void dbReplaceStore('outbox', []);
  void dbReplaceStore('notifications', []);
}

function getSessionValue(sessKey: string, lsFallbackKey?: string): string | null {
  try {
    const s = sessionStorage.getItem(sessKey);
    if (s) return s;
  } catch {
    // Ignore sessionStorage restriction
  }
  return lsFallbackKey ? localStorage.getItem(lsFallbackKey) : null;
}

function setSessionSecrets(sk: string, mnemonic?: string, boxKeyBytes?: Uint8Array): void {
  memoryActiveKeypairSecrets.secretKeyBase58 = sk;
  memoryActiveKeypairSecrets.mnemonic = mnemonic;
  if (boxKeyBytes) {
    memoryActiveKeypairSecrets.boxKeyB58 = bs58.encode(boxKeyBytes);
  }
  try {
    sessionStorage.setItem(SESSION_KEYS.secretKey, sk);
    if (mnemonic) sessionStorage.setItem(SESSION_KEYS.mnemonic, mnemonic);
    else sessionStorage.removeItem(SESSION_KEYS.mnemonic);
    if (boxKeyBytes) sessionStorage.setItem(SESSION_KEYS.boxKey, bs58.encode(boxKeyBytes));
  } catch {
    // Fallback if sessionStorage disabled
  }
}

function sealVaultWithKeyBytes(boxKeyBytes: Uint8Array): void {
  const sk = memoryActiveKeypairSecrets.secretKeyBase58 || getSessionValue(SESSION_KEYS.secretKey, KEYS.secretKey);
  if (!sk) return;
  const mnemonic =
    memoryActiveKeypairSecrets.mnemonic || getSessionValue(SESSION_KEYS.mnemonic, KEYS.mnemonic) || undefined;
  const payload = JSON.stringify({ secretKeyBase58: sk, mnemonic: mnemonic || null });
  const nonce = nacl.randomBytes(nacl.secretbox.nonceLength);
  const sealed = nacl.secretbox(new TextEncoder().encode(payload), nonce, boxKeyBytes);
  const cipherJson = JSON.stringify({
    v: 3,
    nonce: bs58.encode(nonce),
    box: bs58.encode(sealed),
  });
  localStorage.setItem(KEYS.vaultCipher, cipherJson);
  void dbSetKv(KEYS.vaultCipher, cipherJson);
  // Remove plaintext secrets from disk once sealed into cipher
  localStorage.removeItem(KEYS.secretKey);
  localStorage.removeItem(KEYS.mnemonic);
  void dbDeleteKv(KEYS.secretKey);
  void dbDeleteKv(KEYS.mnemonic);
}

export function getSavedPublicAddress(): string | null {
  try {
    const raw = localStorage.getItem(KEYS.publicMeta);
    if (raw) {
      const p = JSON.parse(raw) as { address?: string };
      if (p.address && isValidSolanaAddress(p.address)) return p.address;
    }
  } catch {
    // Ignore parse error
  }
  const active = getSavedWallet();
  return active?.address || null;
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
  const decoys = Array.from(new Set(words.filter((w) => w !== target)));
  const picks = shuffleWords(decoys).slice(0, 3);
  return shuffleWords([target, ...picks]);
}

export function createMnemonicDraft(): MnemonicDraft {
  const mnemonic = generateNewSolanaMnemonic();
  const words = mnemonic.split(' ');
  const derived = deriveWalletsFromMnemonic(mnemonic);

  const first = Math.floor(Math.random() * 6);
  const second = 6 + Math.floor(Math.random() * 6);
  const challengeIndices: [number, number] = [first, second];
  const challengeOptions: [string[], string[]] = [
    buildOptionsForIndex(words, first),
    buildOptionsForIndex(words, second),
  ];

  return {
    mnemonic,
    words,
    address: derived.address,
    vaultAddress: derived.vaultAddress,
    secretKeyBase58: derived.secretKeyBase58,
    vaultSecretKeyBase58: derived.vaultSecretKeyBase58,
    challengeIndices,
    challengeOptions,
  };
}

export function commitCreatedWallet(mnemonic: string, secretKeyBase58: string): WalletRecord {
  const derived = deriveWalletsFromMnemonic(mnemonic);
  const pubMeta = JSON.stringify({ address: derived.address, vaultAddress: derived.vaultAddress });
  localStorage.setItem(KEYS.publicMeta, pubMeta);
  localStorage.setItem(KEYS.walletOpened, '1');
  void dbSetKv(KEYS.publicMeta, pubMeta);
  void dbSetKv(KEYS.walletOpened, '1');

  setSessionSecrets(secretKeyBase58, derived.mnemonic);
  const activeBoxB58 = memoryActiveKeypairSecrets.boxKeyB58 || getSessionValue(SESSION_KEYS.boxKey);
  if (activeBoxB58) {
    sealVaultWithKeyBytes(bs58.decode(activeBoxB58));
  } else {
    localStorage.setItem(KEYS.secretKey, secretKeyBase58);
    localStorage.setItem(KEYS.mnemonic, derived.mnemonic);
  }

  return {
    address: derived.address,
    vaultAddress: derived.vaultAddress,
    secretKeyBase58: derived.secretKeyBase58,
    vaultSecretKeyBase58: derived.vaultSecretKeyBase58,
    mnemonic: derived.mnemonic,
    mainKeypair: derived.mainKeypair,
    vaultKeypair: derived.vaultKeypair,
  };
}

export function validateImportSecretInput(
  secret: string,
  mode: 'auto' | 'phrase' | 'privateKey' = 'auto'
): { address: string; vaultAddress: string; normalizedSecret: string; detectedMode: 'phrase' | 'privateKey' } {
  const trimmed = String(secret || '').trim();
  if (!trimmed) {
    throw new Error(
      mode === 'phrase'
        ? 'Enter all 12 recovery words.'
        : mode === 'privateKey'
          ? 'Enter your Solana private key.'
          : 'Enter a 12-word phrase or Solana private key.'
    );
  }

  if (mode === 'phrase') {
    if (!isValidMnemonicPhrase(trimmed)) {
      throw new Error('Enter a valid 12-word recovery phrase.');
    }
    const derived = deriveWalletsFromMnemonic(trimmed);
    return {
      address: derived.address,
      vaultAddress: derived.vaultAddress,
      normalizedSecret: derived.mnemonic,
      detectedMode: 'phrase',
    };
  }

  if (mode === 'privateKey') {
    if (trimmed.includes(' ') && !trimmed.startsWith('[')) {
      throw new Error('Enter a Solana Base58 private key.');
    }
  } else if (trimmed.includes(' ') && isValidMnemonicPhrase(trimmed)) {
    const derived = deriveWalletsFromMnemonic(trimmed);
    return {
      address: derived.address,
      vaultAddress: derived.vaultAddress,
      normalizedSecret: derived.mnemonic,
      detectedMode: 'phrase',
    };
  }

  const derived = deriveWalletsFromSecretKey(trimmed);
  return {
    address: derived.address,
    vaultAddress: derived.vaultAddress,
    normalizedSecret: derived.secretKeyBase58,
    detectedMode: 'privateKey',
  };
}

function syncUsernameForImportedAddress(address: string): void {
  const dir = getLocalDirectory();
  const matched = Object.values(dir).find((entry) => entry.address === address);
  if (matched?.username) {
    const clean = normalizeUsername(matched.username);
    localStorage.setItem(KEYS.username, clean);
    void dbSetKv(KEYS.username, clean);
  } else {
    localStorage.removeItem(KEYS.username);
    void dbDeleteKv(KEYS.username);
  }
}

export function importWalletSecret(
  secret: string,
  mode: 'auto' | 'phrase' | 'privateKey' = 'auto'
): WalletRecord {
  const trimmed = String(secret || '').trim();
  if (!trimmed) {
    throw new Error(
      mode === 'phrase'
        ? 'Enter your 12-word recovery phrase.'
        : mode === 'privateKey'
          ? 'Enter your Solana private key.'
          : 'Enter a 12-word phrase or Solana private key.'
    );
  }

  if (mode === 'phrase') {
    if (!isValidMnemonicPhrase(trimmed)) {
      throw new Error('Enter a valid 12-word recovery phrase.');
    }
    let prevAddress: string | null = null;
    try {
      const prevMeta = localStorage.getItem(KEYS.publicMeta);
      if (prevMeta) prevAddress = (JSON.parse(prevMeta) as { address?: string }).address || null;
    } catch {
      // Ignore parse error
    }
    const derived = deriveWalletsFromMnemonic(trimmed);
    if (prevAddress && prevAddress !== derived.address) {
      clearPerWalletLocalCache();
    }
    syncUsernameForImportedAddress(derived.address);
    return commitCreatedWallet(derived.mnemonic, derived.secretKeyBase58);
  }

  if (mode === 'privateKey') {
    if (trimmed.includes(' ') && !trimmed.startsWith('[')) {
      throw new Error('Enter a Solana Base58 private key.');
    }
  } else if (trimmed.includes(' ') && isValidMnemonicPhrase(trimmed)) {
    let prevAddress: string | null = null;
    try {
      const prevMeta = localStorage.getItem(KEYS.publicMeta);
      if (prevMeta) prevAddress = (JSON.parse(prevMeta) as { address?: string }).address || null;
    } catch {
      // Ignore parse error
    }
    const derived = deriveWalletsFromMnemonic(trimmed);
    if (prevAddress && prevAddress !== derived.address) {
      clearPerWalletLocalCache();
    }
    syncUsernameForImportedAddress(derived.address);
    return commitCreatedWallet(derived.mnemonic, derived.secretKeyBase58);
  }

  let prevAddress: string | null = null;
  try {
    const prevMeta = localStorage.getItem(KEYS.publicMeta);
    if (prevMeta) prevAddress = (JSON.parse(prevMeta) as { address?: string }).address || null;
  } catch {
    // Ignore parse error
  }

  const derived = deriveWalletsFromSecretKey(trimmed);
  if (prevAddress && prevAddress !== derived.address) {
    clearPerWalletLocalCache();
  }
  syncUsernameForImportedAddress(derived.address);
  const pubMeta = JSON.stringify({ address: derived.address, vaultAddress: derived.vaultAddress });
  localStorage.setItem(KEYS.publicMeta, pubMeta);
  localStorage.setItem(KEYS.walletOpened, '1');
  void dbSetKv(KEYS.publicMeta, pubMeta);
  void dbSetKv(KEYS.walletOpened, '1');

  setSessionSecrets(derived.secretKeyBase58, undefined);
  const activeBoxB58 = memoryActiveKeypairSecrets.boxKeyB58 || getSessionValue(SESSION_KEYS.boxKey);
  if (activeBoxB58) {
    sealVaultWithKeyBytes(bs58.decode(activeBoxB58));
  } else {
    localStorage.setItem(KEYS.secretKey, derived.secretKeyBase58);
    localStorage.removeItem(KEYS.mnemonic);
  }

  return {
    address: derived.address,
    vaultAddress: derived.vaultAddress,
    secretKeyBase58: derived.secretKeyBase58,
    vaultSecretKeyBase58: derived.vaultSecretKeyBase58,
    mainKeypair: derived.mainKeypair,
    vaultKeypair: derived.vaultKeypair,
  };
}

export function hasWalletSetup(): boolean {
  const sk = memoryActiveKeypairSecrets.secretKeyBase58 || getSessionValue(SESSION_KEYS.secretKey, KEYS.secretKey);
  const opened = localStorage.getItem(KEYS.walletOpened) === '1';
  if (!opened || !sk) return false;
  try {
    deriveWalletsFromSecretKey(sk);
    return true;
  } catch {
    return false;
  }
}

export function getSavedWallet(): WalletRecord | null {
  const mnemonic =
    memoryActiveKeypairSecrets.mnemonic || getSessionValue(SESSION_KEYS.mnemonic, KEYS.mnemonic) || undefined;
  const sk = memoryActiveKeypairSecrets.secretKeyBase58 || getSessionValue(SESSION_KEYS.secretKey, KEYS.secretKey);
  if (!sk) return null;
  try {
    if (mnemonic && isValidMnemonicPhrase(mnemonic)) {
      const derived = deriveWalletsFromMnemonic(mnemonic);
      return {
        address: derived.address,
        vaultAddress: derived.vaultAddress,
        secretKeyBase58: derived.secretKeyBase58,
        vaultSecretKeyBase58: derived.vaultSecretKeyBase58,
        mnemonic: derived.mnemonic,
        mainKeypair: derived.mainKeypair,
        vaultKeypair: derived.vaultKeypair,
      };
    }
    const derived = deriveWalletsFromSecretKey(sk);
    return {
      address: derived.address,
      vaultAddress: derived.vaultAddress,
      secretKeyBase58: derived.secretKeyBase58,
      vaultSecretKeyBase58: derived.vaultSecretKeyBase58,
      mainKeypair: derived.mainKeypair,
      vaultKeypair: derived.vaultKeypair,
    };
  } catch {
    return null;
  }
}

export function lockWalletSession(): void {
  memoryActiveKeypairSecrets = {};
  try {
    sessionStorage.removeItem(SESSION_KEYS.secretKey);
    sessionStorage.removeItem(SESSION_KEYS.mnemonic);
    sessionStorage.removeItem(SESSION_KEYS.boxKey);
  } catch {
    // Ignore sessionStorage error
  }
  localStorage.removeItem(KEYS.walletOpened);
  // If encrypted vault exists, wipe any plaintext remnant on lock
  if (localStorage.getItem(KEYS.vaultCipher)) {
    localStorage.removeItem(KEYS.secretKey);
    localStorage.removeItem(KEYS.mnemonic);
    void dbDeleteKv(KEYS.secretKey);
    void dbDeleteKv(KEYS.mnemonic);
  }
  void dbDeleteKv(KEYS.walletOpened);
}

export function getVaultNonceCache(): VaultNonceCache | null {
  const pool = getVaultNoncePool();
  const available = pool.find((s) => !s.reservedByRelicId && Boolean(s.durableNonceValue));
  if (available) return available;
  return pool[0] || readJson<VaultNonceCache | null>(KEYS.vaultNonce, null);
}

export function saveVaultNonceCache(cache: VaultNonceCache): void {
  writeJson(KEYS.vaultNonce, cache);
  void dbSetKv(KEYS.vaultNonce, JSON.stringify(cache));
  mergeNewVaultNonces([cache]);
}

export function getVaultNoncePool(): VaultNonceCache[] {
  const stored = readJson<VaultNonceCache[]>(KEYS.vaultNoncePool, []);
  const byAddr = new Map<string, VaultNonceCache>();
  for (const item of stored) {
    if (item?.nonceAccountAddress && isValidSolanaAddress(item.nonceAccountAddress)) {
      byAddr.set(item.nonceAccountAddress, item);
    }
  }
  const legacy = readJson<VaultNonceCache | null>(KEYS.vaultNonce, null);
  if (
    legacy?.nonceAccountAddress &&
    isValidSolanaAddress(legacy.nonceAccountAddress) &&
    !byAddr.has(legacy.nonceAccountAddress)
  ) {
    byAddr.set(legacy.nonceAccountAddress, legacy);
  }
  return [...byAddr.values()];
}

export function saveVaultNoncePool(pool: VaultNonceCache[]): void {
  const clean = pool.filter(
    (s) => s?.nonceAccountAddress && isValidSolanaAddress(s.nonceAccountAddress)
  );
  writeJson(KEYS.vaultNoncePool, clean);
  void dbSetKv(KEYS.vaultNoncePool, JSON.stringify(clean));
  const preferred =
    clean.find((s) => !s.reservedByRelicId && Boolean(s.durableNonceValue)) || clean[0] || null;
  if (preferred) {
    writeJson(KEYS.vaultNonce, preferred);
    void dbSetKv(KEYS.vaultNonce, JSON.stringify(preferred));
  } else {
    localStorage.removeItem(KEYS.vaultNonce);
    void dbDeleteKv(KEYS.vaultNonce);
  }
}

export function getAvailableNonceSlots(pool?: VaultNonceCache[]): VaultNonceCache[] {
  const list = pool || getVaultNoncePool();
  return list.filter((s) => !s.reservedByRelicId && Boolean(s.durableNonceValue));
}

export function claimAvailableNonceSlot(): VaultNonceCache | null {
  return getAvailableNonceSlots()[0] || null;
}

export function markNonceSlotReserved(
  nonceAccountAddress: string,
  relicId: string,
  usedNonceValue: string
): VaultNonceCache[] {
  const pool = getVaultNoncePool();
  const next = pool.map((slot) =>
    slot.nonceAccountAddress === nonceAccountAddress
      ? {
          ...slot,
          reservedByRelicId: relicId,
          usedNonceValue,
          updatedAt: Date.now(),
        }
      : slot
  );
  saveVaultNoncePool(next);
  return next;
}

export function mergeNewVaultNonces(
  entries: Array<{
    nonceAccountAddress: string;
    durableNonceValue: string;
    reservedByRelicId?: string;
    usedNonceValue?: string;
  }>
): VaultNonceCache[] {
  const pool = getVaultNoncePool();
  const byAddr = new Map(pool.map((s) => [s.nonceAccountAddress, s]));
  const now = Date.now();
  for (const e of entries) {
    if (!e?.nonceAccountAddress || !isValidSolanaAddress(e.nonceAccountAddress)) continue;
    const prev = byAddr.get(e.nonceAccountAddress);
    if (prev && prev.reservedByRelicId && prev.usedNonceValue === e.durableNonceValue) {
      continue;
    }
    byAddr.set(e.nonceAccountAddress, {
      nonceAccountAddress: e.nonceAccountAddress,
      durableNonceValue: e.durableNonceValue,
      updatedAt: now,
      reservedByRelicId: e.reservedByRelicId ?? (prev?.usedNonceValue === e.durableNonceValue ? prev?.reservedByRelicId : undefined),
      usedNonceValue: e.usedNonceValue ?? (prev?.usedNonceValue === e.durableNonceValue ? prev?.usedNonceValue : undefined),
    });
  }
  const next = [...byAddr.values()];
  saveVaultNoncePool(next);
  return next;
}

export function reconcileVaultNoncePoolWithChain(
  chainStates: Map<string, { nonce: string; authority: string; lamports?: bigint } | null>,
  expectedVaultAuthority: string
): VaultNonceCache[] {
  const pool = getVaultNoncePool();
  const sentById = new Map(getSentRelics().map((s) => [s.id, s]));
  const now = Date.now();
  const next: VaultNonceCache[] = [];

  for (const slot of pool) {
    const chain = chainStates.get(slot.nonceAccountAddress);
    if (chain === undefined) {
      next.push(slot);
      continue;
    }
    if (!chain || chain.authority !== expectedVaultAuthority) {
      continue;
    }
    if (slot.reservedByRelicId) {
      const linkedSent = sentById.get(slot.reservedByRelicId);
      const advanced = Boolean(slot.usedNonceValue && chain.nonce !== slot.usedNonceValue);
      const alreadyClaimed = linkedSent?.status === 'claimed';
      if (advanced || alreadyClaimed) {
        next.push({
          nonceAccountAddress: slot.nonceAccountAddress,
          durableNonceValue: chain.nonce,
          updatedAt: now,
        });
      } else {
        next.push({
          ...slot,
          durableNonceValue: chain.nonce,
          updatedAt: now,
        });
      }
      continue;
    }
    next.push({
      nonceAccountAddress: slot.nonceAccountAddress,
      durableNonceValue: chain.nonce,
      updatedAt: now,
    });
  }

  saveVaultNoncePool(next);
  return next;
}

export function getSeenNoncesSet(): Set<string> {
  return new Set(readJson<string[]>(KEYS.seenNonces, []));
}

export function saveSeenNoncesSet(set: Set<string>): void {
  const arr = [...set];
  writeJson(KEYS.seenNonces, arr);
  void dbReplaceStore(
    'seen_nonces',
    arr.map((key) => ({ key }))
  );
}

export function getInbox(): InboxEntry[] {
  return readJson<InboxEntry[]>(KEYS.inbox, []).filter((item) => !isRetiredRelicEntry(item));
}

export function saveInbox(list: InboxEntry[]): void {
  const clean = list.filter((item) => !isRetiredRelicEntry(item));
  writeJson(KEYS.inbox, clean);
  void dbReplaceStore(
    'inbox',
    clean.map((item, idx) => ({
      ...item,
      id: item.id || `${item.payload.fingerprint}-${item.acceptedAt}-${idx}`,
    }))
  );
}

export function getSentRelics(): SentEntry[] {
  return readJson<SentEntry[]>(KEYS.sent, []).filter((item) => !isRetiredRelicEntry(item));
}

export function getRecentRecipients(): RecentRecipientEntry[] {
  const stored = readJson<RecentRecipientEntry[]>(KEYS.recentRecipients, []);
  const byAddr = new Map<string, RecentRecipientEntry>();
  for (const item of stored) {
    if (item?.address && isValidSolanaAddress(item.address)) {
      byAddr.set(item.address, item);
    }
  }
  for (const s of getSentRelics()) {
    const addr = s.payload?.relic?.receiver;
    if (!addr || !isValidSolanaAddress(addr)) continue;
    const prev = byAddr.get(addr);
    if (!prev || s.createdAt > prev.lastSentAt) {
      byAddr.set(addr, {
        address: addr,
        username: s.receiverUsername || prev?.username,
        lastSentAt: s.createdAt || Date.now(),
      });
    }
  }
  return [...byAddr.values()].sort((a, b) => b.lastSentAt - a.lastSentAt).slice(0, 12);
}

export function recordRecentRecipient(address: string, username?: string): RecentRecipientEntry[] {
  if (!isValidSolanaAddress(address)) return getRecentRecipients();
  const list = getRecentRecipients().filter((r) => r.address !== address);
  const next: RecentRecipientEntry[] = [
    {
      address,
      username: username ? normalizeUsername(username) : undefined,
      lastSentAt: Date.now(),
    },
    ...list,
  ].slice(0, 12);
  writeJson(KEYS.recentRecipients, next);
  void dbSetKv(KEYS.recentRecipients, JSON.stringify(next));
  return next;
}

export function saveSentRelics(list: SentEntry[]): void {
  const trimmed = list.filter((item) => !isRetiredRelicEntry(item)).slice(0, 30);
  writeJson(KEYS.sent, trimmed);
  void dbReplaceStore(
    'sent_relics',
    trimmed.map((item, idx) => ({
      ...item,
      id: item.id || `${item.payload.fingerprint}-${item.createdAt}-${idx}`,
    }))
  );
}

export function allocateNextRelicNumber(): number {
  const raw = Number(localStorage.getItem(KEYS.relicCounter) || '0');
  const next = raw > 0 ? raw + 1 : 1000 + Math.floor(Math.random() * 8000);
  localStorage.setItem(KEYS.relicCounter, String(next));
  void dbSetKv(KEYS.relicCounter, String(next));
  return next;
}

export function saveSentRelic(
  payload: SolanaRelicPayload,
  meta?: { receiverUsername?: string; relicNumber?: number }
): SentEntry {
  const list = getSentRelics();
  const relicNumber = meta?.relicNumber ?? allocateNextRelicNumber();
  const relicName = `Relic#${relicNumber}`;
  const entry: SentEntry = {
    id: `${payload.relic.vault}:${payload.relic.nonce}`,
    relicName,
    relicNumber,
    asset: payload.asset,
    receiverUsername: meta?.receiverUsername,
    payload,
    createdAt: Date.now(),
    status: 'pending',
  };
  list.unshift(entry);
  saveSentRelics(list);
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

export function saveLocalDirectoryEntry(username: string, address: string): void {
  const clean = normalizeUsername(username);
  if (!clean || !isValidSolanaAddress(address)) return;
  const dir = getLocalDirectory();
  for (const [k, v] of Object.entries(dir)) {
    if (v.address === address && k !== clean) {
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
  address: string,
  signerKeypair?: Keypair
): Promise<{ ok: boolean; username: string; error?: string }> {
  const clean = normalizeUsername(username);
  const err = validateUsername(clean);
  if (err) return { ok: false, username: clean, error: err };

  const localDir = getLocalDirectory();
  const localTaken = localDir[clean];
  if (localTaken && localTaken.address !== address) {
    return { ok: false, username: clean, error: 'Username is already taken.' };
  }

  const kp = signerKeypair || getSavedWallet()?.mainKeypair;
  const authTimestamp = Date.now();
  const authSignature = kp
    ? signAuthMessage(kp, buildRegisterAuthMessage(clean, address, authTimestamp))
    : '';

  try {
    const res = await fetch('/api/network', {
      method: 'POST',
      cache: 'no-store',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'register',
        username: clean,
        address,
        authTimestamp,
        authSignature,
      }),
    });
    if (res.status === 409) {
      return { ok: false, username: clean, error: 'Username is already taken.' };
    }
    if (res.status === 401) {
      return { ok: false, username: clean, error: 'Wallet verification failed.' };
    }
  } catch {
    // Offline-safe
  }

  localStorage.setItem(KEYS.username, clean);
  void dbSetKv(KEYS.username, clean);
  saveLocalDirectoryEntry(clean, address);
  return { ok: true, username: clean };
}

export async function restoreUsernameForAddress(address: string): Promise<string | null> {
  if (!isValidSolanaAddress(address)) return null;
  const dir = getLocalDirectory();
  const localMatch = Object.values(dir).find((e) => e.address === address);
  if (localMatch?.username) {
    const clean = normalizeUsername(localMatch.username);
    localStorage.setItem(KEYS.username, clean);
    void dbSetKv(KEYS.username, clean);
    return clean;
  }
  try {
    const res = await fetch(`/api/directory?address=${encodeURIComponent(address)}`, {
      cache: 'no-store',
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { found?: boolean; username?: string };
    if (data.found && data.username) {
      const clean = normalizeUsername(data.username);
      localStorage.setItem(KEYS.username, clean);
      void dbSetKv(KEYS.username, clean);
      saveLocalDirectoryEntry(clean, address);
      return clean;
    }
  } catch {
    // Offline-safe
  }
  return null;
}

export async function lookupRecipientUsername(
  query: string
): Promise<{ found: boolean; username?: string; address?: string }> {
  const clean = normalizeUsername(query);
  if (!clean || isValidSolanaAddress(query.trim())) return { found: false };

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
        address?: string;
      };
      if (data.found && data.username && data.address && isValidSolanaAddress(data.address)) {
        saveLocalDirectoryEntry(data.username, data.address);
        return { found: true, username: data.username, address: data.address };
      }
    }
  } catch {
    // Offline fallback
  }

  if (localHit && isValidSolanaAddress(localHit.address)) {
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
  const rawQueue = readJson<SentEntry[]>(KEYS.outbox, []);
  const queue = rawQueue.filter((item) => !isRetiredRelicEntry(item));
  if (queue.length !== rawQueue.length) {
    writeJson(KEYS.outbox, queue);
    void dbReplaceStore(
      'outbox',
      queue.map((item) => ({ ...item })) as unknown as Record<string, unknown>[]
    );
  }
  if (queue.length === 0) return;

  const remaining: SentEntry[] = [];
  const syncedIds = new Set<string>();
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
          asset: item.asset,
          sender: item.payload.relic.sender,
          receiver: item.payload.relic.receiver,
          receiverUsername: item.receiverUsername,
          amountBaseUnits: item.payload.relic.amount,
          payload: item.payload,
          status: item.status || 'pending',
          createdAt: item.createdAt,
        }),
      });
      if (!res.ok) {
        remaining.push(item);
      } else {
        syncedIds.add(item.id);
      }
    } catch {
      remaining.push(item);
    }
  }
  if (syncedIds.size > 0) {
    const sentList = getSentRelics();
    let changed = false;
    const nextSent = sentList.map((s) => {
      if (syncedIds.has(s.id) && !s.syncedToServer) {
        changed = true;
        return { ...s, syncedToServer: true };
      }
      return s;
    });
    if (changed) {
      saveSentRelics(nextSent);
    }
  }
  writeJson(KEYS.outbox, remaining);
  void dbReplaceStore(
    'outbox',
    remaining.map((item) => ({ ...item })) as unknown as Record<string, unknown>[]
  );
}

export async function attachDurableTxToSentRelic(
  relicId: string,
  payload: SolanaRelicPayload,
  signerKeypair?: Keypair
): Promise<boolean> {
  const kp = signerKeypair || getSavedWallet()?.mainKeypair;
  if (!kp) return false;
  const authTimestamp = Date.now();
  const signer = kp.publicKey.toBase58();
  const authSignature = signAuthMessage(
    kp,
    buildAttachTxAuthMessage(relicId, signer, authTimestamp)
  );
  try {
    const res = await fetch('/api/network', {
      method: 'PATCH',
      cache: 'no-store',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'attach-tx',
        id: relicId,
        payload,
        signer,
        authTimestamp,
        authSignature,
      }),
    });
    if (!res.ok) return false;
    const nextSent = getSentRelics().map((s) =>
      s.id === relicId ? { ...s, payload, syncedToServer: true } : s
    );
    saveSentRelics(nextSent);
    return true;
  } catch {
    return false;
  }
}

export async function syncIncomingRelicsFromServer(
  myAddress: string,
  myVaultAddress?: string
): Promise<{
  inbox: InboxEntry[];
  sent: SentEntry[];
  newlyArrived: InboxEntry[];
  newlyClaimedSent: SentEntry[];
  storageMode?: 'redis' | 'local-file' | 'ephemeral';
}> {
  const allowedTargets = new Set(
    [myAddress, myVaultAddress].filter((a): a is string => Boolean(a))
  );
  const localRaw = getInbox();
  const local = localRaw.filter((item) => {
    const rec = item.payload?.relic?.receiver;
    return Boolean(rec && allowedTargets.has(rec));
  });
  const localSent = getSentRelics().filter(
    (s) => !s.payload?.relic?.sender || s.payload.relic.sender === myAddress
  );
  try {
    const qs = new URLSearchParams({ type: 'sync', address: myAddress });
    if (myVaultAddress && myVaultAddress !== myAddress) {
      qs.set('vault', myVaultAddress);
    }
    const res = await fetch(`/api/network?${qs.toString()}`, {
      cache: 'no-store',
    });
    if (!res.ok) return { inbox: local, sent: localSent, newlyArrived: [], newlyClaimedSent: [] };
    const data = (await res.json()) as {
      incoming?: Array<{
        id: string;
        relicName: string;
        relicNumber?: number;
        asset?: RelicAsset;
        payload: SolanaRelicPayload;
        status: 'pending' | 'claimed';
        claimTx?: string;
        createdAt: number;
        nonceSpent?: boolean;
      }>;
      outgoingIds?: string[];
      outgoing?: Array<{
        id: string;
        relicName: string;
        relicNumber?: number;
        asset?: RelicAsset;
        receiverUsername?: string;
        payload: SolanaRelicPayload;
        status: 'pending' | 'claimed';
        claimTx?: string;
        createdAt: number;
        nonceSpent?: boolean;
      }>;
      lastRelicNumber?: number;
      storageMode?: 'redis' | 'local-file' | 'ephemeral';
    };

    const remoteOutgoing = data.outgoing || [];
    const remoteOutgoingMap = new Map<string, (typeof remoteOutgoing)[number]>();
    for (const ro of remoteOutgoing) {
      if (ro.id) remoteOutgoingMap.set(ro.id, ro);
      if (ro.payload?.fingerprint) remoteOutgoingMap.set(ro.payload.fingerprint, ro);
      if (ro.payload?.relic?.vault && ro.payload?.relic?.nonce) {
        remoteOutgoingMap.set(`${ro.payload.relic.vault}:${ro.payload.relic.nonce}`, ro);
      }
    }

    const remoteOutgoingSet = new Set(data.outgoingIds || []);
    const nowSec = Math.floor(Date.now() / 1000);
    const updatedSentMap = new Map<string, SentEntry>();
    const newlyClaimedSent: SentEntry[] = [];
    let sentChanged = false;

    const outboxIds = new Set(readJson<SentEntry[]>(KEYS.outbox, []).map((q) => q.id));
    for (const s of localSent) {
      if (isRetiredRelicEntry(s)) {
        sentChanged = true;
        continue;
      }
      const id = s.id || `${s.payload.relic.vault}:${s.payload.relic.nonce}`;
      const fp = s.payload?.fingerprint || '';
      const remoteMatch = remoteOutgoingMap.get(id) || (fp ? remoteOutgoingMap.get(fp) : undefined);

      if (remoteMatch) {
        const nextClaimed = remoteMatch.status === 'claimed' && s.status !== 'claimed';
        const nextPayload =
          !s.payload?.durableTxBase64 && remoteMatch.payload?.durableTxBase64
            ? remoteMatch.payload
            : s.payload;
        const needsSyncFlag = !s.syncedToServer;
        if (nextClaimed || nextPayload !== s.payload || needsSyncFlag) {
          const updatedEntry: SentEntry = {
            ...s,
            payload: nextPayload,
            status: remoteMatch.status === 'claimed' ? 'claimed' : s.status || 'pending',
            claimTx: remoteMatch.claimTx || s.claimTx,
            syncedToServer: true,
          };
          updatedSentMap.set(id, updatedEntry);
          if (nextClaimed) newlyClaimedSent.push(updatedEntry);
          sentChanged = true;
        } else {
          updatedSentMap.set(id, s);
        }
      } else {
        const exp = Number(s.payload.relic.expiry || '0');
        const onServerList = remoteOutgoingSet.has(id);
        const queuedInOutbox = outboxIds.has(id);
        if (onServerList && !s.syncedToServer) {
          updatedSentMap.set(id, { ...s, syncedToServer: true });
          sentChanged = true;
        } else if (
          data.storageMode !== 'ephemeral' &&
          s.status !== 'claimed' &&
          (s.syncedToServer || !queuedInOutbox)
        ) {
          // Prune locally if removed/cleared from authoritative backend and not waiting in offline outbox
          sentChanged = true;
        } else {
          updatedSentMap.set(id, s);
          if (queuedInOutbox && s.status !== 'claimed' && exp > nowSec && !onServerList) {
            void fetch('/api/network', {
              method: 'POST',
              cache: 'no-store',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                action: 'send-relic',
                id,
                relicName: s.relicName,
                relicNumber: s.relicNumber,
                asset: s.asset,
                sender: s.payload.relic.sender,
                receiver: s.payload.relic.receiver,
                receiverUsername: s.receiverUsername,
                amountBaseUnits: s.payload.relic.amount,
                payload: s.payload,
                status: 'pending',
                createdAt: s.createdAt,
              }),
            }).catch(() => {});
          }
        }
      }
    }

    for (const ro of remoteOutgoing) {
      if (!ro.payload?.relic || isRetiredRelicEntry(ro)) continue;
      const key =
        ro.payload.relic.vault && ro.payload.relic.nonce
          ? `${ro.payload.relic.vault}:${ro.payload.relic.nonce}`
          : ro.id;
      const fp = ro.payload.fingerprint;
      const existsLocally =
        updatedSentMap.has(key) ||
        updatedSentMap.has(ro.id) ||
        (fp && [...updatedSentMap.values()].some((v) => v.payload?.fingerprint === fp));
      if (!existsLocally) {
        updatedSentMap.set(ro.id || key, {
          id: ro.id || key,
          relicName: ro.relicName,
          relicNumber: ro.relicNumber || 1000,
          asset: ro.asset || ro.payload.asset || 'SOL',
          receiverUsername: ro.receiverUsername,
          payload: ro.payload,
          createdAt: ro.createdAt || Date.now(),
          status: ro.status || 'pending',
          claimTx: ro.claimTx,
          syncedToServer: true,
        });
        sentChanged = true;
      }
    }

    const mergedSent = [...updatedSentMap.values()].sort((a, b) => b.createdAt - a.createdAt);
    if (sentChanged) {
      saveSentRelics(mergedSent);
    }

    if (data.lastRelicNumber && data.lastRelicNumber > 0) {
      const curCounter = Number(localStorage.getItem(KEYS.relicCounter) || '0');
      if (data.lastRelicNumber > curCounter) {
        localStorage.setItem(KEYS.relicCounter, String(data.lastRelicNumber));
        void dbSetKv(KEYS.relicCounter, String(data.lastRelicNumber));
      }
    }

    const remote = (data.incoming || []).filter((r) => !isRetiredRelicEntry(r));
    const remoteById = new Map(remote.map((r) => [r.id, r]));
    const remoteByFp = new Map(
      remote.filter((r) => r.payload?.fingerprint).map((r) => [r.payload.fingerprint, r])
    );
    const authoritative = data.storageMode !== 'ephemeral';
    const byId = new Map<string, InboxEntry>();

    for (const item of local) {
      const key = item.id || item.payload.fingerprint;
      const onRemote =
        remoteById.has(item.id) || (item.payload?.fingerprint && remoteByFp.has(item.payload.fingerprint));
      if (
        authoritative &&
        item.status !== 'claimed' &&
        !onRemote &&
        !item.offlineImported
      ) {
        continue;
      }
      byId.set(key, item);
    }

    const newlyArrived: InboxEntry[] = [];
    for (const r of remote) {
      if (!r.payload?.relic) continue;
      const existing = byId.get(r.id) || byId.get(r.payload.fingerprint);
      if (!existing) {
        const created: InboxEntry = {
          id: r.id,
          relicName: r.relicName,
          relicNumber: r.relicNumber,
          asset: r.asset || r.payload.asset || 'SOL',
          payload: r.payload,
          acceptedAt: r.createdAt || Date.now(),
          status: r.status || 'pending',
          claimTx: r.claimTx,
          syncedFromServer: true,
          nonceSpent: Boolean(r.nonceSpent),
        };
        byId.set(r.id, created);
        newlyArrived.push(created);
      } else {
        const updatedPayload =
          !existing.payload?.durableTxBase64 && r.payload?.durableTxBase64
            ? r.payload
            : existing.payload;
        if (
          (r.status === 'claimed' && existing.status !== 'claimed') ||
          updatedPayload !== existing.payload ||
          !existing.syncedFromServer ||
          Boolean(r.nonceSpent) !== Boolean(existing.nonceSpent)
        ) {
          byId.set(existing.id || r.id, {
            ...existing,
            payload: updatedPayload,
            status: r.status === 'claimed' ? 'claimed' : existing.status,
            claimTx: r.claimTx || existing.claimTx,
            syncedFromServer: true,
            nonceSpent: Boolean(r.nonceSpent),
          });
        }
      }
    }

    const merged = [...byId.values()].sort((a, b) => b.acceptedAt - a.acceptedAt);
    saveInbox(merged);
    return {
      inbox: merged,
      sent: mergedSent,
      newlyArrived,
      newlyClaimedSent,
      storageMode: data.storageMode,
    };
  } catch {
    return { inbox: local, sent: localSent, newlyArrived: [], newlyClaimedSent: [] };
  }
}

export async function markServerRelicClaimed(
  id: string,
  claimTx?: string,
  signerKeypair?: Keypair
): Promise<void> {
  try {
    const kp = signerKeypair || getSavedWallet()?.mainKeypair;
    const authTimestamp = Date.now();
    const signer = kp ? kp.publicKey.toBase58() : '';
    const authSignature = kp
      ? signAuthMessage(kp, buildClaimAuthMessage(id, claimTx || '', signer, authTimestamp))
      : '';

    await fetch('/api/network', {
      method: 'PATCH',
      cache: 'no-store',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id,
        status: 'claimed',
        claimTx,
        signer,
        authTimestamp,
        authSignature,
      }),
    });
  } catch {
    // Offline-tolerant
  }
}

export interface CachedBalanceSnapshot {
  mainSolLamports: bigint;
  vaultSolLamports: bigint;
  updatedAt: number;
}

export interface BalanceHistoryPoint {
  time: number;
  totalSol: number;
  vaultSol: number;
}

export function getBalanceHistory(): BalanceHistoryPoint[] {
  return readJson<BalanceHistoryPoint[]>(KEYS.balanceHistory, []);
}

export function recordBalancePoint(
  totalSol: number,
  vaultSol: number
): BalanceHistoryPoint[] {
  const list = getBalanceHistory();
  const sTotSol = Number.isFinite(totalSol) ? Math.max(0, totalSol) : 0;
  const sValSol = Number.isFinite(vaultSol) ? Math.max(0, vaultSol) : 0;
  const now = Date.now();
  const last = list[list.length - 1];

  const changed =
    !last ||
    Math.abs(last.totalSol - sTotSol) > 1e-7 ||
    Math.abs(last.vaultSol - sValSol) > 1e-7 ||
    now - last.time >= 120_000;

  if (!changed) return list;

  const next = [
    ...list,
    { time: now, totalSol: sTotSol, vaultSol: sValSol },
  ].slice(-36);
  writeJson(KEYS.balanceHistory, next);
  void dbSetKv(KEYS.balanceHistory, JSON.stringify(next));
  return next;
}

export function saveCachedBalances(snap: Omit<CachedBalanceSnapshot, 'updatedAt'>): void {
  const raw = JSON.stringify({
    mainSolLamports: snap.mainSolLamports.toString(),
    vaultSolLamports: snap.vaultSolLamports.toString(),
    updatedAt: Date.now(),
  });
  localStorage.setItem(KEYS.cachedBalances, raw);
  void dbSetKv(KEYS.cachedBalances, raw);

  recordBalancePoint(
    Number(snap.mainSolLamports + snap.vaultSolLamports) / 1e9,
    Number(snap.vaultSolLamports) / 1e9
  );
}

export function getCachedBalances(): CachedBalanceSnapshot | null {
  try {
    const raw = localStorage.getItem(KEYS.cachedBalances);
    if (!raw) return null;
    const p = JSON.parse(raw) as Record<string, string | number | undefined>;
    return {
      mainSolLamports: BigInt(p.mainSolLamports || '0'),
      vaultSolLamports: BigInt(p.vaultSolLamports || '0'),
      updatedAt: Number(p.updatedAt || Date.now()),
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
    return Array.from(bytes)
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  return `${Date.now().toString(16)}${Math.random().toString(16).slice(2)}`;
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
  const boxKeyBytes = deriveVaultBoxKey(pw, salt);
  const hash = hashSha256Hex(`${salt}:${bs58.encode(boxKeyBytes)}`);
  localStorage.setItem(KEYS.pwSalt, salt);
  localStorage.setItem(KEYS.pwHash, hash);
  void dbSetKv(KEYS.pwSalt, salt);
  void dbSetKv(KEYS.pwHash, hash);

  memoryActiveKeypairSecrets.boxKeyB58 = bs58.encode(boxKeyBytes);
  try {
    sessionStorage.setItem(SESSION_KEYS.boxKey, memoryActiveKeypairSecrets.boxKeyB58);
  } catch {
    // Ignore sessionStorage error
  }
  sealVaultWithKeyBytes(boxKeyBytes);
}

export function verifyWalletPassword(pw: string): boolean {
  const salt = localStorage.getItem(KEYS.pwSalt);
  const hash = localStorage.getItem(KEYS.pwHash);
  if (!salt || !hash || !pw) return false;
  // Support PBKDF2-backed hashes (current) and legacy SHA-256 salted hashes seamlessly
  if (hashSha256Hex(`${salt}:${pw}`) === hash) return true;
  const boxKeyBytes = deriveVaultBoxKey(pw, salt);
  return hashSha256Hex(`${salt}:${bs58.encode(boxKeyBytes)}`) === hash;
}

export function unlockWalletWithPassword(pw: string): WalletRecord {
  if (!verifyWalletPassword(pw)) {
    throw new Error('Incorrect password. Please try again.');
  }

  const salt = localStorage.getItem(KEYS.pwSalt) || '';
  const boxKeyBytes = deriveVaultBoxKey(pw, salt);

  // Decrypt sealed cipher if present
  const cipherRaw = localStorage.getItem(KEYS.vaultCipher);
  if (cipherRaw) {
    try {
      const parsed = JSON.parse(cipherRaw) as { nonce: string; box: string };
      const openedBytes = nacl.secretbox.open(
        bs58.decode(parsed.box),
        bs58.decode(parsed.nonce),
        boxKeyBytes
      );
      if (openedBytes) {
        const secrets = JSON.parse(new TextDecoder().decode(openedBytes)) as {
          secretKeyBase58: string;
          mnemonic?: string | null;
        };
        setSessionSecrets(secrets.secretKeyBase58, secrets.mnemonic || undefined, boxKeyBytes);
      }
    } catch {
      // Fallback to migration if legacy key still stored
    }
  } else {
    // Migrate legacy plaintext storage into encrypted cipher seamlessly on unlock
    const legacySk = localStorage.getItem(KEYS.secretKey);
    const legacyMn = localStorage.getItem(KEYS.mnemonic) || undefined;
    if (legacySk) {
      setSessionSecrets(legacySk, legacyMn, boxKeyBytes);
      sealVaultWithKeyBytes(boxKeyBytes);
    }
  }

  const saved = getSavedWallet();
  if (!saved) {
    throw new Error('No saved wallet found on this device.');
  }
  localStorage.setItem(KEYS.walletOpened, '1');
  void dbSetKv(KEYS.walletOpened, '1');
  return saved;
}

export function getStoredBiometricCredential(): StoredBiometricCredential | null {
  try {
    const raw = localStorage.getItem(KEYS.bioCred);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredBiometricCredential;
    if (!parsed?.credentialId) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function hasBiometricSet(): boolean {
  return Boolean(getStoredBiometricCredential() && localStorage.getItem(KEYS.bioWrapKey));
}

export function hasLegacyPasswordOnly(): boolean {
  return hasPasswordSet() && !hasBiometricSet();
}

export async function enrollWalletBiometric(
  userLabel: string,
  address: string
): Promise<StoredBiometricCredential> {
  const cred = await enrollBiometricCredential(userLabel, address);
  const boxKeyBytes = nacl.randomBytes(32);
  const boxKeyB58 = bs58.encode(boxKeyBytes);
  const credJson = JSON.stringify(cred);

  localStorage.setItem(KEYS.bioCred, credJson);
  localStorage.setItem(KEYS.bioWrapKey, boxKeyB58);
  void dbSetKv(KEYS.bioCred, credJson);
  void dbSetKv(KEYS.bioWrapKey, boxKeyB58);

  memoryActiveKeypairSecrets.boxKeyB58 = boxKeyB58;
  try {
    sessionStorage.setItem(SESSION_KEYS.boxKey, boxKeyB58);
  } catch {
    // Ignore sessionStorage error
  }
  sealVaultWithKeyBytes(boxKeyBytes);

  // Clear legacy password records once biometric vault sealing is active
  localStorage.removeItem(KEYS.pwHash);
  localStorage.removeItem(KEYS.pwSalt);
  void dbDeleteKv(KEYS.pwHash);
  void dbDeleteKv(KEYS.pwSalt);

  return cred;
}

export async function verifyWalletBiometric(): Promise<boolean> {
  const stored = getStoredBiometricCredential();
  if (!stored) {
    throw new Error('Fingerprint not set up yet.');
  }
  return verifyBiometricCredential(stored);
}

export async function unlockWalletWithBiometric(): Promise<WalletRecord> {
  await verifyWalletBiometric();

  const boxKeyB58 = localStorage.getItem(KEYS.bioWrapKey);
  if (!boxKeyB58) {
    throw new Error('Fingerprint key missing. Re-import wallet.');
  }
  const boxKeyBytes = bs58.decode(boxKeyB58);

  const cipherRaw = localStorage.getItem(KEYS.vaultCipher);
  if (cipherRaw) {
    try {
      const parsed = JSON.parse(cipherRaw) as { nonce: string; box: string };
      const openedBytes = nacl.secretbox.open(
        bs58.decode(parsed.box),
        bs58.decode(parsed.nonce),
        boxKeyBytes
      );
      if (openedBytes) {
        const secrets = JSON.parse(new TextDecoder().decode(openedBytes)) as {
          secretKeyBase58: string;
          mnemonic?: string | null;
        };
        setSessionSecrets(secrets.secretKeyBase58, secrets.mnemonic || undefined, boxKeyBytes);
      }
    } catch {
      // Fallback below
    }
  } else {
    const legacySk = localStorage.getItem(KEYS.secretKey);
    const legacyMn = localStorage.getItem(KEYS.mnemonic) || undefined;
    if (legacySk) {
      setSessionSecrets(legacySk, legacyMn, boxKeyBytes);
      sealVaultWithKeyBytes(boxKeyBytes);
    }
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
  memoryActiveKeypairSecrets = {};
  try {
    sessionStorage.removeItem(SESSION_KEYS.secretKey);
    sessionStorage.removeItem(SESSION_KEYS.mnemonic);
    sessionStorage.removeItem(SESSION_KEYS.boxKey);
  } catch {
    // Ignore sessionStorage error
  }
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
  const list = getNotifications();
  const item: WalletNotification = {
    ...entry,
    id: `${Date.now()}-${Math.random().toString(16).slice(2, 7)}`,
    time: Date.now(),
    read: false,
  };
  const next = [item, ...list].slice(0, 40);
  writeJson(KEYS.notifications, next);
  void dbReplaceStore('notifications', next as unknown as Record<string, unknown>[]);
  return next;
}

export function markAllNotificationsRead(): WalletNotification[] {
  const next = getNotifications().map((n) => ({ ...n, read: true }));
  writeJson(KEYS.notifications, next);
  void dbReplaceStore('notifications', next as unknown as Record<string, unknown>[]);
  return next;
}

export function clearNotifications(): WalletNotification[] {
  writeJson(KEYS.notifications, []);
  void dbReplaceStore('notifications', []);
  return [];
}

export function getTxHistory(): WalletTxHistoryEntry[] {
  return readJson<WalletTxHistoryEntry[]>(KEYS.txHistory, []);
}

export function recordTxHistoryEntry(
  entry: Omit<WalletTxHistoryEntry, 'id' | 'time' | 'status'>
): WalletTxHistoryEntry[] {
  const list = getTxHistory();
  const item: WalletTxHistoryEntry = {
    ...entry,
    id: `tx-${Date.now()}-${Math.random().toString(16).slice(2, 7)}`,
    time: Date.now(),
    status: 'done',
  };
  const next = [item, ...list].slice(0, 40);
  writeJson(KEYS.txHistory, next);
  void dbSetKv(KEYS.txHistory, JSON.stringify(next));
  return next;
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
      dbGetAll<SentEntry>('sent_relics'),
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

    const mirrorKeys = [
      KEYS.secretKey,
      KEYS.mnemonic,
      KEYS.vaultCipher,
      KEYS.publicMeta,
      KEYS.walletOpened,
      KEYS.username,
      KEYS.relicCounter,
      KEYS.pwSalt,
      KEYS.pwHash,
      KEYS.bioCred,
      KEYS.bioWrapKey,
      KEYS.cachedBalances,
      KEYS.balanceHistory,
      KEYS.vaultNonce,
      KEYS.vaultNoncePool,
      KEYS.recentRecipients,
      KEYS.txHistory,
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

    if (sentRows.length > 0 && getSentRelics().length === 0) {
      const clean = [...sentRows].sort((a, b) => b.createdAt - a.createdAt);
      writeJson(KEYS.sent, clean);
    } else if (getSentRelics().length > 0 && sentRows.length === 0) {
      await dbReplaceStore(
        'sent_relics',
        getSentRelics().map((item, idx) => ({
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
