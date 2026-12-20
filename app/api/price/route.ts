import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

interface CachedPrice {
  usd: number;
  source: string;
  updatedAt: number;
}

const PRICE_GLOBAL = globalThis as typeof globalThis & {
  __relicSolPriceCache?: CachedPrice;
};

const CACHE_TTL_MS = 10_000;

async function fetchJsonWithTimeout(url: string, timeoutMs = 3500): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      cache: 'no-store',
      signal: controller.signal,
      headers: { accept: 'application/json' },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

async function fetchFromCoinbase(): Promise<CachedPrice | null> {
  try {
    const data = (await fetchJsonWithTimeout(
      'https://api.coinbase.com/v2/prices/SOL-USD/spot'
    )) as { data?: { amount?: string } };
    const usd = Number(data?.data?.amount);
    if (Number.isFinite(usd) && usd > 0) {
      return { usd, source: 'coinbase', updatedAt: Date.now() };
    }
  } catch {
    // Fallback to next source
  }
  return null;
}

async function fetchFromJupiter(): Promise<CachedPrice | null> {
  try {
    const solMint = 'So11111111111111111111111111111111111111112';
    const data = (await fetchJsonWithTimeout(
      `https://api.jup.ag/price/v2?ids=${solMint}`
    )) as { data?: Record<string, { price?: string | number }> };
    const usd = Number(data?.data?.[solMint]?.price);
    if (Number.isFinite(usd) && usd > 0) {
      return { usd, source: 'jupiter', updatedAt: Date.now() };
    }
  } catch {
    // Fallback to next source
  }
  return null;
}

async function fetchFromCoinGecko(): Promise<CachedPrice | null> {
  try {
    const data = (await fetchJsonWithTimeout(
      'https://api.coingecko.com/api/v3/simple/price?ids=solana&vs_currencies=usd'
    )) as { solana?: { usd?: number } };
    const usd = Number(data?.solana?.usd);
    if (Number.isFinite(usd) && usd > 0) {
      return { usd, source: 'coingecko', updatedAt: Date.now() };
    }
  } catch {
    // Fallback to next source
  }
  return null;
}

async function fetchFromBinance(): Promise<CachedPrice | null> {
  try {
    const data = (await fetchJsonWithTimeout(
      'https://api.binance.com/api/v3/ticker/price?symbol=SOLUSDT'
    )) as { price?: string };
    const usd = Number(data?.price);
    if (Number.isFinite(usd) && usd > 0) {
      return { usd, source: 'binance', updatedAt: Date.now() };
    }
  } catch {
    // Exhausted
  }
  return null;
}

async function resolveLatestSolPrice(): Promise<CachedPrice | null> {
  const now = Date.now();
  const cached = PRICE_GLOBAL.__relicSolPriceCache;
  if (cached && now - cached.updatedAt < CACHE_TTL_MS) {
    return cached;
  }

  // Query fast primary sources first, then fallbacks
  const live =
    (await fetchFromCoinbase()) ||
    (await fetchFromBinance()) ||
    (await fetchFromJupiter()) ||
    (await fetchFromCoinGecko());

  if (live) {
    PRICE_GLOBAL.__relicSolPriceCache = live;
    return live;
  }

  // Return stale cached price if upstream APIs temporarily rate-limited
  return cached || null;
}

export async function GET() {
  const price = await resolveLatestSolPrice();
  if (!price) {
    return NextResponse.json(
      { ok: false, usd: null, error: 'Price feed unavailable' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } }
    );
  }
  return NextResponse.json(
    {
      ok: true,
      asset: 'SOL',
      usd: price.usd,
      source: price.source,
      updatedAt: price.updatedAt,
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}
