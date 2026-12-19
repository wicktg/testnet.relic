import fs from 'node:fs';
import path from 'node:path';
import {
  createPublicClient,
  createWalletClient,
  formatEther,
  http,
  parseEther,
} from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import {
  CHAIN_ID,
  EXPLORER_URL,
  FAUCET_URL,
  RPC_URL,
  createWalletRecord,
  loadJson,
  loadVaultArtifact,
  nonceKey,
  robinhoodTestnet,
  saveJson,
  signVoucherOffline,
  verifyVoucherOffline,
} from './lib.mjs';

const ROOT_DIR = process.cwd();
const STATE_DIR = path.join(ROOT_DIR, '.relic');
const WALLETS_FILE = path.join(STATE_DIR, 'wallets.json');
const DEPLOYMENT_FILE = path.join(STATE_DIR, 'deployment.json');
const SEEN_NONCES_FILE = path.join(STATE_DIR, 'seen-nonces.json');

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
    throw new Error(`Wallet "${name}" not found. Run: node cli/relic.mjs wallet create`);
  }
  return wallets[name];
}

function requireDeployment() {
  const dep = loadJson(DEPLOYMENT_FILE);
  if (!dep?.address) {
    throw new Error('No RelicVault deployment found. Run: node cli/relic.mjs deploy');
  }
  return dep;
}

function clientsFor(walletRecord) {
  const account = privateKeyToAccount(walletRecord.privateKey);
  const transport = http(RPC_URL);
  const publicClient = createPublicClient({ chain: robinhoodTestnet, transport });
  const walletClient = createWalletClient({ account, chain: robinhoodTestnet, transport });
  return { account, publicClient, walletClient };
}

function publicOnlyClient() {
  return createPublicClient({ chain: robinhoodTestnet, transport: http(RPC_URL) });
}

async function cmdWallet(sub, flags) {
  const wallets = getWallets();

  if (sub === 'create') {
    const names = flags.name ? [flags.name] : ['sender', 'receiver'];
    for (const name of names) {
      if (wallets[name] && !flags.force) {
        console.log(`${name}: ${wallets[name].address} (existing; pass --force to rotate)`);
      } else {
        wallets[name] = createWalletRecord();
        console.log(`${name}: ${wallets[name].address} (created)`);
      }
    }
    saveJson(WALLETS_FILE, wallets);
    console.log(`Stored keys safely in .relic/wallets.json (gitignored).`);
    return;
  }

  if (sub === 'balance') {
    const client = publicOnlyClient();
    const entries = Object.entries(wallets);
    if (entries.length === 0) throw new Error('No wallets created yet.');
    for (const [name, w] of entries) {
      const bal = await client.getBalance({ address: w.address });
      console.log(`${name} (${w.address}): ${formatEther(bal)} ETH`);
    }
    return;
  }

  if (sub === 'show') {
    for (const [name, w] of Object.entries(wallets)) {
      console.log(`${name}: ${w.address}`);
    }
    return;
  }

  throw new Error(`Unknown wallet subcommand "${sub}". Use: create | balance | show. Faucet: ${FAUCET_URL}`);
}

async function cmdDeploy(flags) {
  const deployer = requireWallet(flags.as || 'sender');
  const delaySec = BigInt(flags.delay ?? 120);
  const { abi, bytecode } = loadVaultArtifact(ROOT_DIR);
  const { publicClient, walletClient, account } = clientsFor(deployer);

  console.log(`Deploying RelicVault (withdrawDelay=${delaySec}s) from ${account.address} on chain ${CHAIN_ID}...`);
  const hash = await walletClient.deployContract({
    abi,
    bytecode,
    args: [delaySec],
  });
  const receipt = await publicClient.waitForTransactionReceipt({ hash });
  const deployment = {
    chainId: CHAIN_ID,
    address: receipt.contractAddress,
    withdrawDelay: delaySec.toString(),
    deployTx: hash,
    deployer: account.address,
  };
  saveJson(DEPLOYMENT_FILE, deployment);
  console.log(`RelicVault deployed at: ${deployment.address}`);
  console.log(`Explorer: ${EXPLORER_URL}/address/${deployment.address}`);
}

async function cmdDeposit(flags) {
  if (!flags.amount) throw new Error('Missing --amount <eth>');
  const sender = requireWallet(flags.as || 'sender');
  const dep = requireDeployment();
  const { abi } = loadVaultArtifact(ROOT_DIR);
  const { publicClient, walletClient } = clientsFor(sender);

  const value = parseEther(String(flags.amount));
  const hash = await walletClient.writeContract({
    address: dep.address,
    abi,
    functionName: 'deposit',
    value,
  });
  await publicClient.waitForTransactionReceipt({ hash });
  const vaultBal = await publicClient.readContract({
    address: dep.address,
    abi,
    functionName: 'balances',
    args: [sender.address],
  });
  console.log(`Deposited ${flags.amount} ETH (tx: ${EXPLORER_URL}/tx/${hash})`);
  console.log(`Vault balance for ${sender.address}: ${formatEther(vaultBal)} ETH`);
}

async function cmdForge(flags) {
  // Strictly offline: no RPC client instantiated here.
  const sender = requireWallet(flags.as || 'sender');
  const wallets = getWallets();
  const receiverAddr = flags.to || wallets.receiver?.address;
  if (!receiverAddr) throw new Error('Missing --to <address> (or create a receiver wallet)');
  if (!flags.amount) throw new Error('Missing --amount <eth>');

  const dep = loadJson(DEPLOYMENT_FILE);
  const vaultAddress = flags.vault || dep?.address;
  if (!vaultAddress) throw new Error('Missing --vault <address> or existing deployment');

  const ttl = Number(flags.ttl ?? 600);
  const now = Math.floor(Date.now() / 1000);
  const nonce = flags.nonce !== undefined ? BigInt(flags.nonce) : BigInt(Date.now());
  const expiry = BigInt(now + ttl);

  const payload = await signVoucherOffline({
    privateKey: sender.privateKey,
    vaultAddress,
    chainId: CHAIN_ID,
    receiver: receiverAddr,
    amountWei: parseEther(String(flags.amount)),
    nonce,
    expiry,
  });

  const outPath = flags.out || path.join(STATE_DIR, `voucher-${nonce.toString()}.json`);
  saveJson(outPath, payload);

  console.log(`[OFFLINE] Forged Relic voucher ${payload.fingerprint}`);
  console.log(`  From:    ${payload.voucher.sender}`);
  console.log(`  To:      ${payload.voucher.receiver}`);
  console.log(`  Amount:  ${flags.amount} ETH`);
  console.log(`  Nonce:   ${payload.voucher.nonce}`);
  console.log(`  Expiry:  ${new Date(Number(expiry) * 1000).toISOString()} (${ttl}s TTL)`);
  console.log(`  Saved:   ${outPath}`);
}

async function cmdInspect(filePath, flags) {
  // Strictly offline: verifies EIP-712 signature, bounds, and local replay cache with zero RPC.
  if (!filePath) throw new Error('Usage: relic inspect <voucher-file.json>');
  const payload = JSON.parse(fs.readFileSync(filePath, 'utf8'));
  const dep = loadJson(DEPLOYMENT_FILE);
  const seenList = loadJson(SEEN_NONCES_FILE, []);
  const seenSet = new Set(seenList);

  const result = await verifyVoucherOffline(payload, {
    expectedChainId: CHAIN_ID,
    expectedVault: flags.vault || dep?.address || null,
    expectedReceiver: flags.receiver || null,
    minTtlSeconds: Number(flags['min-ttl'] ?? 60),
    seenNonces: seenSet,
    recordSeen: Boolean(flags.accept),
  });

  if (!result.valid) {
    console.error(`[OFFLINE] INVALID voucher: ${result.reason}`);
    process.exitCode = 1;
    return;
  }

  if (flags.accept) {
    saveJson(SEEN_NONCES_FILE, [...seenSet]);
  }

  console.log(`[OFFLINE] VALID voucher ${result.fingerprint}`);
  console.log(`  Sender:    ${result.voucher.sender}`);
  console.log(`  Receiver:  ${result.voucher.receiver}`);
  console.log(`  Amount:    ${formatEther(result.voucher.amount)} ETH`);
  console.log(`  Nonce:     ${result.voucher.nonce.toString()}`);
  console.log(`  TTL left:  ${result.remainingTtlSeconds}s`);
  console.log(`  Local cache: ${flags.accept ? 'recorded as accepted' : 'check-only (pass --accept to lock locally)'}`);
}

async function cmdClaim(filePath, flags) {
  if (!filePath) throw new Error('Usage: relic claim <voucher-file.json> [--as sender|receiver]');
  const payload = JSON.parse(fs.readFileSync(filePath, 'utf8'));
  const caller = requireWallet(flags.as || 'receiver');
  const { abi } = loadVaultArtifact(ROOT_DIR);
  const { publicClient, walletClient } = clientsFor(caller);

  const voucherArg = {
    sender: payload.voucher.sender,
    receiver: payload.voucher.receiver,
    amount: BigInt(payload.voucher.amount),
    nonce: BigInt(payload.voucher.nonce),
    expiry: BigInt(payload.voucher.expiry),
  };

  console.log(`Claiming voucher ${payload.fingerprint} on-chain as ${flags.as || 'receiver'} (${caller.address})...`);
  const hash = await walletClient.writeContract({
    address: payload.vault,
    abi,
    functionName: 'redeem',
    args: [voucherArg, payload.signature],
  });
  await publicClient.waitForTransactionReceipt({ hash });
  console.log(`Claimed ${formatEther(voucherArg.amount)} ETH -> ${voucherArg.receiver}`);
  console.log(`Tx: ${EXPLORER_URL}/tx/${hash}`);

  // Also ensure local cache marks redeemed nonce if present
  const seenList = loadJson(SEEN_NONCES_FILE, []);
  const key = nonceKey(payload.chainId, payload.vault, voucherArg.sender, voucherArg.nonce);
  if (!seenList.includes(key)) {
    seenList.push(key);
    saveJson(SEEN_NONCES_FILE, seenList);
  }
}

async function cmdWithdraw(sub, flags) {
  const sender = requireWallet(flags.as || 'sender');
  const dep = requireDeployment();
  const { abi } = loadVaultArtifact(ROOT_DIR);
  const { publicClient, walletClient } = clientsFor(sender);

  if (sub === 'request') {
    if (!flags.amount) throw new Error('Missing --amount <eth>');
    const hash = await walletClient.writeContract({
      address: dep.address,
      abi,
      functionName: 'requestWithdraw',
      args: [parseEther(String(flags.amount))],
    });
    await publicClient.waitForTransactionReceipt({ hash });
    const [, unlockTime] = await publicClient.readContract({
      address: dep.address,
      abi,
      functionName: 'pendingWithdrawals',
      args: [sender.address],
    });
    console.log(`Withdrawal requested (unlocks at ${new Date(Number(unlockTime) * 1000).toISOString()})`);
    console.log(`Tx: ${EXPLORER_URL}/tx/${hash}`);
    return;
  }

  if (sub === 'cancel') {
    const hash = await walletClient.writeContract({
      address: dep.address,
      abi,
      functionName: 'cancelWithdraw',
    });
    await publicClient.waitForTransactionReceipt({ hash });
    console.log(`Withdrawal cancelled. Tx: ${EXPLORER_URL}/tx/${hash}`);
    return;
  }

  if (sub === 'execute') {
    const hash = await walletClient.writeContract({
      address: dep.address,
      abi,
      functionName: 'executeWithdraw',
    });
    await publicClient.waitForTransactionReceipt({ hash });
    console.log(`Withdrawal executed. Tx: ${EXPLORER_URL}/tx/${hash}`);
    return;
  }

  throw new Error(`Unknown withdraw subcommand "${sub}". Use: request | cancel | execute`);
}

async function cmdStatus(flags) {
  const dep = requireDeployment();
  const wallets = getWallets();
  const target = flags.addr || wallets.sender?.address;
  if (!target) throw new Error('Missing --addr or sender wallet');

  const { abi } = loadVaultArtifact(ROOT_DIR);
  const client = publicOnlyClient();

  const [vaultBal, pending, delay, eoaBal] = await Promise.all([
    client.readContract({ address: dep.address, abi, functionName: 'balances', args: [target] }),
    client.readContract({ address: dep.address, abi, functionName: 'pendingWithdrawals', args: [target] }),
    client.readContract({ address: dep.address, abi, functionName: 'withdrawDelay' }),
    client.getBalance({ address: target }),
  ]);

  console.log(`RelicVault:   ${dep.address} (delay=${delay.toString()}s)`);
  console.log(`Account:      ${target}`);
  console.log(`EOA Balance:  ${formatEther(eoaBal)} ETH`);
  console.log(`Vault Locked: ${formatEther(vaultBal)} ETH`);
  console.log(
    `Pending Exit: ${formatEther(pending[0])} ETH` +
      (pending[0] > 0n ? ` (unlocks ${new Date(Number(pending[1]) * 1000).toISOString()})` : '')
  );
}

async function main() {
  const { positional, flags } = parseArgs(process.argv.slice(2));
  const [cmd, sub] = positional;

  switch (cmd) {
    case 'wallet':
      await cmdWallet(sub, flags);
      break;
    case 'deploy':
      await cmdDeploy(flags);
      break;
    case 'deposit':
      await cmdDeposit(flags);
      break;
    case 'forge':
      await cmdForge(flags);
      break;
    case 'inspect':
      await cmdInspect(sub, flags);
      break;
    case 'claim':
      await cmdClaim(sub, flags);
      break;
    case 'withdraw':
      await cmdWithdraw(sub, flags);
      break;
    case 'status':
      await cmdStatus(flags);
      break;
    default:
      console.log(`Relic CLI (Robinhood Chain Testnet ${CHAIN_ID})
Commands:
  wallet create | balance | show
  deploy [--delay 120]
  deposit --amount <eth>
  forge --to <addr> --amount <eth> [--ttl 600] [--nonce <n>] [--out <file>]
  inspect <file> [--receiver <addr>] [--min-ttl 60] [--accept]
  claim <file> [--as receiver|sender]
  withdraw request --amount <eth> | cancel | execute
  status [--addr <addr>]`);
  }
}

main().catch((err) => {
  console.error(`Error: ${err.shortMessage || err.message}`);
  process.exitCode = 1;
});
