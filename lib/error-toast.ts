export function formatShortError(input: unknown): string {
  const raw = (input instanceof Error ? input.message : String(input || '')).trim();
  const lower = raw.toLowerCase();

  if (!raw) return 'Something went wrong. Try again.';
  if (lower.includes('incorrect password')) return 'Incorrect password. Please try again.';
  if (lower.includes('current password')) return 'Current password is incorrect.';
  if (lower.includes('at least 8')) return 'Use at least 8 characters.';
  if (lower.includes('do not match')) return 'Entered passwords do not match.';
  if (lower.includes('word #') || lower.includes('backup')) return 'Selected recovery words do not match.';
  if (lower.includes('private key') || lower.includes('12-word')) return 'Enter a valid phrase or private key.';
  if (lower.includes('receiver') || lower.includes('destination') || lower.includes('address')) {
    return 'Enter a valid 0x wallet address.';
  }
  if (lower.includes('insufficient') || lower.includes('exceeds balance')) {
    return 'Not enough ETH for this move.';
  }
  if (lower.includes('user rejected') || lower.includes('denied')) return 'Action was cancelled in wallet.';
  if (lower.includes('expired') || lower.includes('ttl')) return 'Payment voucher has already expired.';
  if (lower.includes('already') || lower.includes('replay') || lower.includes('nonce')) {
    return 'This payment was already used.';
  }
  if (lower.includes('signature') || lower.includes('invalid')) return 'Invalid payment or signature.';
  if (lower.includes('camera') || lower.includes('permission')) return 'Camera permission blocked. Check settings.';
  if (lower.includes('delay') || lower.includes('wait')) return 'Wait for 2 minute timer first.';
  if (lower.includes('no pending')) return 'No unlocked ETH ready to withdraw.';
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
