import fs from 'node:fs';
import path from 'node:path';
import {
  deriveWalletsFromMnemonic,
  generateNewSolanaMnemonic,
} from '../shared/relic.mjs';

export * from '../shared/relic.mjs';

export function createWalletRecord() {
  const mnemonic = generateNewSolanaMnemonic();
  const derived = deriveWalletsFromMnemonic(mnemonic);
  return {
    mnemonic: derived.mnemonic,
    address: derived.address,
    vaultAddress: derived.vaultAddress,
    secretKeyBase58: derived.secretKeyBase58,
    vaultSecretKeyBase58: derived.vaultSecretKeyBase58,
  };
}

export function loadJson(filePath, fallback = null) {
  if (!fs.existsSync(filePath)) return fallback;
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

export function saveJson(filePath, data) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2) + '\n', 'utf8');
}
