import { generateMnemonic, mnemonicToSeedSync, validateMnemonic } from '@scure/bip39';
import { wordlist } from '@scure/bip39/wordlists/english.js';
import { hmac } from '@noble/hashes/hmac.js';
import { sha256, sha512 } from '@noble/hashes/sha2.js';
import {
  ComputeBudgetProgram,
  Connection,
  Keypair,
  LAMPORTS_PER_SOL,
  NONCE_ACCOUNT_LENGTH,
  NonceAccount,
  PublicKey,
  SystemProgram,
  Transaction,
} from '@solana/web3.js';

export const RELIC_COMPUTE_UNIT_LIMIT = 1500;
export const DEFAULT_PRIORITY_MICRO_LAMPORTS = 250_000;
export const SOLANA_BASE_SIGNATURE_FEE_LAMPORTS = 5_000n;
export const RELIC_OFFLINE_TX_FEE_LAMPORTS =
  SOLANA_BASE_SIGNATURE_FEE_LAMPORTS +
  BigInt(Math.ceil((RELIC_COMPUTE_UNIT_LIMIT * DEFAULT_PRIORITY_MICRO_LAMPORTS) / 1_000_000));
export const RELIC_CLAIM_FEE_LAMPORTS =
  2n * SOLANA_BASE_SIGNATURE_FEE_LAMPORTS +
  BigInt(Math.ceil((RELIC_COMPUTE_UNIT_LIMIT * DEFAULT_PRIORITY_MICRO_LAMPORTS) / 1_000_000));

export function getDeterministicTxFeeLamports(
  units = RELIC_COMPUTE_UNIT_LIMIT,
  microLamports = DEFAULT_PRIORITY_MICRO_LAMPORTS,
  signerCount = 1
) {
  const priorityLamports = BigInt(Math.ceil((Math.max(0, units) * Math.max(0, microLamports)) / 1_000_000));
  return BigInt(Math.max(1, signerCount)) * SOLANA_BASE_SIGNATURE_FEE_LAMPORTS + priorityLamports;
}

export function buildPriorityFeeInstructions({
  units = RELIC_COMPUTE_UNIT_LIMIT,
  microLamports = DEFAULT_PRIORITY_MICRO_LAMPORTS,
} = {}) {
  return [
    ComputeBudgetProgram.setComputeUnitLimit({ units }),
    ComputeBudgetProgram.setComputeUnitPrice({ microLamports }),
  ];
}

export async function estimatePriorityMicroLamports(connection, lockedWritableAccounts = []) {
  try {
    const pubkeys = lockedWritableAccounts
      .filter((a) => isValidSolanaAddress(a))
      .map((a) => new PublicKey(a));
    const samples = await connection.getRecentPrioritizationFees(
      pubkeys.length > 0 ? { lockedWritableAccounts: pubkeys } : undefined
    );
    if (Array.isArray(samples) && samples.length > 0) {
      const sorted = samples
        .map((s) => Number(s?.prioritizationFee || 0))
        .filter((n) => Number.isFinite(n) && n >= 0)
        .sort((a, b) => a - b);
      if (sorted.length > 0) {
        const p75 = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.75))];
        return Math.min(2_000_000, Math.max(DEFAULT_PRIORITY_MICRO_LAMPORTS, Math.round(p75)));
      }
    }
  } catch {
    // Fallback to fast default
  }
  return DEFAULT_PRIORITY_MICRO_LAMPORTS;
}
import bs58 from 'bs58';
import nacl from 'tweetnacl';

export const APP_DOMAIN = 'userelic.xyz';
export const APP_ORIGIN = 'https://userelic.xyz';

const rawCluster =
  (typeof process !== 'undefined' &&
    (process.env?.NEXT_PUBLIC_SOLANA_CLUSTER || process.env?.SOLANA_CLUSTER)) ||
  'mainnet-beta';

export const SOLANA_CLUSTER = rawCluster === 'devnet' ? 'devnet' : 'mainnet-beta';
export const SOLANA_RPC_URL =
  SOLANA_CLUSTER === 'devnet'
    ? 'https://api.devnet.solana.com'
    : 'https://api.mainnet-beta.solana.com';
export const SOLANA_EXPLORER_URL = 'https://explorer.solana.com';

export const PROTOCOL_NAME = 'Relic';
export const PROTOCOL_VERSION = '2';
export const PROTOCOL_NETWORK =
  SOLANA_CLUSTER === 'devnet' ? 'solana-devnet' : 'solana-mainnet';

export const SUPPORTED_ASSETS = ['SOL'];

export const ASSET_META = {
  SOL: {
    symbol: 'SOL',
    name: 'Solana',
    decimals: 9,
    mint: null,
  },
};

export const HARDENED_OFFSET = 0x80000000;

export function getServerSolanaRpcUrl() {
  if (typeof process !== 'undefined' && process.env) {
    const explicit = (process.env.SOLANA_RPC_URL || process.env.HELIUS_RPC_URL || '').trim();
    if (explicit) return explicit;
    const heliusKey = (process.env.HELIUS_API_KEY || '').trim();
    if (heliusKey) {
      return SOLANA_CLUSTER === 'devnet'
        ? `https://devnet.helius-rpc.com/?api-key=${heliusKey}`
        : `https://mainnet.helius-rpc.com/?api-key=${heliusKey}`;
    }
  }
  return SOLANA_RPC_URL;
}

export function getClientSolanaRpcUrl() {
  if (typeof window !== 'undefined' && window.location?.origin) {
    return `${window.location.origin}/api/rpc`;
  }
  return getServerSolanaRpcUrl();
}

export function getExplorerTxUrl(signature) {
  return SOLANA_CLUSTER === 'devnet'
    ? `${SOLANA_EXPLORER_URL}/tx/${signature}?cluster=devnet`
    : `${SOLANA_EXPLORER_URL}/tx/${signature}`;
}

export function getExplorerAddressUrl(address) {
  return SOLANA_CLUSTER === 'devnet'
    ? `${SOLANA_EXPLORER_URL}/address/${address}?cluster=devnet`
    : `${SOLANA_EXPLORER_URL}/address/${address}`;
}

function concatBytes(...arrays) {
  const total = arrays.reduce((acc, a) => acc + a.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const a of arrays) {
    out.set(a, offset);
    offset += a.length;
  }
  return out;
}

function uint32BE(n) {
  const buf = new Uint8Array(4);
  const view = new DataView(buf.buffer);
  view.setUint32(0, n >>> 0, false);
  return buf;
}

/**
 * Pure-JS SLIP-0010 Ed25519 key derivation (works over HTTP LAN, HTTPS, and Node without WebCrypto subtle).
 * Path format: m/44'/501'/0'/0'
 */
export function deriveEd25519Path(seedBytes, path = "m/44'/501'/0'/0'") {
  const encoder = new TextEncoder();
  let digest = hmac(sha512, encoder.encode('ed25519 seed'), seedBytes);
  let key = digest.slice(0, 32);
  let chainCode = digest.slice(32, 64);

  const segments = path
    .replace(/^m\/?/, '')
    .split('/')
    .filter(Boolean);

  for (const seg of segments) {
    const hardened = seg.endsWith("'");
    const idx = parseInt(hardened ? seg.slice(0, -1) : seg, 10);
    if (!Number.isFinite(idx) || idx < 0) {
      throw new Error(`Invalid derivation segment: ${seg}`);
    }
    const indexBE = uint32BE(hardened ? idx + HARDENED_OFFSET : idx);
    const data = concatBytes(new Uint8Array([0]), key, indexBE);
    digest = hmac(sha512, chainCode, data);
    key = digest.slice(0, 32);
    chainCode = digest.slice(32, 64);
  }

  return key;
}

export function generateNewSolanaMnemonic() {
  return generateMnemonic(wordlist, 128);
}

export function isValidMnemonicPhrase(phrase) {
  return validateMnemonic(String(phrase || '').trim(), wordlist);
}

export function deriveWalletsFromMnemonic(mnemonic) {
  const clean = String(mnemonic || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
  if (!validateMnemonic(clean, wordlist)) {
    throw new Error('Invalid 12-word recovery phrase.');
  }
  const seed = mnemonicToSeedSync(clean);
  const mainSeed32 = deriveEd25519Path(seed, "m/44'/501'/0'/0'");
  const vaultSeed32 = deriveEd25519Path(seed, "m/44'/501'/1'/0'");
  const mainKeypair = Keypair.fromSeed(mainSeed32);
  const vaultKeypair = Keypair.fromSeed(vaultSeed32);
  return {
    mnemonic: clean,
    mainKeypair,
    vaultKeypair,
    address: mainKeypair.publicKey.toBase58(),
    vaultAddress: vaultKeypair.publicKey.toBase58(),
    secretKeyBase58: bs58.encode(mainKeypair.secretKey),
    vaultSecretKeyBase58: bs58.encode(vaultKeypair.secretKey),
  };
}

export function deriveWalletsFromSecretKey(secretInput) {
  const trimmed = String(secretInput || '').trim();
  if (!trimmed) throw new Error('Enter a 12-word phrase or Base58 private key.');

  let mainKeypair;
  try {
    const raw = bs58.decode(trimmed);
    if (raw.length === 64) {
      mainKeypair = Keypair.fromSecretKey(raw);
    } else if (raw.length === 32) {
      mainKeypair = Keypair.fromSeed(raw);
    } else {
      throw new Error('Bad key length');
    }
  } catch {
    if (trimmed.startsWith('[')) {
      const arr = Uint8Array.from(JSON.parse(trimmed));
      mainKeypair = arr.length === 64 ? Keypair.fromSecretKey(arr) : Keypair.fromSeed(arr.slice(0, 32));
    } else {
      throw new Error('Enter a valid 12-word phrase or Solana Base58 private key.');
    }
  }

  const vaultSeed32 = sha256(
    concatBytes(new TextEncoder().encode('relic-solana-vault-v2:'), mainKeypair.secretKey)
  );
  const vaultKeypair = Keypair.fromSeed(vaultSeed32);

  return {
    mainKeypair,
    vaultKeypair,
    address: mainKeypair.publicKey.toBase58(),
    vaultAddress: vaultKeypair.publicKey.toBase58(),
    secretKeyBase58: bs58.encode(mainKeypair.secretKey),
    vaultSecretKeyBase58: bs58.encode(vaultKeypair.secretKey),
  };
}

export function isValidSolanaAddress(value) {
  const trimmed = String(value || '').trim();
  if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(trimmed)) {
    return false;
  }
  try {
    const pk = new PublicKey(trimmed);
    const bytes = pk.toBytes();
    return bytes.length === 32 && PublicKey.isOnCurve(bytes);
  } catch {
    return false;
  }
}

export function normalizeSolanaAddress(value) {
  const pk = new PublicKey(String(value || '').trim());
  return pk.toBase58();
}

export function parseAssetAmount(amountStr, asset = 'SOL') {
  const meta = ASSET_META[asset];
  if (!meta) throw new Error(`Unsupported asset: ${asset}`);
  const clean = String(amountStr || '').trim();
  if (!/^\d+(\.\d+)?$/.test(clean)) {
    throw new Error('Enter a valid numeric amount.');
  }
  const [whole, frac = ''] = clean.split('.');
  if (frac.length > meta.decimals) {
    throw new Error(`${asset} supports up to ${meta.decimals} decimal places.`);
  }
  const paddedFrac = frac.padEnd(meta.decimals, '0');
  const combined = `${whole}${paddedFrac}`.replace(/^0+/, '') || '0';
  return BigInt(combined);
}

export function formatAssetAmount(baseUnits, asset = 'SOL') {
  const meta = ASSET_META[asset] || ASSET_META.SOL;
  const val = BigInt(baseUnits || 0);
  if (val <= 0n) return '0';
  const divisor = 10n ** BigInt(meta.decimals);
  const whole = val / divisor;
  const frac = (val % divisor).toString().padStart(meta.decimals, '0').replace(/0+$/, '');
  return frac ? `${whole}.${frac}` : whole.toString();
}

export function hashSha256Hex(input) {
  const bytes = typeof input === 'string' ? new TextEncoder().encode(input) : input;
  const hash = sha256(bytes);
  return Array.from(hash)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function buildRegisterAuthMessage(username, address, timestamp) {
  return `relic:auth:register:${String(username).toLowerCase()}:${String(address)}:${Number(timestamp)}`;
}

export function buildClaimAuthMessage(relicId, claimTx, address, timestamp) {
  return `relic:auth:claim:${String(relicId)}:${String(claimTx || '')}:${String(address)}:${Number(timestamp)}`;
}

export function buildAttachTxAuthMessage(relicId, address, timestamp) {
  return `relic:auth:attach:${String(relicId)}:${String(address)}:${Number(timestamp)}`;
}

export function signAuthMessage(keypair, message) {
  const bytes = new TextEncoder().encode(String(message));
  const sig = nacl.sign.detached(bytes, keypair.secretKey);
  return bs58.encode(sig);
}

export function verifyAuthSignature(address, message, signatureBase58) {
  try {
    if (!isValidSolanaAddress(address) || !signatureBase58) return false;
    const msgBytes = new TextEncoder().encode(String(message));
    const sigBytes = bs58.decode(String(signatureBase58).trim());
    const pubBytes = bs58.decode(normalizeSolanaAddress(address));
    return nacl.sign.detached.verify(msgBytes, sigBytes, pubBytes);
  } catch {
    return false;
  }
}

export function canonicalRelicBytes(relic) {
  const canonical = JSON.stringify({
    protocol: PROTOCOL_NAME,
    version: PROTOCOL_VERSION,
    network: PROTOCOL_NETWORK,
    asset: relic.asset,
    mint: relic.mint || null,
    decimals: relic.decimals,
    sender: relic.sender,
    vault: relic.vault,
    receiver: relic.receiver,
    amount: String(relic.amount),
    nonce: String(relic.nonce),
    expiry: String(relic.expiry),
  });
  return new TextEncoder().encode(canonical);
}

export function computeTransactionDigestHex(tx) {
  const msgBytes = tx.serializeMessage();
  return `0x${hashSha256Hex(msgBytes)}`;
}

export function computeRelicDigestHex(relicBody) {
  return `0x${hashSha256Hex(canonicalRelicBytes(relicBody))}`;
}

export function relicFingerprint(canonicalBytes) {
  const digest = sha256(canonicalBytes);
  const hex = Array.from(digest.slice(0, 4))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase();
  return `RLC-${hex.slice(0, 4)}-${hex.slice(4, 8)}`;
}

export function nonceKey(vaultAddress, nonce) {
  return `${String(vaultAddress)}:${String(nonce)}`;
}

/**
 * Builds an offline-signed Solana Durable Nonce transaction (Vault -> Receiver) for SOL.
 * By default feePayer = receiver so the receiver pays the tiny claim fee on settlement
 * and 100% of the Relic SOL can be swept from the Vault with 0 fee deducted from Vault.
 */
export function buildSignedDurableRelicTx({
  vaultKeypair,
  receiverAddress,
  feePayerAddress = null,
  asset = 'SOL',
  amountBaseUnits,
  nonceAccountAddress,
  durableNonceValue,
  priorityMicroLamports = DEFAULT_PRIORITY_MICRO_LAMPORTS,
  computeUnits = RELIC_COMPUTE_UNIT_LIMIT,
}) {
  if (asset !== 'SOL') {
    throw new Error(`Unsupported Relic asset: ${asset}`);
  }
  const vaultPubkey = vaultKeypair.publicKey;
  const receiverPubkey = new PublicKey(receiverAddress);
  const feePayerPubkey = feePayerAddress ? new PublicKey(feePayerAddress) : receiverPubkey;
  const noncePubkey = new PublicKey(nonceAccountAddress);
  const amountBig = BigInt(amountBaseUnits);

  const tx = new Transaction({
    feePayer: feePayerPubkey,
    nonceInfo: {
      nonce: durableNonceValue,
      nonceInstruction: SystemProgram.nonceAdvance({
        noncePubkey,
        authorizedPubkey: vaultPubkey,
      }),
    },
  });

  // nonceAdvance remains instruction[0]; ComputeBudget instructions follow to lift Mainnet leader priority
  if (priorityMicroLamports > 0) {
    tx.add(...buildPriorityFeeInstructions({ units: computeUnits, microLamports: priorityMicroLamports }));
  }

  tx.add(
    SystemProgram.transfer({
      fromPubkey: vaultPubkey,
      toPubkey: receiverPubkey,
      lamports: Number(amountBig),
    })
  );

  if (feePayerPubkey.equals(vaultPubkey)) {
    tx.sign(vaultKeypair);
    return Buffer.from(tx.serialize()).toString('base64');
  }

  tx.partialSign(vaultKeypair);
  return Buffer.from(
    tx.serialize({ requireAllSignatures: false, verifySignatures: false })
  ).toString('base64');
}

/**
 * Signs a Solana offline SOL Relic using Ed25519 (plus optional Durable Nonce tx if cached).
 */
export async function signRelicOffline({
  mainAddress,
  vaultSecretKeyBase58,
  receiver,
  feePayerAddress = null,
  asset = 'SOL',
  amountBaseUnits,
  nonce,
  expiry,
  durableNonceAccount = null,
  durableNonceValue = null,
  priorityMicroLamports = DEFAULT_PRIORITY_MICRO_LAMPORTS,
}) {
  const meta = ASSET_META[asset];
  if (!meta) throw new Error(`Unsupported asset: ${asset}`);
  if (!isValidSolanaAddress(receiver)) throw new Error('Enter a valid Solana wallet address.');
  const amountBig = BigInt(amountBaseUnits);
  if (amountBig <= 0n) throw new Error('Amount must be greater than zero.');

  const vaultSecretBytes = bs58.decode(vaultSecretKeyBase58);
  const vaultKeypair = Keypair.fromSecretKey(vaultSecretBytes);
  const vaultAddress = vaultKeypair.publicKey.toBase58();
  const normalizedReceiver = normalizeSolanaAddress(receiver);
  const normalizedSender = mainAddress ? normalizeSolanaAddress(mainAddress) : vaultAddress;

  const relicBody = {
    asset,
    mint: meta.mint,
    decimals: meta.decimals,
    sender: normalizedSender,
    vault: vaultAddress,
    receiver: normalizedReceiver,
    amount: amountBig.toString(),
    nonce: BigInt(nonce).toString(),
    expiry: BigInt(expiry).toString(),
  };

  const msgBytes = canonicalRelicBytes(relicBody);
  const sigBytes = nacl.sign.detached(msgBytes, vaultKeypair.secretKey);
  const fingerprint = relicFingerprint(msgBytes);

  let durableTxBase64 = null;
  if (durableNonceAccount && durableNonceValue) {
    durableTxBase64 = buildSignedDurableRelicTx({
      vaultKeypair,
      receiverAddress: normalizedReceiver,
      feePayerAddress: feePayerAddress || normalizedReceiver,
      asset,
      amountBaseUnits: amountBig,
      nonceAccountAddress: durableNonceAccount,
      durableNonceValue,
      priorityMicroLamports,
    });
  }

  return {
    protocol: PROTOCOL_NAME,
    version: PROTOCOL_VERSION,
    network: PROTOCOL_NETWORK,
    asset,
    mint: meta.mint,
    decimals: meta.decimals,
    fingerprint,
    relic: relicBody,
    signature: bs58.encode(sigBytes),
    durableTxBase64,
  };
}

export async function verifyRelicOffline(
  payload,
  {
    expectedNetwork = PROTOCOL_NETWORK,
    expectedReceiver = null,
    expectedReceivers = null,
    minTtlSeconds = 60,
    nowSeconds = Math.floor(Date.now() / 1000),
    seenNonces = null,
    recordSeen = false,
    ignoreExpiry = false,
  } = {}
) {
  if (!payload || typeof payload !== 'object' || !payload.relic || !payload.signature) {
    return { valid: false, reason: 'Malformed Relic payload' };
  }

  if (payload.network !== expectedNetwork) {
    return {
      valid: false,
      reason: `Wrong network: expected ${expectedNetwork}, got ${payload.network}`,
    };
  }

  const r = payload.relic;
  if (!ASSET_META[r.asset]) {
    return { valid: false, reason: `Unsupported asset: ${r.asset}` };
  }
  if (!isValidSolanaAddress(r.vault) || !isValidSolanaAddress(r.receiver)) {
    return { valid: false, reason: 'Invalid Solana sender or receiver address' };
  }
  const allowedReceivers = Array.isArray(expectedReceivers)
    ? expectedReceivers.filter(Boolean).map((a) => normalizeSolanaAddress(a))
    : expectedReceiver
      ? [normalizeSolanaAddress(expectedReceiver)]
      : null;

  if (allowedReceivers && allowedReceivers.length > 0) {
    const recNorm = normalizeSolanaAddress(r.receiver);
    if (!allowedReceivers.includes(recNorm)) {
      return { valid: false, reason: 'Relic is addressed to a different wallet' };
    }
  }

  let amountBig;
  let expiryNum;
  try {
    amountBig = BigInt(r.amount);
    expiryNum = Number(r.expiry);
    BigInt(r.nonce);
  } catch {
    return { valid: false, reason: 'Malformed Relic numbers' };
  }

  if (amountBig <= 0n) {
    return { valid: false, reason: 'Relic amount must be positive' };
  }
  if (!ignoreExpiry) {
    if (expiryNum <= nowSeconds) {
      return { valid: false, reason: 'This Relic has already expired.' };
    }
    if (expiryNum - nowSeconds < minTtlSeconds) {
      return { valid: false, reason: `Relic expires within ${minTtlSeconds}s safety buffer` };
    }
  }

  const key = nonceKey(r.vault, r.nonce);
  if (seenNonces && seenNonces.has(key)) {
    return { valid: false, reason: 'Duplicate Relic nonce already seen (replay blocked)' };
  }

  let validSig = false;
  try {
    const msgBytes = canonicalRelicBytes(r);
    const sigBytes = bs58.decode(payload.signature);
    const vaultPubBytes = bs58.decode(r.vault);
    validSig = nacl.sign.detached.verify(msgBytes, sigBytes, vaultPubBytes);

    if (validSig && payload.durableTxBase64) {
      const txBytes = Buffer.from(payload.durableTxBase64, 'base64');
      const tx = Transaction.from(txBytes);
      const vaultNorm = normalizeSolanaAddress(r.vault);
      const vaultSigEntry = tx.signatures.find(
        (s) => s.publicKey.toBase58() === vaultNorm
      );
      if (!vaultSigEntry?.signature || !tx.verifySignatures(false)) {
        return {
          valid: false,
          reason: 'Embedded Solana Durable Nonce transaction has invalid or missing Vault signature',
        };
      }
    }
  } catch {
    return { valid: false, reason: 'Failed to decode Relic signature' };
  }

  if (!validSig) {
    return { valid: false, reason: 'Invalid Ed25519 signature' };
  }

  if (seenNonces && recordSeen) {
    seenNonces.add(key);
  }

  return {
    valid: true,
    fingerprint: payload.fingerprint || relicFingerprint(canonicalRelicBytes(r)),
    nonceKey: key,
    hasDurableTx: Boolean(payload.durableTxBase64),
  };
}

export function getSolanaConnection(rpcUrl = getClientSolanaRpcUrl()) {
  return new Connection(rpcUrl, { commitment: 'confirmed' });
}

/**
 * HTTP-only confirmation polling using getSignatureStatuses (no WebSocket ws:// dependency).
 * Works reliably across Vercel /api/rpc proxies and Helius HTTP RPC without false expiry errors.
 */
export async function confirmTransactionHttp(
  connection,
  signature,
  {
    timeoutMs = 90_000,
    pollIntervalMs = 800,
    lastValidBlockHeight = null,
    rawTransaction = null,
    rebroadcastIntervalMs = 1800,
  } = {}
) {
  const started = Date.now();
  let lastRebroadcastAt = Date.now();
  let pollCount = 0;
  while (Date.now() - started < timeoutMs) {
    pollCount++;
    try {
      if (rawTransaction && Date.now() - lastRebroadcastAt >= rebroadcastIntervalMs) {
        lastRebroadcastAt = Date.now();
        void connection
          .sendRawTransaction(rawTransaction, { skipPreflight: true, maxRetries: 0 })
          .catch(() => {});
      }
      const res = await connection.getSignatureStatuses([signature], {
        searchTransactionHistory: true,
      });
      const st = res?.value?.[0];
      if (st) {
        if (st.err) {
          throw new Error(`Transaction failed on-chain: ${JSON.stringify(st.err)}`);
        }
        if (st.confirmationStatus === 'confirmed' || st.confirmationStatus === 'finalized') {
          return {
            confirmed: true,
            confirmationStatus: st.confirmationStatus,
            slot: st.slot || null,
          };
        }
      }

      // Cross-check full transaction record periodically if status index lags behind
      if (pollCount % 4 === 0 && typeof connection.getTransaction === 'function') {
        try {
          const fullTx = await connection.getTransaction(signature, {
            commitment: 'confirmed',
            maxSupportedTransactionVersion: 0,
          });
          if (fullTx) {
            if (fullTx.meta?.err) {
              throw new Error(`Transaction failed on-chain: ${JSON.stringify(fullTx.meta.err)}`);
            }
            return {
              confirmed: true,
              confirmationStatus: 'confirmed',
              slot: fullTx.slot || null,
            };
          }
        } catch (txErr) {
          if (txErr instanceof Error && txErr.message.includes('failed on-chain')) {
            throw txErr;
          }
        }
      }

      if (lastValidBlockHeight) {
        try {
          const height = await connection.getBlockHeight('confirmed');
          if (height > lastValidBlockHeight + 8) {
            // Re-check signature one final time before declaring blockhash expired
            const finalRes = await connection.getSignatureStatuses([signature], {
              searchTransactionHistory: true,
            });
            const finalSt = finalRes?.value?.[0];
            if (finalSt && !finalSt.err && (finalSt.confirmationStatus === 'confirmed' || finalSt.confirmationStatus === 'finalized')) {
              return {
                confirmed: true,
                confirmationStatus: finalSt.confirmationStatus,
                slot: finalSt.slot || null,
              };
            }
            throw new Error('Transaction blockhash timed out before confirmation.');
          }
        } catch (innerErr) {
          if (innerErr instanceof Error && innerErr.message.includes('timed out')) {
            throw innerErr;
          }
        }
      }
    } catch (err) {
      if (err instanceof Error && (err.message.includes('failed on-chain') || err.message.includes('timed out'))) {
        throw err;
      }
    }
    await new Promise((r) => setTimeout(r, pollIntervalMs));
  }
  throw new Error('Transaction confirmation timed out. Check explorer.');
}

export async function fetchSolanaWalletBalances(connection, ownerAddress) {
  const owner = new PublicKey(ownerAddress);
  const solLamports = await connection.getBalance(owner);
  return {
    solLamports: BigInt(solLamports),
  };
}

export async function fetchDurableNonceState(connection, nonceAccountAddress) {
  const info = await connection.getAccountInfo(new PublicKey(nonceAccountAddress));
  if (!info || !info.data) return null;
  const nonceAcct = NonceAccount.fromAccountData(info.data);
  return {
    nonce: nonceAcct.nonce,
    authority: nonceAcct.authorizedPubkey.toBase58(),
    lamports: BigInt(info.lamports),
  };
}

export async function fetchVaultNoncePoolStates(connection, nonceAccountAddresses = []) {
  const clean = Array.from(
    new Set(
      (nonceAccountAddresses || [])
        .map((a) => String(a || '').trim())
        .filter((a) => isValidSolanaAddress(a))
    )
  );
  const out = new Map();
  if (clean.length === 0) return out;

  for (let i = 0; i < clean.length; i += 100) {
    const chunk = clean.slice(i, i + 100);
    const infos = await connection.getMultipleAccountsInfo(chunk.map((a) => new PublicKey(a)));
    for (let j = 0; j < chunk.length; j += 1) {
      const info = infos[j];
      if (!info || !info.data) {
        out.set(chunk[j], null);
        continue;
      }
      try {
        const nonceAcct = NonceAccount.fromAccountData(info.data);
        out.set(chunk[j], {
          nonce: nonceAcct.nonce,
          authority: nonceAcct.authorizedPubkey.toBase58(),
          lamports: BigInt(info.lamports),
        });
      } catch {
        out.set(chunk[j], null);
      }
    }
  }
  return out;
}

export async function createVaultDurableNonceAccount({
  connection,
  payerKeypair,
  vaultKeypair,
}) {
  const batch = await createVaultDurableNonceBatch({
    connection,
    payerKeypair,
    vaultKeypair,
    count: 1,
  });
  return {
    nonceAccountAddress: batch.slots[0].nonceAccountAddress,
    durableNonceValue: batch.slots[0].durableNonceValue,
    signature: batch.signatures[0],
  };
}

export async function createVaultDurableNonceBatch({
  connection,
  payerKeypair,
  vaultKeypair,
  count = 1,
  onBatchComplete = null,
}) {
  const targetCount = Math.max(1, Math.min(150, Math.floor(Number(count) || 1)));
  const [rentLamports, priorityMicro] = await Promise.all([
    connection.getMinimumBalanceForRentExemption(NONCE_ACCOUNT_LENGTH),
    estimatePriorityMicroLamports(connection, [payerKeypair.publicKey.toBase58()]),
  ]);

  const createdAddresses = [];
  const signatures = [];
  const CHUNK_SIZE = 6; // Fits safely inside Solana legacy 1232-byte packet limit

  for (let offset = 0; offset < targetCount; offset += CHUNK_SIZE) {
    const batchLen = Math.min(CHUNK_SIZE, targetCount - offset);
    const nonceKeypairs = Array.from({ length: batchLen }, () => Keypair.generate());
    const tx = new Transaction().add(
      ...buildPriorityFeeInstructions({
        units: 1500 + 2500 * batchLen,
        microLamports: priorityMicro,
      })
    );
    for (const nk of nonceKeypairs) {
      tx.add(
        SystemProgram.createNonceAccount({
          fromPubkey: payerKeypair.publicKey,
          noncePubkey: nk.publicKey,
          authorizedPubkey: vaultKeypair.publicKey,
          lamports: rentLamports,
        })
      );
    }
    const latest = await connection.getLatestBlockhash('confirmed');
    tx.recentBlockhash = latest.blockhash;
    tx.feePayer = payerKeypair.publicKey;
    tx.sign(payerKeypair, ...nonceKeypairs);
    const rawTx = tx.serialize();
    const signature = await connection.sendRawTransaction(rawTx, {
      skipPreflight: false,
      preflightCommitment: 'confirmed',
      maxRetries: 5,
    });
    await confirmTransactionHttp(connection, signature, {
      lastValidBlockHeight: latest.lastValidBlockHeight,
      rawTransaction: rawTx,
    });
    signatures.push(signature);
    for (const nk of nonceKeypairs) {
      createdAddresses.push(nk.publicKey.toBase58());
    }
    if (typeof onBatchComplete === 'function') {
      onBatchComplete(createdAddresses.length, targetCount);
    }
  }

  const states = await fetchVaultNoncePoolStates(connection, createdAddresses);
  const slots = createdAddresses.map((addr) => ({
    nonceAccountAddress: addr,
    durableNonceValue: states.get(addr)?.nonce || '',
  }));

  return {
    slots,
    signatures,
  };
}

export { LAMPORTS_PER_SOL, NONCE_ACCOUNT_LENGTH };
