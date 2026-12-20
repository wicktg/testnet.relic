const DEFAULT_WALLET_COMING_SOON = true;

/**
 * Controls whether clicking "Open Wallet" / "Open Mobile Wallet" on the website
 * shows a lightweight "Coming soon" popup notification instead of navigating to /wallet.
 * Flip DEFAULT_WALLET_COMING_SOON to false (or set NEXT_PUBLIC_WALLET_COMING_SOON=false)
 * to reopen wallet navigation anytime with zero impact to vaults or database.
 */
export function isWalletComingSoonOnly(): boolean {
  const envVal = process.env.NEXT_PUBLIC_WALLET_COMING_SOON;
  if (typeof envVal === 'string' && envVal.trim().length > 0) {
    return envVal.trim().toLowerCase() === 'true';
  }
  return DEFAULT_WALLET_COMING_SOON;
}
