const PRICE_CACHE_KEY = 'relic:sol:price_usd:v1';

export interface SolPriceSnapshot {
  usd: number;
  source: string;
  updatedAt: number;
}

export function getCachedSolPrice(): SolPriceSnapshot | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(PRICE_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SolPriceSnapshot>;
    if (typeof parsed.usd === 'number' && Number.isFinite(parsed.usd) && parsed.usd > 0) {
      return {
        usd: parsed.usd,
        source: String(parsed.source || 'cache'),
        updatedAt: Number(parsed.updatedAt || Date.now()),
      };
    }
  } catch {
    // Ignore cache read error
  }
  return null;
}

export async function fetchLiveSolPrice(): Promise<SolPriceSnapshot | null> {
  if (typeof window === 'undefined') return null;
  try {
    const res = await fetch('/api/price', { cache: 'no-store' });
    if (!res.ok) return getCachedSolPrice();
    const data = (await res.json()) as {
      ok?: boolean;
      usd?: number;
      source?: string;
      updatedAt?: number;
    };
    if (data?.ok && typeof data.usd === 'number' && Number.isFinite(data.usd) && data.usd > 0) {
      const snap: SolPriceSnapshot = {
        usd: data.usd,
        source: String(data.source || 'live'),
        updatedAt: Number(data.updatedAt || Date.now()),
      };
      try {
        localStorage.setItem(PRICE_CACHE_KEY, JSON.stringify(snap));
      } catch {
        // Ignore quota errors
      }
      return snap;
    }
  } catch {
    // Offline: return last synced price snapshot
  }
  return getCachedSolPrice();
}

export function formatUsdEstimate(
  solAmountInput: number | string | bigint | null | undefined,
  solUsdPrice: number | null | undefined,
  options?: { isLamports?: boolean; withTilde?: boolean }
): string | null {
  if (!solUsdPrice || !Number.isFinite(solUsdPrice) || solUsdPrice <= 0) return null;

  let solNum = 0;
  if (typeof solAmountInput === 'bigint') {
    solNum = options?.isLamports === false ? Number(solAmountInput) : Number(solAmountInput) / 1e9;
  } else if (typeof solAmountInput === 'string') {
    solNum = Number(solAmountInput);
  } else if (typeof solAmountInput === 'number') {
    solNum = solAmountInput;
  }

  if (!Number.isFinite(solNum) || solNum < 0) return null;

  const prefix = options?.withTilde ? '~' : '';
  const usdVal = solNum * solUsdPrice;

  if (usdVal === 0) return `${prefix}$0.00`;
  if (usdVal < 0.01) return '<$0.01';
  if (usdVal < 1000) {
    return `${prefix}$${usdVal.toFixed(2)}`;
  }
  return `${prefix}$${usdVal.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatSpotUsdPrice(solUsdPrice: number | null | undefined): string | null {
  if (!solUsdPrice || !Number.isFinite(solUsdPrice) || solUsdPrice <= 0) return null;
  return `$${solUsdPrice.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}
