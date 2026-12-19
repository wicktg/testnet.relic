import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Keypair } from '@solana/web3.js';
import {
  deriveWalletsFromMnemonic,
  parseAssetAmount,
  signRelicOffline,
  verifyRelicOffline,
} from '../shared/relic.mjs';

const sender = deriveWalletsFromMnemonic(
  'abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about'
);
const receiver = Keypair.generate();

test('Solana USDC & SOL Relic JSON encode -> decode -> Ed25519 verify + replay block', async () => {
  const now = 1_800_000_000;
  const payload = await signRelicOffline({
    mainAddress: sender.address,
    vaultSecretKeyBase58: sender.vaultSecretKeyBase58,
    receiver: receiver.publicKey.toBase58(),
    asset: 'USDC',
    amountBaseUnits: parseAssetAmount('10.25', 'USDC'),
    nonce: 77n,
    expiry: BigInt(now + 600),
  });

  const decoded = JSON.parse(JSON.stringify(payload));
  const seen = new Set();
  const res = await verifyRelicOffline(decoded, {
    expectedReceiver: receiver.publicKey.toBase58(),
    minTtlSeconds: 60,
    nowSeconds: now,
    seenNonces: seen,
    recordSeen: true,
  });

  assert.equal(res.valid, true);
  assert.equal(res.fingerprint, payload.fingerprint);
  assert.equal(BigInt(decoded.relic.amount), parseAssetAmount('10.25', 'USDC'));

  const replay = await verifyRelicOffline(decoded, {
    expectedReceiver: receiver.publicKey.toBase58(),
    minTtlSeconds: 60,
    nowSeconds: now,
    seenNonces: seen,
    recordSeen: true,
  });
  assert.equal(replay.valid, false);
  assert.match(replay.reason, /duplicate/i);
});

test('Next.js public PWA bundle includes manifest, icon, editorial assets, and sw.js', () => {
  const pubDir = path.resolve(process.cwd(), 'public');
  assert.ok(fs.existsSync(path.join(pubDir, 'manifest.webmanifest')), 'public/manifest.webmanifest exists');
  assert.ok(fs.existsSync(path.join(pubDir, 'icon.svg')), 'public/icon.svg exists');
  for (const img of [
    'hero-phone-portrait.jpg',
    'bento-step-lock.jpg',
    'bento-step-relic.jpg',
    'bento-step-settle.jpg',
    'mobile-only-relic.jpg',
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
