const DEFAULT_WALLET_ACCESS_OPEN = false;

/**
 * Non-destructive feature gate for the /wallet UI route.
 * Set WALLET_ACCESS_ENABLED=true (or NEXT_PUBLIC_WALLET_ACCESS_ENABLED=true) in env
 * or flip DEFAULT_WALLET_ACCESS_OPEN to true to reopen full wallet access with zero
 * changes to keys, vaults, or Supabase tables.
 */
export function isWalletAccessEnabled(): boolean {
  const envVal =
    process.env.WALLET_ACCESS_ENABLED ?? process.env.NEXT_PUBLIC_WALLET_ACCESS_ENABLED;
  if (typeof envVal === 'string' && envVal.trim().length > 0) {
    return envVal.trim().toLowerCase() === 'true';
  }
  return DEFAULT_WALLET_ACCESS_OPEN;
}
