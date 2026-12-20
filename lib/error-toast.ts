export function formatShortError(input: unknown): string {
  const raw = (input instanceof Error ? input.message : String(input || '')).trim();
  const extraLogs =
    input && typeof input === 'object' && 'logs' in input && Array.isArray((input as { logs?: unknown }).logs)
      ? (input as { logs: unknown[] }).logs.join(' ')
      : '';
  const lower = `${raw} ${extraLogs}`.toLowerCase();

  if (!raw) return 'Something went wrong. Try again.';
  if (lower.includes('fingerprint did not match') || lower.includes('biometric')) {
    return 'Fingerprint did not match.';
  }
  if (lower.includes('requires https')) {
    return 'Fingerprint requires HTTPS (userelic.xyz).';
  }
  if (lower.includes('fingerprint setup was cancelled')) {
    return 'Fingerprint setup was cancelled.';
  }
  if (lower.includes('fingerprint')) {
    return raw;
  }
  if (lower.includes('incorrect password')) return 'Incorrect password. Please try again.';
  if (lower.includes('current password')) return 'Current password is incorrect.';
  if (lower.includes('at least 8')) return 'Use at least 8 characters.';
  if (lower.includes('do not match')) return 'Entered passwords do not match.';
  if (lower.includes('word #') || lower.includes('backup')) return 'Selected recovery words do not match.';
  if (lower.includes('private key') || lower.includes('12-word') || lower.includes('base58')) {
    return 'Enter a valid phrase or Solana key.';
  }
  if (lower.includes('receiver') || lower.includes('destination') || lower.includes('solana address') || lower.includes('invalid public key')) {
    return 'Enter a valid Solana wallet address.';
  }
  if (
    lower.includes('sender vault') ||
    lower.includes('sender nonce') ||
    lower.includes('relic nonce') ||
    lower.includes('claim fee') ||
    lower.includes('offline vault') ||
    lower.includes('leave 0.0004 sol')
  ) {
    return raw.endsWith('.') ? raw : `${raw}.`;
  }
  if (
    lower.includes('insufficientfundsforrent') ||
    lower.includes('funds for rent') ||
    lower.includes('rent exempt')
  ) {
    return 'Leave 0.0004 SOL for Solana rent.';
  }
  if (lower.includes('attempt to debit') || lower.includes('prior credit')) {
    return 'Not enough SOL in wallet.';
  }
  if (lower.includes('invalidaccountforfee')) {
    return 'Sender vault lacks SOL for fee.';
  }
  if (
    lower.includes('insufficient') ||
    lower.includes('exceeds') ||
    lower.includes('0x1') ||
    lower.includes('custom(1)') ||
    lower.includes('"custom":1')
  ) {
    return 'Not enough SOL balance.';
  }
  if (lower.includes('429') || lower.includes('airdrop') || lower.includes('rate limit')) {
    return 'Solana RPC busy. Try again shortly.';
  }
  if (lower.includes('401') || lower.includes('verification') || lower.includes('signature required')) {
    return 'Wallet verification failed.';
  }
  if (lower.includes('failed on-chain')) {
    return 'Transaction failed on Solana.';
  }
  if (
    lower.includes('blockhash') ||
    lower.includes('block height') ||
    lower.includes('blockheight') ||
    lower.includes('transactionexpired') ||
    lower.includes('was not confirmed') ||
    lower.includes('timed out')
  ) {
    return 'Transaction check timed out. Retry.';
  }
  if (lower.includes('relic has already expired') || lower.includes('relic expires within') || lower.includes('ttl')) {
    return 'This Relic has already expired.';
  }
  if (lower.includes('already') || lower.includes('replay') || lower.includes('nonce')) {
    return 'Relic already claimed or used.';
  }
  if (lower.includes('signature') || lower.includes('invalid')) return 'Invalid Relic or signature.';
  if (lower.includes('amount') || lower.includes('zero')) return 'Enter an amount greater than zero.';
  if (lower.includes('network') || lower.includes('fetch') || lower.includes('offline')) {
    return 'No internet connection right now.';
  }

  const clean = raw
    .replace(/https?:\/\/\S+/g, '')
    .replace(/[^a-zA-Z0-9\s.'-]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 7)
    .join(' ');

  if (!clean) return 'Action failed. Please try again.';
  return clean.endsWith('.') ? clean : `${clean}.`;
}
