import {
  defineChain,
  getAddress,
  hashTypedData,
  isAddress,
  verifyTypedData,
  zeroAddress,
} from 'viem';
import { privateKeyToAccount } from 'viem/accounts';

export const CHAIN_ID = 46630;
export const RPC_URL = 'https://rpc.testnet.chain.robinhood.com';
export const EXPLORER_URL = 'https://explorer.testnet.chain.robinhood.com';
export const FAUCET_URL = 'https://faucet.testnet.chain.robinhood.com';
export const DEFAULT_VAULT_ADDRESS = '0xf6bc71f9bd2f01f638d236f7e643707628dd28f8';

export const EIP712_DOMAIN_NAME = 'Relic';
export const EIP712_DOMAIN_VERSION = '1';

export const VOUCHER_TYPES = {
  Voucher: [
    { name: 'sender', type: 'address' },
    { name: 'receiver', type: 'address' },
    { name: 'amount', type: 'uint256' },
    { name: 'nonce', type: 'uint256' },
    { name: 'expiry', type: 'uint256' },
  ],
};

export const RELIC_VAULT_ABI = [
  {
    type: 'function',
    name: 'deposit',
    stateMutability: 'payable',
    inputs: [],
    outputs: [],
  },
  {
    type: 'function',
    name: 'redeem',
    stateMutability: 'nonpayable',
    inputs: [
      {
        name: 'voucher',
        type: 'tuple',
        components: [
          { name: 'sender', type: 'address' },
          { name: 'receiver', type: 'address' },
          { name: 'amount', type: 'uint256' },
          { name: 'nonce', type: 'uint256' },
          { name: 'expiry', type: 'uint256' },
        ],
      },
      { name: 'signature', type: 'bytes' },
    ],
    outputs: [],
  },
  {
    type: 'function',
    name: 'requestWithdraw',
    stateMutability: 'nonpayable',
    inputs: [{ name: 'amount', type: 'uint256' }],
    outputs: [],
  },
  {
    type: 'function',
    name: 'cancelWithdraw',
    stateMutability: 'nonpayable',
    inputs: [],
    outputs: [],
  },
  {
    type: 'function',
    name: 'executeWithdraw',
    stateMutability: 'nonpayable',
    inputs: [],
    outputs: [],
  },
  {
    type: 'function',
    name: 'balances',
    stateMutability: 'view',
    inputs: [{ name: '', type: 'address' }],
    outputs: [{ name: '', type: 'uint256' }],
  },
  {
    type: 'function',
    name: 'pendingWithdrawals',
    stateMutability: 'view',
    inputs: [{ name: '', type: 'address' }],
    outputs: [
      { name: 'amount', type: 'uint256' },
      { name: 'unlockTime', type: 'uint256' },
    ],
  },
  {
    type: 'function',
    name: 'withdrawDelay',
    stateMutability: 'view',
    inputs: [],
    outputs: [{ name: '', type: 'uint256' }],
  },
  {
    type: 'function',
    name: 'usedNonces',
    stateMutability: 'view',
    inputs: [
      { name: '', type: 'address' },
      { name: '', type: 'uint256' },
    ],
    outputs: [{ name: '', type: 'bool' }],
  },
];

export const robinhoodTestnet = defineChain({
  id: CHAIN_ID,
  name: 'Robinhood Chain Testnet',
  nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 },
  rpcUrls: {
    default: { http: [RPC_URL] },
  },
  blockExplorers: {
    default: { name: 'Robinhood Testnet Explorer', url: EXPLORER_URL },
  },
  testnet: true,
});

export function buildDomain(vaultAddress, chainId = CHAIN_ID) {
  return {
    name: EIP712_DOMAIN_NAME,
    version: EIP712_DOMAIN_VERSION,
    chainId: Number(chainId),
    verifyingContract: getAddress(vaultAddress),
  };
}

export function computeVoucherDigest(domain, voucher) {
  return hashTypedData({
    domain,
    types: VOUCHER_TYPES,
    primaryType: 'Voucher',
    message: voucher,
  });
}

export function voucherFingerprint(digest) {
  const hex = digest.slice(2, 10).toUpperCase();
  return `RLC-${hex.slice(0, 4)}-${hex.slice(4, 8)}`;
}

export function nonceKey(chainId, vaultAddress, sender, nonce) {
  return `${chainId}:${vaultAddress.toLowerCase()}:${sender.toLowerCase()}:${nonce.toString()}`;
}

export async function signVoucherOffline({
  privateKey,
  vaultAddress,
  chainId = CHAIN_ID,
  receiver,
  amountWei,
  nonce,
  expiry,
}) {
  if (!isAddress(vaultAddress)) throw new Error('Invalid vault address');
  if (!isAddress(receiver) || getAddress(receiver) === zeroAddress) {
    throw new Error('Invalid receiver address');
  }
  const amount = BigInt(amountWei);
  if (amount <= 0n) throw new Error('Voucher amount must be > 0');

  const account = privateKeyToAccount(privateKey);
  const normalizedVault = getAddress(vaultAddress);
  const normalizedReceiver = getAddress(receiver);
  const domain = buildDomain(normalizedVault, chainId);

  const message = {
    sender: account.address,
    receiver: normalizedReceiver,
    amount,
    nonce: BigInt(nonce),
    expiry: BigInt(expiry),
  };

  const digest = computeVoucherDigest(domain, message);
  const fingerprint = voucherFingerprint(digest);
  const signature = await account.signTypedData({
    domain,
    types: VOUCHER_TYPES,
    primaryType: 'Voucher',
    message,
  });

  return {
    protocol: EIP712_DOMAIN_NAME,
    version: EIP712_DOMAIN_VERSION,
    chainId: Number(chainId),
    vault: normalizedVault,
    fingerprint,
    voucher: {
      sender: message.sender,
      receiver: message.receiver,
      amount: message.amount.toString(),
      nonce: message.nonce.toString(),
      expiry: message.expiry.toString(),
    },
    signature,
  };
}

/**
 * @param {any} payload
 * @param {{
 *   expectedChainId?: number,
 *   expectedVault?: string | null,
 *   expectedReceiver?: string | null,
 *   minTtlSeconds?: number,
 *   nowSeconds?: number,
 *   seenNonces?: Set<string> | null,
 *   recordSeen?: boolean,
 * }} [options]
 */
export async function verifyVoucherOffline(
  payload,
  {
    expectedChainId = CHAIN_ID,
    expectedVault = null,
    expectedReceiver = null,
    minTtlSeconds = 60,
    nowSeconds = Math.floor(Date.now() / 1000),
    seenNonces = null,
    recordSeen = false,
  } = {}
) {
  if (!payload || typeof payload !== 'object' || !payload.voucher || !payload.signature) {
    return { valid: false, reason: 'Malformed voucher payload' };
  }

  if (Number(payload.chainId) !== Number(expectedChainId)) {
    return {
      valid: false,
      reason: `Wrong chainId: expected ${expectedChainId}, got ${payload.chainId}`,
    };
  }

  if (!isAddress(payload.vault || '')) {
    return { valid: false, reason: 'Invalid vault address' };
  }
  const vault = getAddress(payload.vault);
  if (expectedVault && vault.toLowerCase() !== getAddress(expectedVault).toLowerCase()) {
    return {
      valid: false,
      reason: `Wrong vault: expected ${getAddress(expectedVault)}, got ${vault}`,
    };
  }

  const raw = payload.voucher;
  if (!isAddress(raw.sender || '') || !isAddress(raw.receiver || '')) {
    return { valid: false, reason: 'Invalid sender or receiver address' };
  }

  const sender = getAddress(raw.sender);
  const receiver = getAddress(raw.receiver);
  if (sender === zeroAddress || receiver === zeroAddress) {
    return { valid: false, reason: 'Zero address not allowed' };
  }

  if (expectedReceiver && receiver.toLowerCase() !== getAddress(expectedReceiver).toLowerCase()) {
    return {
      valid: false,
      reason: `Wrong receiver: expected ${getAddress(expectedReceiver)}, got ${receiver}`,
    };
  }

  let amount;
  let nonce;
  let expiry;
  try {
    amount = BigInt(raw.amount);
    nonce = BigInt(raw.nonce);
    expiry = BigInt(raw.expiry);
  } catch {
    return { valid: false, reason: 'Invalid numeric field in voucher' };
  }

  if (amount <= 0n) {
    return { valid: false, reason: 'Voucher amount must be > 0' };
  }

  const now = BigInt(nowSeconds);
  if (expiry <= now) {
    return { valid: false, reason: 'Voucher expired' };
  }

  const remainingTtlSeconds = Number(expiry - now);
  if (remainingTtlSeconds < Number(minTtlSeconds)) {
    return {
      valid: false,
      reason: `Remaining TTL (${remainingTtlSeconds}s) is below safety buffer (${minTtlSeconds}s)`,
    };
  }

  const domain = buildDomain(vault, payload.chainId);
  const message = { sender, receiver, amount, nonce, expiry };
  const digest = computeVoucherDigest(domain, message);
  const fingerprint = voucherFingerprint(digest);

  const signatureValid = await verifyTypedData({
    address: sender,
    domain,
    types: VOUCHER_TYPES,
    primaryType: 'Voucher',
    message,
    signature: payload.signature,
  });

  if (!signatureValid) {
    return { valid: false, reason: 'Invalid EIP-712 signature' };
  }

  if (payload.fingerprint && payload.fingerprint !== fingerprint) {
    return { valid: false, reason: 'Fingerprint mismatch' };
  }

  const key = nonceKey(payload.chainId, vault, sender, nonce);
  if (seenNonces && seenNonces.has(key)) {
    return { valid: false, reason: 'Duplicate voucher nonce already seen locally' };
  }

  if (recordSeen && seenNonces) {
    seenNonces.add(key);
  }

  return {
    valid: true,
    fingerprint,
    digest,
    voucher: message,
    vault,
    chainId: Number(payload.chainId),
    remainingTtlSeconds,
  };
}

export function encodeVoucherPayload(payload) {
  return JSON.stringify(payload);
}

export function decodeVoucherPayload(rawText) {
  const trimmed = String(rawText || '').trim();
  if (!trimmed) throw new Error('Empty voucher text');
  const parsed = JSON.parse(trimmed);
  if (!parsed || typeof parsed !== 'object' || !parsed.voucher || !parsed.signature) {
    throw new Error('JSON is not a Relic voucher payload');
  }
  return parsed;
}
