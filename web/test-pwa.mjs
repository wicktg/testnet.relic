import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { parseEther } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import {
  CHAIN_ID,
  DEFAULT_VAULT_ADDRESS,
  decodeVoucherPayload,
  encodeVoucherPayload,
  signVoucherOffline,
  verifyVoucherOffline,
} from '../shared/voucher.mjs';

const SENDER_PK = '0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80';
const RECEIVER_PK = '0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d';
const receiver = privateKeyToAccount(RECEIVER_PK);

test('Signed voucher JSON encode -> decode -> offline EIP-712 verify + replay block', async () => {
  const now = 1_800_000_000;
  const payload = await signVoucherOffline({
    privateKey: SENDER_PK,
    vaultAddress: DEFAULT_VAULT_ADDRESS,
    chainId: CHAIN_ID,
    receiver: receiver.address,
    amountWei: parseEther('0.0005'),
    nonce: 77n,
    expiry: BigInt(now + 600),
  });

  const encoded = encodeVoucherPayload(payload);
  const decodedPayload = decodeVoucherPayload(encoded);
  const seen = new Set();
  const res = await verifyVoucherOffline(decodedPayload, {
    expectedChainId: CHAIN_ID,
    expectedVault: DEFAULT_VAULT_ADDRESS,
    expectedReceiver: receiver.address,
    minTtlSeconds: 60,
    nowSeconds: now,
    seenNonces: seen,
    recordSeen: true,
  });

  assert.equal(res.valid, true);
  assert.equal(res.fingerprint, payload.fingerprint);
  assert.equal(res.voucher.amount, parseEther('0.0005'));

  const secondCheck = await verifyVoucherOffline(decodedPayload, {
    expectedChainId: CHAIN_ID,
    expectedVault: DEFAULT_VAULT_ADDRESS,
    expectedReceiver: receiver.address,
    minTtlSeconds: 60,
    nowSeconds: now,
    seenNonces: seen,
    recordSeen: true,
  });
  assert.equal(secondCheck.valid, false);
  assert.match(secondCheck.reason, /duplicate/i);
});

test('Next.js public PWA bundle includes manifest, icon, editorial assets, and sw.js', () => {
  const pubDir = path.resolve(process.cwd(), 'public');
  assert.ok(fs.existsSync(path.join(pubDir, 'manifest.webmanifest')), 'public/manifest.webmanifest exists');
  assert.ok(fs.existsSync(path.join(pubDir, 'icon.svg')), 'public/icon.svg exists');
  for (const img of [
    'hero-phone-portrait.jpg',
    'voucher-obsidian-card.jpg',
    'sim-collateral-card.jpg',
    'sim-hills-bg.jpg',
    'closing-sky-portrait.jpg',
    'horizon-beam.jpg',
  ]) {
    assert.ok(fs.existsSync(path.join(pubDir, 'images', img)), `public/images/${img} exists`);
  }

  const sw = fs.readFileSync(path.join(pubDir, 'sw.js'), 'utf8');
  assert.match(sw, /CORE_URLS/);
  assert.match(sw, /\/wallet/);
  assert.match(sw, /hero-phone-portrait\.jpg/);
});
