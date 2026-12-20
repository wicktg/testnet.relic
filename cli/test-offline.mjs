import test from 'node:test';
import assert from 'node:assert/strict';
import { Keypair, Transaction } from '@solana/web3.js';
import {
  PROTOCOL_NETWORK,
  SOLANA_CLUSTER,
  buildClaimAuthMessage,
  buildAttachTxAuthMessage,
  buildRegisterAuthMessage,
  buildSignedDurableRelicTx,
  RELIC_CLAIM_FEE_LAMPORTS,
  computeRelicDigestHex,
  computeTransactionDigestHex,
  confirmTransactionHttp,
  deriveWalletsFromMnemonic,
  deriveWalletsFromSecretKey,
  generateNewSolanaMnemonic,
  parseAssetAmount,
  signAuthMessage,
  signRelicOffline,
  verifyAuthSignature,
  verifyRelicOffline,
} from './lib.mjs';

const ALICE_MNEMONIC =
  'abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about';
const BOB_KP = Keypair.generate();
const NONCE_KP = Keypair.generate();
const FAKE_BLOCKHASH = Keypair.generate().publicKey.toBase58();

const alice = deriveWalletsFromMnemonic(ALICE_MNEMONIC);

test('offline SOL Relic signing, durable nonce tx embedding, and verification succeed with zero RPC', async () => {
  const now = 1_800_000_000;
  const payload = await signRelicOffline({
    mainAddress: alice.address,
    vaultSecretKeyBase58: alice.vaultSecretKeyBase58,
    receiver: BOB_KP.publicKey.toBase58(),
    asset: 'SOL',
    amountBaseUnits: parseAssetAmount('0.25', 'SOL'),
    nonce: 1n,
    expiry: BigInt(now + 600),
    durableNonceAccount: NONCE_KP.publicKey.toBase58(),
    durableNonceValue: FAKE_BLOCKHASH,
  });

  assert.equal(payload.asset, 'SOL');
  assert.equal(payload.network, PROTOCOL_NETWORK);
  assert.match(payload.fingerprint, /^RLC-[0-9A-F]{4}-[0-9A-F]{4}$/);
  assert.ok(payload.durableTxBase64);

  const decodedTx = Transaction.from(Buffer.from(payload.durableTxBase64, 'base64'));
  assert.equal(decodedTx.verifySignatures(false), true);

  const seen = new Set();
  const res = await verifyRelicOffline(payload, {
    expectedReceiver: BOB_KP.publicKey.toBase58(),
    minTtlSeconds: 60,
    nowSeconds: now,
    seenNonces: seen,
    recordSeen: true,
  });

  assert.equal(res.valid, true);
  assert.equal(res.hasDurableTx, true);
  assert.equal(seen.size, 1);
});

test('offline SOL parsing preserves 9 lamport decimals accurately', async () => {
  const now = 1_800_000_000;
  const solLamports = parseAssetAmount('1.25', 'SOL');
  assert.equal(solLamports, 1_250_000_000n);

  const payload = await signRelicOffline({
    mainAddress: alice.address,
    vaultSecretKeyBase58: alice.vaultSecretKeyBase58,
    receiver: BOB_KP.publicKey.toBase58(),
    asset: 'SOL',
    amountBaseUnits: solLamports,
    nonce: 2n,
    expiry: BigInt(now + 600),
    durableNonceAccount: NONCE_KP.publicKey.toBase58(),
    durableNonceValue: FAKE_BLOCKHASH,
  });

  assert.equal(payload.asset, 'SOL');
  assert.equal(payload.decimals, 9);
  assert.ok(payload.durableTxBase64);

  const res = await verifyRelicOffline(payload, {
    expectedReceiver: BOB_KP.publicKey.toBase58(),
    nowSeconds: now,
  });
  assert.equal(res.valid, true);
});

test('offline verify rejects tampered amount, receiver, unsupported asset, or wrong network', async () => {
  const now = 1_800_000_000;
  const payload = await signRelicOffline({
    mainAddress: alice.address,
    vaultSecretKeyBase58: alice.vaultSecretKeyBase58,
    receiver: BOB_KP.publicKey.toBase58(),
    asset: 'SOL',
    amountBaseUnits: parseAssetAmount('0.5', 'SOL'),
    nonce: 3n,
    expiry: BigInt(now + 600),
  });

  const tamperedAmt = structuredClone(payload);
  tamperedAmt.relic.amount = parseAssetAmount('500', 'SOL').toString();
  const r1 = await verifyRelicOffline(tamperedAmt, { nowSeconds: now });
  assert.equal(r1.valid, false);
  assert.match(r1.reason, /signature/i);

  const wrongNet = structuredClone(payload);
  wrongNet.network = 'ethereum-mainnet';
  const r2 = await verifyRelicOffline(wrongNet, { nowSeconds: now });
  assert.equal(r2.valid, false);
  assert.match(r2.reason, /network/i);

  const wrongReceiver = Keypair.generate().publicKey.toBase58();
  const r3 = await verifyRelicOffline(payload, { nowSeconds: now, expectedReceiver: wrongReceiver });
  assert.equal(r3.valid, false);
  assert.match(r3.reason, /different wallet/i);

  assert.throws(() => parseAssetAmount('1', 'USDC'), /Unsupported asset/);
  assert.throws(() => parseAssetAmount('1', 'ETH'), /Unsupported asset/);
});

test('offline verify rejects expired Relics, enforces TTL buffer, and catches duplicate nonce replay', async () => {
  const now = 1_800_000_000;
  const payload = await signRelicOffline({
    mainAddress: alice.address,
    vaultSecretKeyBase58: alice.vaultSecretKeyBase58,
    receiver: BOB_KP.publicKey.toBase58(),
    asset: 'SOL',
    amountBaseUnits: parseAssetAmount('0.1', 'SOL'),
    nonce: 4n,
    expiry: BigInt(now + 30),
  });

  const tooShort = await verifyRelicOffline(payload, { nowSeconds: now, minTtlSeconds: 60 });
  assert.equal(tooShort.valid, false);
  assert.match(tooShort.reason, /buffer/i);

  const expired = await verifyRelicOffline(payload, { nowSeconds: now + 31, minTtlSeconds: 0 });
  assert.equal(expired.valid, false);
  assert.match(expired.reason, /expired/i);

  const fresh = await signRelicOffline({
    mainAddress: alice.address,
    vaultSecretKeyBase58: alice.vaultSecretKeyBase58,
    receiver: BOB_KP.publicKey.toBase58(),
    asset: 'SOL',
    amountBaseUnits: parseAssetAmount('0.1', 'SOL'),
    nonce: 5n,
    expiry: BigInt(now + 600),
  });

  const seen = new Set();
  const first = await verifyRelicOffline(fresh, { nowSeconds: now, seenNonces: seen, recordSeen: true });
  assert.equal(first.valid, true);
  const replay = await verifyRelicOffline(fresh, { nowSeconds: now, seenNonces: seen, recordSeen: true });
  assert.equal(replay.valid, false);
  assert.match(replay.reason, /duplicate/i);
});

test('mnemonic generation and Base58 secret key re-import derive identical Solana Main and Vault addresses', () => {
  const phrase = generateNewSolanaMnemonic();
  const w1 = deriveWalletsFromMnemonic(phrase);
  const w2 = deriveWalletsFromMnemonic(phrase);
  assert.equal(w1.address, w2.address);
  assert.equal(w1.vaultAddress, w2.vaultAddress);

  const singleImport = deriveWalletsFromSecretKey(w1.secretKeyBase58);
  assert.equal(singleImport.address, w1.address);
});

test('direct durable transaction defaults feePayer to receiver and completes full signatures on receiver co-sign', () => {
  const receiverAddr = BOB_KP.publicKey.toBase58();
  const txB64 = buildSignedDurableRelicTx({
    vaultKeypair: alice.vaultKeypair,
    receiverAddress: receiverAddr,
    asset: 'SOL',
    amountBaseUnits: parseAssetAmount('0.05', 'SOL'),
    nonceAccountAddress: NONCE_KP.publicKey.toBase58(),
    durableNonceValue: FAKE_BLOCKHASH,
  });
  const tx = Transaction.from(Buffer.from(txB64, 'base64'));
  assert.equal(tx.feePayer?.toBase58(), receiverAddr);
  // Offline partial signature by Vault passes partial verification
  assert.equal(tx.verifySignatures(false), true);
  assert.equal(tx.verifySignatures(true), false);
  // Receiver co-signs on claim and completes full transaction signatures
  tx.partialSign(BOB_KP);
  assert.equal(tx.verifySignatures(true), true);
  assert.equal(RELIC_CLAIM_FEE_LAMPORTS, 10_375n);
  // nonceAdvance MUST be instruction[0], followed by ComputeBudget priority fee instructions + transfer
  assert.equal(tx.instructions.length, 4);
  assert.equal(tx.instructions[0].programId.toBase58(), '11111111111111111111111111111111');
  assert.equal(tx.instructions[1].programId.toBase58(), 'ComputeBudget111111111111111111111111111111');
  assert.equal(tx.instructions[2].programId.toBase58(), 'ComputeBudget111111111111111111111111111111');
  assert.equal(tx.instructions[3].programId.toBase58(), '11111111111111111111111111111111');
});

test('verifyRelicOffline rejects embedded durable tx missing Vault signature slot', async () => {
  const now = 1_800_000_000;
  const payload = await signRelicOffline({
    mainAddress: alice.address,
    vaultSecretKeyBase58: alice.vaultSecretKeyBase58,
    receiver: BOB_KP.publicKey.toBase58(),
    asset: 'SOL',
    amountBaseUnits: parseAssetAmount('0.05', 'SOL'),
    nonce: 77n,
    expiry: BigInt(now + 600),
    durableNonceAccount: NONCE_KP.publicKey.toBase58(),
    durableNonceValue: FAKE_BLOCKHASH,
  });

  // Replace embedded durableTx with one signed ONLY by receiver (missing Vault sig)
  const rogueTx = Transaction.from(Buffer.from(payload.durableTxBase64, 'base64'));
  rogueTx.signatures = rogueTx.signatures.map((s) => ({
    publicKey: s.publicKey,
    signature: null,
  }));
  rogueTx.partialSign(BOB_KP);
  payload.durableTxBase64 = Buffer.from(
    rogueTx.serialize({ requireAllSignatures: false, verifySignatures: false })
  ).toString('base64');

  const check = await verifyRelicOffline(payload, { nowSeconds: now });
  assert.equal(check.valid, false);
  assert.match(check.reason, /Vault signature/i);
});

test('Mainnet cluster default, Ed25519 API auth verification, and SHA-256 tx/Relic digest helpers', async () => {
  if (!process.env.SOLANA_CLUSTER && !process.env.NEXT_PUBLIC_SOLANA_CLUSTER) {
    assert.equal(SOLANA_CLUSTER, 'mainnet-beta');
    assert.equal(PROTOCOL_NETWORK, 'solana-mainnet');
  }

  const ts = Date.now();
  const regMsg = buildRegisterAuthMessage('alice', alice.address, ts);
  const sig = signAuthMessage(alice.mainKeypair, regMsg);
  assert.equal(verifyAuthSignature(alice.address, regMsg, sig), true);
  assert.equal(verifyAuthSignature(BOB_KP.publicKey.toBase58(), regMsg, sig), false);
  assert.equal(verifyAuthSignature(alice.address, `${regMsg}tampered`, sig), false);

  const claimMsg = buildClaimAuthMessage('RLC-TEST-0001', '5fakeTxSig', alice.address, ts);
  const claimSig = signAuthMessage(alice.mainKeypair, claimMsg);
  assert.equal(verifyAuthSignature(alice.address, claimMsg, claimSig), true);

  const attachMsg = buildAttachTxAuthMessage('RLC-TEST-0001', alice.address, ts);
  const attachSig = signAuthMessage(alice.mainKeypair, attachMsg);
  assert.equal(verifyAuthSignature(alice.address, attachMsg, attachSig), true);

  const txB64 = buildSignedDurableRelicTx({
    vaultKeypair: alice.vaultKeypair,
    receiverAddress: BOB_KP.publicKey.toBase58(),
    asset: 'SOL',
    amountBaseUnits: parseAssetAmount('0.05', 'SOL'),
    nonceAccountAddress: NONCE_KP.publicKey.toBase58(),
    durableNonceValue: FAKE_BLOCKHASH,
  });
  const tx = Transaction.from(Buffer.from(txB64, 'base64'));
  const txDigest = computeTransactionDigestHex(tx);
  assert.match(txDigest, /^0x[0-9a-f]{64}$/);

  const payload = await signRelicOffline({
    mainAddress: alice.address,
    vaultSecretKeyBase58: alice.vaultSecretKeyBase58,
    receiver: BOB_KP.publicKey.toBase58(),
    asset: 'SOL',
    amountBaseUnits: parseAssetAmount('0.05', 'SOL'),
    nonce: 99n,
    expiry: BigInt(1_800_000_600),
  });
  const relicDigest = computeRelicDigestHex(payload.relic);
  assert.match(relicDigest, /^0x[0-9a-f]{64}$/);

  // Verify HTTP-only confirmation polling handles confirmed status cleanly without WebSockets
  let statusCalls = 0;
  const mockConn = {
    async getSignatureStatuses() {
      statusCalls++;
      if (statusCalls < 2) return { value: [null] };
      return { value: [{ confirmationStatus: 'confirmed', err: null, slot: 483777999 }] };
    },
    async getBlockHeight() {
      return 100;
    },
  };
  const conf = await confirmTransactionHttp(mockConn, 'mockSig123', {
    pollIntervalMs: 10,
    timeoutMs: 2000,
    lastValidBlockHeight: 200,
  });
  assert.equal(conf.confirmed, true);
  assert.equal(conf.slot, 483777999);

  // Imported wallet can claim a valid durable Relic sent to it even past initial 24h timestamp
  const importedClaimCheck = await verifyRelicOffline(payload, {
    expectedReceivers: [BOB_KP.publicKey.toBase58(), alice.vaultAddress],
    nowSeconds: 1_900_000_000,
    ignoreExpiry: true,
  });
  assert.equal(importedClaimCheck.valid, true);
});
