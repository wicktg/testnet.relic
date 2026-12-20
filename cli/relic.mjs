import fs from 'node:fs';
import path from 'node:path';
import { Keypair, LAMPORTS_PER_SOL, PublicKey, SystemProgram, Transaction } from '@solana/web3.js';
import bs58 from 'bs58';
import {
  SOLANA_CLUSTER,
  confirmTransactionHttp,
  createVaultDurableNonceAccount,
  createWalletRecord,
  fetchDurableNonceState,
  fetchSolanaWalletBalances,
  formatAssetAmount,
  getExplorerTxUrl,
  getServerSolanaRpcUrl,
  getSolanaConnection,
  loadJson,
  parseAssetAmount,
  saveJson,
  signRelicOffline,
  verifyRelicOffline,
} from './lib.mjs';

const ROOT_DIR = process.cwd();

function loadDotEnv() {
  for (const name of ['.env', '.env.local']) {
    const file = path.join(ROOT_DIR, name);
    if (!fs.existsSync(file)) continue;
    for (const rawLine of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#')) continue;
      const eq = line.indexOf('=');
      if (eq <= 0) continue;
      const key = line.slice(0, eq).trim();
      let val = line.slice(eq + 1).trim();
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      }
      if (!process.env[key]) {
        process.env[key] = val;
      }
    }
  }
}

loadDotEnv();
const STATE_DIR = path.join(ROOT_DIR, '.relic');
const WALLETS_FILE = path.join(STATE_DIR, 'solana-wallets.json');
const NONCES_FILE = path.join(STATE_DIR, 'solana-nonces.json');
const SEEN_NONCES_FILE = path.join(STATE_DIR, 'solana-seen-nonces.json');

function parseArgs(argv) {
  const positional = [];
  const flags = {};
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (token.startsWith('--')) {
      const key = token.slice(2);
      const next = argv[i + 1];
      if (!next || next.startsWith('--')) {
        flags[key] = true;
      } else {
        flags[key] = next;
        i++;
      }
    } else {
      positional.push(token);
    }
  }
  return { positional, flags };
}

function getWallets() {
  return loadJson(WALLETS_FILE, {});
}

function requireWallet(name) {
  const wallets = getWallets();
  if (!wallets[name]) {
    throw new Error(`Wallet "${name}" not found. Run: node cli/relic.mjs wallet create --name ${name}`);
  }
  return wallets[name];
}

async function main() {
  const { positional, flags } = parseArgs(process.argv.slice(2));
  const [cmd, sub] = positional;

  if (cmd === 'wallet' && sub === 'create') {
    const name = flags.name || 'sender';
    const wallets = getWallets();
    if (wallets[name] && !flags.force) {
      console.log(JSON.stringify({ name, address: wallets[name].address, vaultAddress: wallets[name].vaultAddress, note: 'already exists' }, null, 2));
      return;
    }
    const created = createWalletRecord();
    wallets[name] = created;
    saveJson(WALLETS_FILE, wallets);
    console.log(JSON.stringify({ name, address: created.address, vaultAddress: created.vaultAddress }, null, 2));
    return;
  }

  if (cmd === 'wallet' && sub === 'show') {
    const wallets = getWallets();
    const out = {};
    for (const [k, v] of Object.entries(wallets)) {
      out[k] = { address: v.address, vaultAddress: v.vaultAddress };
    }
    console.log(JSON.stringify(out, null, 2));
    return;
  }

  if (cmd === 'balance') {
    const name = flags.name || 'sender';
    const w = requireWallet(name);
    const conn = getSolanaConnection(flags.rpc || getServerSolanaRpcUrl());
    const [mainBal, vaultBal] = await Promise.all([
      fetchSolanaWalletBalances(conn, w.address),
      fetchSolanaWalletBalances(conn, w.vaultAddress),
    ]);
    console.log(
      JSON.stringify(
        {
          wallet: name,
          mainAddress: w.address,
          vaultAddress: w.vaultAddress,
          mainSol: formatAssetAmount(mainBal.solLamports, 'SOL'),
          vaultSol: formatAssetAmount(vaultBal.solLamports, 'SOL'),
        },
        null,
        2
      )
    );
    return;
  }

  if (cmd === 'airdrop') {
    const name = flags.name || 'sender';
    const amountSol = Number(flags.amount || '1');
    const w = requireWallet(name);
    const cluster = flags.cluster || process.env.SOLANA_CLUSTER || SOLANA_CLUSTER;
    if (cluster === 'mainnet-beta') {
      throw new Error('Airdrop is only available on devnet/testnet. Fund Mainnet wallets with real SOL.');
    }
    const conn = getSolanaConnection(flags.rpc || getServerSolanaRpcUrl());
    const sig = await conn.requestAirdrop(new PublicKey(w.address), Math.round(amountSol * LAMPORTS_PER_SOL));
    await confirmTransactionHttp(conn, sig);
    console.log(JSON.stringify({ ok: true, tx: sig, explorer: getExplorerTxUrl(sig) }, null, 2));
    return;
  }

  if (cmd === 'lock') {
    const name = flags.name || 'sender';
    const amount = flags.amount || '0.05';
    const w = requireWallet(name);
    const conn = getSolanaConnection(flags.rpc || getServerSolanaRpcUrl());
    const mainKp = Keypair.fromSecretKey(bs58.decode(w.secretKeyBase58));
    const vaultKp = Keypair.fromSecretKey(bs58.decode(w.vaultSecretKeyBase58));
    const units = parseAssetAmount(amount, 'SOL');

    const tx = new Transaction().add(
      SystemProgram.transfer({
        fromPubkey: mainKp.publicKey,
        toPubkey: vaultKp.publicKey,
        lamports: Number(units),
      })
    );

    const latest = await conn.getLatestBlockhash('confirmed');
    tx.recentBlockhash = latest.blockhash;
    tx.feePayer = mainKp.publicKey;
    tx.sign(mainKp);
    const sig = await conn.sendRawTransaction(tx.serialize(), { skipPreflight: false, preflightCommitment: 'confirmed', maxRetries: 5 });
    await confirmTransactionHttp(conn, sig, { lastValidBlockHeight: latest.lastValidBlockHeight });

    const nonces = loadJson(NONCES_FILE, {});
    if (!nonces[name]) {
      const nc = await createVaultDurableNonceAccount({ connection: conn, payerKeypair: mainKp, vaultKeypair: vaultKp });
      nonces[name] = nc;
      saveJson(NONCES_FILE, nonces);
    } else {
      const state = await fetchDurableNonceState(conn, nonces[name].nonceAccountAddress);
      if (state) {
        nonces[name].durableNonceValue = state.nonce;
        saveJson(NONCES_FILE, nonces);
      }
    }

    console.log(JSON.stringify({ ok: true, asset: 'SOL', amount, tx: sig, nonceAccount: nonces[name].nonceAccountAddress }, null, 2));
    return;
  }

  if (cmd === 'send-offline') {
    const name = flags.name || 'sender';
    const receiver = flags.to;
    const amount = flags.amount || '0.01';
    const outFile = flags.out || path.join(STATE_DIR, 'last-relic.json');
    const w = requireWallet(name);
    const nonces = loadJson(NONCES_FILE, {});
    const nc = nonces[name] || null;
    const payload = await signRelicOffline({
      mainAddress: w.address,
      vaultSecretKeyBase58: w.vaultSecretKeyBase58,
      receiver,
      asset: 'SOL',
      amountBaseUnits: parseAssetAmount(amount, 'SOL'),
      nonce: BigInt(flags.nonce || Date.now()),
      expiry: BigInt(Math.floor(Date.now() / 1000) + Number(flags.ttl || 86400)),
      durableNonceAccount: nc?.nonceAccountAddress || null,
      durableNonceValue: nc?.durableNonceValue || null,
    });
    saveJson(outFile, payload);
    console.log(JSON.stringify({ ok: true, outFile, fingerprint: payload.fingerprint, hasDurableTx: Boolean(payload.durableTxBase64) }, null, 2));
    return;
  }

  if (cmd === 'verify') {
    const file = positional[1] || flags.file || path.join(STATE_DIR, 'last-relic.json');
    const payload = JSON.parse(fs.readFileSync(file, 'utf8'));
    const seen = new Set(loadJson(SEEN_NONCES_FILE, []));
    const res = await verifyRelicOffline(payload, {
      expectedReceiver: flags.receiver || null,
      seenNonces: seen,
      recordSeen: Boolean(flags['record-seen']),
    });
    if (flags['record-seen'] && res.valid) {
      saveJson(SEEN_NONCES_FILE, [...seen]);
    }
    console.log(JSON.stringify(res, null, 2));
    if (!res.valid) process.exit(1);
    return;
  }

  if (cmd === 'claim') {
    const file = positional[1] || flags.file || path.join(STATE_DIR, 'last-relic.json');
    const payload = JSON.parse(fs.readFileSync(file, 'utf8'));
    const check = await verifyRelicOffline(payload);
    if (!check.valid) throw new Error(check.reason);
    if (!payload.durableTxBase64) throw new Error('Relic has no durableTxBase64 attached.');
    const conn = getSolanaConnection(flags.rpc || getServerSolanaRpcUrl());
    const sig = await conn.sendRawTransaction(Buffer.from(payload.durableTxBase64, 'base64'), { skipPreflight: false, preflightCommitment: 'confirmed', maxRetries: 5 });
    await confirmTransactionHttp(conn, sig);
    console.log(JSON.stringify({ ok: true, fingerprint: payload.fingerprint, tx: sig, explorer: getExplorerTxUrl(sig) }, null, 2));
    return;
  }

  console.log('Usage: node cli/relic.mjs <wallet create|wallet show|balance|airdrop|lock|send-offline|verify|claim>');
}

main().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
