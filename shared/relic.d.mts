import type { Connection, Keypair, Transaction, TransactionInstruction } from '@solana/web3.js';

export type RelicAsset = 'SOL';
export type SolanaCluster = 'mainnet-beta' | 'devnet';

export const APP_DOMAIN: string;
export const APP_ORIGIN: string;
export const RELIC_COMPUTE_UNIT_LIMIT: number;
export const DEFAULT_PRIORITY_MICRO_LAMPORTS: number;
export const SOLANA_BASE_SIGNATURE_FEE_LAMPORTS: bigint;
export const RELIC_OFFLINE_TX_FEE_LAMPORTS: bigint;
export const RELIC_CLAIM_FEE_LAMPORTS: bigint;

export function getDeterministicTxFeeLamports(
  units?: number,
  microLamports?: number,
  signerCount?: number
): bigint;

export const SOLANA_CLUSTER: SolanaCluster;
export const SOLANA_RPC_URL: string;
export const SOLANA_EXPLORER_URL: string;
export const NONCE_ACCOUNT_LENGTH: number;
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

export function getServerSolanaRpcUrl(): string;
export function getClientSolanaRpcUrl(): string;
export function getExplorerTxUrl(signature: string): string;
export function getExplorerAddressUrl(address: string): string;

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

export function buildRegisterAuthMessage(username: string, address: string, timestamp: number): string;
export function buildClaimAuthMessage(
  relicId: string,
  claimTx: string,
  address: string,
  timestamp: number
): string;
export function buildAttachTxAuthMessage(
  relicId: string,
  address: string,
  timestamp: number
): string;
export function signAuthMessage(keypair: Keypair, message: string): string;
export function verifyAuthSignature(address: string, message: string, signatureBase58: string): boolean;

export function computeTransactionDigestHex(tx: Transaction): string;
export function computeRelicDigestHex(relicBody: SolanaRelicBody): string;

export function buildPriorityFeeInstructions(options?: {
  units?: number;
  microLamports?: number;
}): TransactionInstruction[];

export function estimatePriorityMicroLamports(
  connection: Connection,
  lockedWritableAccounts?: string[]
): Promise<number>;

export function buildSignedDurableRelicTx(args: {
  vaultKeypair: Keypair;
  receiverAddress: string;
  feePayerAddress?: string | null;
  asset?: RelicAsset;
  amountBaseUnits: bigint | string;
  nonceAccountAddress: string;
  durableNonceValue: string;
  priorityMicroLamports?: number;
  computeUnits?: number;
}): string;

export function signRelicOffline(args: {
  mainAddress?: string;
  vaultSecretKeyBase58: string;
  receiver: string;
  feePayerAddress?: string | null;
  asset?: RelicAsset;
  amountBaseUnits: bigint | string;
  nonce: bigint | string;
  expiry: bigint | string;
  durableNonceAccount?: string | null;
  durableNonceValue?: string | null;
  priorityMicroLamports?: number;
}): Promise<SolanaRelicPayload>;

export function verifyRelicOffline(
  payload: unknown,
  options?: {
    expectedNetwork?: string;
    expectedReceiver?: string | null;
    expectedReceivers?: string[] | null;
    minTtlSeconds?: number;
    nowSeconds?: number;
    seenNonces?: Set<string> | null;
    recordSeen?: boolean;
    ignoreExpiry?: boolean;
  }
): Promise<{
  valid: boolean;
  reason?: string;
  fingerprint?: string;
  nonceKey?: string;
  hasDurableTx?: boolean;
}>;

export function getSolanaConnection(rpcUrl?: string): Connection;

export function confirmTransactionHttp(
  connection: Connection,
  signature: string,
  options?: {
    timeoutMs?: number;
    pollIntervalMs?: number;
    lastValidBlockHeight?: number | null;
    rawTransaction?: Uint8Array | Buffer | null;
    rebroadcastIntervalMs?: number;
  }
): Promise<{
  confirmed: boolean;
  confirmationStatus: string;
  slot: number | null;
}>;

export function fetchSolanaWalletBalances(
  connection: Connection,
  ownerAddress: string
): Promise<{ solLamports: bigint }>;

export function fetchDurableNonceState(
  connection: Connection,
  nonceAccountAddress: string
): Promise<{ nonce: string; authority: string; lamports: bigint } | null>;

export function fetchVaultNoncePoolStates(
  connection: Connection,
  nonceAccountAddresses: string[]
): Promise<Map<string, { nonce: string; authority: string; lamports: bigint } | null>>;

export function createVaultDurableNonceAccount(args: {
  connection: Connection;
  payerKeypair: Keypair;
  vaultKeypair: Keypair;
}): Promise<{
  nonceAccountAddress: string;
  durableNonceValue: string;
  signature: string;
}>;

export function createVaultDurableNonceBatch(args: {
  connection: Connection;
  payerKeypair: Keypair;
  vaultKeypair: Keypair;
  count?: number;
  onBatchComplete?: ((completed: number, total: number) => void) | null;
}): Promise<{
  slots: { nonceAccountAddress: string; durableNonceValue: string }[];
  signatures: string[];
}>;
