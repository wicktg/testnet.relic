import { generateMnemonic, mnemonicToSeedSync, validateMnemonic } from '@scure/bip39';
import { wordlist } from '@scure/bip39/wordlists/english.js';
import { hmac } from '@noble/hashes/hmac.js';
import { sha256, sha512 } from '@noble/hashes/sha2.js';
import {
  ASSOCIATED_TOKEN_PROGRAM_ID,
  TOKEN_PROGRAM_ID,
  createAssociatedTokenAccountIdempotentInstruction,
  createTransferCheckedInstruction,
  getAssociatedTokenAddressSync,
} from '@solana/spl-token';
import {
  Connection,
  Keypair,
  LAMPORTS_PER_SOL,
  NONCE_ACCOUNT_LENGTH,
  NonceAccount,
  PublicKey,
  SystemProgram,
  Transaction,
} from '@solana/web3.js';
import bs58 from 'bs58';
import nacl from 'tweetnacl';

export const SOLANA_CLUSTER = 'devnet';
export const SOLANA_RPC_URL = 'https://api.devnet.solana.com';
export const SOLANA_EXPLORER_URL = 'https://explorer.solana.com';
export const SOLANA_FAUCET_URL = 'https://faucet.solana.com';
export const USDC_FAUCET_URL = 'https://faucet.circle.com';
export const USDC_MINT_DEVNET = '4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU';

export const PROTOCOL_NAME = 'Relic';
export const PROTOCOL_VERSION = '2';
export const PROTOCOL_NETWORK = 'solana-devnet';

export const SUPPORTED_ASSETS = ['SOL', 'USDC'];

export const ASSET_META = {
  SOL: {
    symbol: 'SOL',
    name: 'Solana',
    decimals: 9,
    mint: null,
  },
  USDC: {
    symbol: 'USDC',
    name: 'USD Coin',
    decimals: 6,
    mint: USDC_MINT_DEVNET,
  },
};

export const HARDENED_OFFSET = 0x80000000;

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
    // Support JSON array private key format [12, 34, ...] too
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
  try {
    const pk = new PublicKey(String(value || '').trim());
    return PublicKey.isOnCurve(pk.toBytes());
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
 * Builds an offline-signed Solana Durable Nonce transaction (Vault -> Receiver) for SOL or USDC.
 * Because feePayer = Vault and nonceAuthority = Vault, the receiver can broadcast it directly to RPC
 * without needing the sender online and without paying SOL gas themselves.
 */
export function buildSignedDurableRelicTx({
  vaultKeypair,
  receiverAddress,
  asset,
  amountBaseUnits,
  nonceAccountAddress,
  durableNonceValue,
}) {
  const vaultPubkey = vaultKeypair.publicKey;
  const receiverPubkey = new PublicKey(receiverAddress);
  const noncePubkey = new PublicKey(nonceAccountAddress);
  const amountBig = BigInt(amountBaseUnits);

  const tx = new Transaction({
    feePayer: vaultPubkey,
    nonceInfo: {
      nonce: durableNonceValue,
      nonceInstruction: SystemProgram.nonceAdvance({
        noncePubkey,
        authorizedPubkey: vaultPubkey,
      }),
    },
  });

  if (asset === 'SOL') {
    tx.add(
      SystemProgram.transfer({
        fromPubkey: vaultPubkey,
        toPubkey: receiverPubkey,
        lamports: Number(amountBig),
      })
    );
  } else if (asset === 'USDC') {
    const mintPubkey = new PublicKey(USDC_MINT_DEVNET);
    const sourceAta = getAssociatedTokenAddressSync(
      mintPubkey,
      vaultPubkey,
      false,
      TOKEN_PROGRAM_ID,
      ASSOCIATED_TOKEN_PROGRAM_ID
    );
    const destAta = getAssociatedTokenAddressSync(
      mintPubkey,
      receiverPubkey,
      false,
      TOKEN_PROGRAM_ID,
      ASSOCIATED_TOKEN_PROGRAM_ID
    );
    tx.add(
      createAssociatedTokenAccountIdempotentInstruction(
        vaultPubkey,
        destAta,
        receiverPubkey,
        mintPubkey,
        TOKEN_PROGRAM_ID,
        ASSOCIATED_TOKEN_PROGRAM_ID
      ),
      createTransferCheckedInstruction(
        sourceAta,
        mintPubkey,
        destAta,
        vaultPubkey,
        amountBig,
        6,
        [],
        TOKEN_PROGRAM_ID
      )
    );
  } else {
    throw new Error(`Unsupported Relic asset: ${asset}`);
  }

  tx.sign(vaultKeypair);
  return Buffer.from(tx.serialize()).toString('base64');
}

/**
 * Signs a Solana offline Relic (SOL or USDC) using Ed25519 (plus optional Durable Nonce tx if cached).
 */
export async function signRelicOffline({
  mainAddress,
  vaultSecretKeyBase58,
  receiver,
  asset = 'SOL',
  amountBaseUnits,
  nonce,
  expiry,
  durableNonceAccount = null,
  durableNonceValue = null,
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
      asset,
      amountBaseUnits: amountBig,
      nonceAccountAddress: durableNonceAccount,
      durableNonceValue,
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
    minTtlSeconds = 60,
    nowSeconds = Math.floor(Date.now() / 1000),
    seenNonces = null,
    recordSeen = false,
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
  if (expectedReceiver && normalizeSolanaAddress(r.receiver) !== normalizeSolanaAddress(expectedReceiver)) {
    return { valid: false, reason: 'Relic is addressed to a different wallet' };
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
  if (expiryNum <= nowSeconds) {
    return { valid: false, reason: 'This Relic has already expired.' };
  }
  if (expiryNum - nowSeconds < minTtlSeconds) {
    return { valid: false, reason: `Relic expires within ${minTtlSeconds}s safety buffer` };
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
      if (!tx.verifySignatures(false)) {
        return { valid: false, reason: 'Embedded Solana Durable Nonce transaction has invalid signature' };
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

export function getSolanaConnection(rpcUrl = SOLANA_RPC_URL) {
  return new Connection(rpcUrl, 'confirmed');
}

export async function fetchSolanaWalletBalances(connection, ownerAddress) {
  const owner = new PublicKey(ownerAddress);
  const solLamports = await connection.getBalance(owner);
  let usdcBaseUnits = 0n;
  try {
    const mint = new PublicKey(USDC_MINT_DEVNET);
    const ata = getAssociatedTokenAddressSync(
      mint,
      owner,
      false,
      TOKEN_PROGRAM_ID,
      ASSOCIATED_TOKEN_PROGRAM_ID
    );
    const tokenBal = await connection.getTokenAccountBalance(ata);
    usdcBaseUnits = BigInt(tokenBal?.value?.amount || '0');
  } catch {
    usdcBaseUnits = 0n;
  }
  return {
    solLamports: BigInt(solLamports),
    usdcBaseUnits,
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

export async function createVaultDurableNonceAccount({
  connection,
  payerKeypair,
  vaultKeypair,
}) {
  const nonceKeypair = Keypair.generate();
  const rentLamports = await connection.getMinimumBalanceForRentExemption(NONCE_ACCOUNT_LENGTH);
  const tx = new Transaction().add(
    SystemProgram.createNonceAccount({
      fromPubkey: payerKeypair.publicKey,
      noncePubkey: nonceKeypair.publicKey,
      authorizedPubkey: vaultKeypair.publicKey,
      lamports: rentLamports,
    })
  );
  const latest = await connection.getLatestBlockhash('confirmed');
  tx.recentBlockhash = latest.blockhash;
  tx.feePayer = payerKeypair.publicKey;
  tx.sign(payerKeypair, nonceKeypair);
  const signature = await connection.sendRawTransaction(tx.serialize());
  await connection.confirmTransaction(
    { signature, blockhash: latest.blockhash, lastValidBlockHeight: latest.lastValidBlockHeight },
    'confirmed'
  );
  const state = await fetchDurableNonceState(connection, nonceKeypair.publicKey.toBase58());
  return {
    nonceAccountAddress: nonceKeypair.publicKey.toBase58(),
    durableNonceValue: state?.nonce || '',
    signature,
  };
}

export { LAMPORTS_PER_SOL, NONCE_ACCOUNT_LENGTH };
