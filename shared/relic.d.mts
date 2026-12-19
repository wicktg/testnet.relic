import type { Connection, Keypair } from '@solana/web3.js';

export type RelicAsset = 'SOL' | 'USDC';

export const SOLANA_CLUSTER: 'devnet';
export const SOLANA_RPC_URL: string;
export const SOLANA_EXPLORER_URL: string;
export const SOLANA_FAUCET_URL: string;
export const USDC_FAUCET_URL: string;
export const USDC_MINT_DEVNET: string;
export const PROTOCOL_NAME: string;
export const PROTOCOL_VERSION: string;
export const PROTOCOL_NETWORK: string;
export const SUPPORTED_ASSETS: RelicAsset[];

export const ASSET_META: Record<
  RelicAsset,
  { symbol: RelicAsset; name: string; decimals: number; mint: string | null }
>;

export interface SolanaRelicBody {
  asset: RelicAsset;
  mint: string | null;
  decimals: number;
  sender: string;
  vault: string;
  receiver: string;
  amount: string;
  nonce: string;
  expiry: string;
}

export interface SolanaRelicPayload {
  protocol: string;
  version: string;
  network: string;
  asset: RelicAsset;
  mint: string | null;
  decimals: number;
  fingerprint: string;
  relic: SolanaRelicBody;
  signature: string;
  durableTxBase64: string | null;
}

export function generateNewSolanaMnemonic(): string;
export function isValidMnemonicPhrase(phrase: string): boolean;

export function deriveWalletsFromMnemonic(mnemonic: string): {
  mnemonic: string;
  mainKeypair: Keypair;
  vaultKeypair: Keypair;
  address: string;
  vaultAddress: string;
  secretKeyBase58: string;
  vaultSecretKeyBase58: string;
};

export function deriveWalletsFromSecretKey(secretInput: string): {
  mainKeypair: Keypair;
  vaultKeypair: Keypair;
  address: string;
  vaultAddress: string;
  secretKeyBase58: string;
  vaultSecretKeyBase58: string;
};

export function isValidSolanaAddress(value: string): boolean;
export function normalizeSolanaAddress(value: string): string;
export function parseAssetAmount(amountStr: string, asset?: RelicAsset): bigint;
export function formatAssetAmount(baseUnits: bigint | string | number, asset?: RelicAsset): string;
export function hashSha256Hex(input: string | Uint8Array): string;
export function nonceKey(vaultAddress: string, nonce: string | bigint): string;

export function signRelicOffline(args: {
  mainAddress?: string;
  vaultSecretKeyBase58: string;
  receiver: string;
  asset?: RelicAsset;
  amountBaseUnits: bigint | string;
  nonce: bigint | string;
  expiry: bigint | string;
  durableNonceAccount?: string | null;
  durableNonceValue?: string | null;
}): Promise<SolanaRelicPayload>;

export function verifyRelicOffline(
  payload: unknown,
  options?: {
    expectedNetwork?: string;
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
  nonceKey?: string;
  hasDurableTx?: boolean;
}>;

export function getSolanaConnection(rpcUrl?: string): Connection;

export function fetchSolanaWalletBalances(
  connection: Connection,
  ownerAddress: string
): Promise<{ solLamports: bigint; usdcBaseUnits: bigint }>;

export function fetchDurableNonceState(
  connection: Connection,
  nonceAccountAddress: string
): Promise<{ nonce: string; authority: string; lamports: bigint } | null>;

export function createVaultDurableNonceAccount(args: {
  connection: Connection;
  payerKeypair: Keypair;
  vaultKeypair: Keypair;
}): Promise<{
  nonceAccountAddress: string;
  durableNonceValue: string;
  signature: string;
}>;
