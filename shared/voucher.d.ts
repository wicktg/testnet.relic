import type { Chain } from 'viem';

export const CHAIN_ID: number;
export const RPC_URL: string;
export const EXPLORER_URL: string;
export const FAUCET_URL: string;
export const DEFAULT_VAULT_ADDRESS: `0x${string}`;
export const EIP712_DOMAIN_NAME: string;
export const EIP712_DOMAIN_VERSION: string;
export const VOUCHER_TYPES: Record<string, readonly { name: string; type: string }[]>;
export const RELIC_VAULT_ABI: readonly Record<string, unknown>[];
export const robinhoodTestnet: Chain;

export function buildDomain(
  vaultAddress: string,
  chainId?: number
): {
  name: string;
  version: string;
  chainId: number;
  verifyingContract: `0x${string}`;
};

export function computeVoucherDigest(domain: Record<string, unknown>, voucher: Record<string, unknown>): `0x${string}`;
export function voucherFingerprint(digest: string): string;
export function nonceKey(chainId: number | string, vaultAddress: string, sender: string, nonce: bigint | string | number): string;

export function signVoucherOffline(args: {
  privateKey: `0x${string}`;
  vaultAddress: string;
  chainId?: number;
  receiver: string;
  amountWei: bigint | string | number;
  nonce: bigint | string | number;
  expiry: bigint | string | number;
}): Promise<{
  protocol: string;
  version: string;
  chainId: number;
  vault: `0x${string}`;
  fingerprint: string;
  voucher: {
    sender: `0x${string}`;
    receiver: `0x${string}`;
    amount: string;
    nonce: string;
    expiry: string;
  };
  signature: `0x${string}`;
}>;

export function verifyVoucherOffline(
  payload: Record<string, unknown>,
  options?: {
    expectedChainId?: number;
    expectedVault?: string | null;
    expectedReceiver?: string | null;
    minTtlSeconds?: number;
    nowSeconds?: number;
    seenNonces?: Set<string> | null;
    recordSeen?: boolean;
  }
): Promise<{
  valid: boolean;
  reason?: string;
  fingerprint?: string;
  digest?: `0x${string}`;
  voucher?: {
    sender: `0x${string}`;
    receiver: `0x${string}`;
    amount: bigint;
    nonce: bigint;
    expiry: bigint;
  };
  vault?: `0x${string}`;
  chainId?: number;
  remainingTtlSeconds?: number;
}>;

export function encodeVoucherPayload(payload: unknown): string;
export function decodeVoucherPayload(rawText: string): Record<string, unknown>;
