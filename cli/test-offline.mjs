import test from 'node:test';
import assert from 'node:assert/strict';
import { privateKeyToAccount } from 'viem/accounts';
import { parseEther } from 'viem';
import {
  CHAIN_ID,
  signVoucherOffline,
  verifyVoucherOffline,
  voucherFingerprint,
  computeVoucherDigest,
} from './lib.mjs';

const SENDER_PK = '0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80';
const RECEIVER_PK = '0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d';
const VAULT = '0x1111111111111111111111111111111111111111';

const sender = privateKeyToAccount(SENDER_PK);
const receiver = privateKeyToAccount(RECEIVER_PK);

test('offline sign and verify succeeds with zero RPC and deterministic RLC fingerprint', async () => {
  const now = 1_800_000_000;
  const payload = await signVoucherOffline({
    privateKey: SENDER_PK,
    vaultAddress: VAULT,
    chainId: CHAIN_ID,
    receiver: receiver.address,
    amountWei: parseEther('0.005'),
    nonce: 1n,
    expiry: BigInt(now + 600),
  });

  assert.match(payload.fingerprint, /^RLC-[0-9A-F]{4}-[0-9A-F]{4}$/);
  assert.equal(payload.voucher.sender.toLowerCase(), sender.address.toLowerCase());

  const seen = new Set();
  const res = await verifyVoucherOffline(payload, {
    expectedChainId: CHAIN_ID,
    expectedVault: VAULT,
    expectedReceiver: receiver.address,
    minTtlSeconds: 60,
    nowSeconds: now,
    seenNonces: seen,
    recordSeen: true,
  });

  assert.equal(res.valid, true);
  assert.equal(res.fingerprint, payload.fingerprint);
  assert.equal(seen.size, 1);

  const expectedDigest = computeVoucherDigest(
    { name: 'Relic', version: '1', chainId: CHAIN_ID, verifyingContract: VAULT },
    {
      sender: sender.address,
      receiver: receiver.address,
      amount: parseEther('0.005'),
      nonce: 1n,
      expiry: BigInt(now + 600),
    }
  );
  assert.equal(voucherFingerprint(expectedDigest), payload.fingerprint);
});

test('offline verify rejects tampered amount, receiver, or chainId', async () => {
  const now = 1_800_000_000;
  const payload = await signVoucherOffline({
    privateKey: SENDER_PK,
    vaultAddress: VAULT,
    chainId: CHAIN_ID,
    receiver: receiver.address,
    amountWei: parseEther('0.001'),
    nonce: 2n,
    expiry: BigInt(now + 600),
  });

  const tamperedAmt = structuredClone(payload);
  tamperedAmt.voucher.amount = parseEther('0.009').toString();
  const r1 = await verifyVoucherOffline(tamperedAmt, { nowSeconds: now, expectedVault: VAULT });
  assert.equal(r1.valid, false);
  assert.match(r1.reason, /signature/i);

  const wrongChain = structuredClone(payload);
  wrongChain.chainId = 1;
  const r2 = await verifyVoucherOffline(wrongChain, { nowSeconds: now, expectedChainId: CHAIN_ID });
  assert.equal(r2.valid, false);
  assert.match(r2.reason, /chain/i);

  const r3 = await verifyVoucherOffline(payload, {
    nowSeconds: now,
    expectedReceiver: '0x2222222222222222222222222222222222222222',
  });
  assert.equal(r3.valid, false);
  assert.match(r3.reason, /receiver/i);
});

test('offline verify rejects expired or below-buffer vouchers', async () => {
  const now = 1_800_000_000;
  const payload = await signVoucherOffline({
    privateKey: SENDER_PK,
    vaultAddress: VAULT,
    chainId: CHAIN_ID,
    receiver: receiver.address,
    amountWei: parseEther('0.001'),
    nonce: 3n,
    expiry: BigInt(now + 30),
  });

  const tooShort = await verifyVoucherOffline(payload, { nowSeconds: now, minTtlSeconds: 60 });
  assert.equal(tooShort.valid, false);
  assert.match(tooShort.reason, /buffer|ttl/i);

  const expired = await verifyVoucherOffline(payload, { nowSeconds: now + 31, minTtlSeconds: 0 });
  assert.equal(expired.valid, false);
  assert.match(expired.reason, /expired/i);
});

test('offline verify catches duplicate nonce replay locally', async () => {
  const now = 1_800_000_000;
  const payload = await signVoucherOffline({
    privateKey: SENDER_PK,
    vaultAddress: VAULT,
    chainId: CHAIN_ID,
    receiver: receiver.address,
    amountWei: parseEther('0.001'),
    nonce: 99n,
    expiry: BigInt(now + 600),
  });

  const seen = new Set();
  const first = await verifyVoucherOffline(payload, {
    nowSeconds: now,
    seenNonces: seen,
    recordSeen: true,
  });
  assert.equal(first.valid, true);

  const replay = await verifyVoucherOffline(payload, {
    nowSeconds: now,
    seenNonces: seen,
    recordSeen: true,
  });
  assert.equal(replay.valid, false);
  assert.match(replay.reason, /duplicate|seen/i);
});
