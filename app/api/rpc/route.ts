import { NextRequest, NextResponse } from 'next/server';
import { SOLANA_CLUSTER, getServerSolanaRpcUrl } from '@shared/relic.mjs';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const ALLOWED_RPC_METHODS = new Set([
  'getBalance',
  'getLatestBlockhash',
  'getMinimumBalanceForRentExemption',
  'getAccountInfo',
  'getMultipleAccounts',
  'getFeeForMessage',
  'simulateTransaction',
  'sendTransaction',
  'getSignatureStatuses',
  'getTransaction',
  'getSlot',
  'getBlockHeight',
  'getRecentPrioritizationFees',
  'isBlockhashValid',
  'getHealth',
]);

function isAllowedRpcCall(item: unknown): boolean {
  if (!item || typeof item !== 'object') return false;
  const obj = item as { jsonrpc?: string; method?: string };
  return obj.jsonrpc === '2.0' && typeof obj.method === 'string' && ALLOWED_RPC_METHODS.has(obj.method);
}

export async function GET() {
  const hasHelius = Boolean((process.env.HELIUS_API_KEY || process.env.HELIUS_RPC_URL || '').trim());
  return NextResponse.json({
    ok: true,
    cluster: SOLANA_CLUSTER,
    provider: hasHelius ? 'helius' : 'public-rpc',
  });
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as unknown;
    const isValid = Array.isArray(body)
      ? body.length > 0 && body.length <= 20 && body.every(isAllowedRpcCall)
      : isAllowedRpcCall(body);

    if (!isValid) {
      return NextResponse.json(
        { jsonrpc: '2.0', error: { code: -32601, message: 'Method not allowed or malformed RPC request' }, id: null },
        { status: 400 }
      );
    }

    const upstreamUrl = getServerSolanaRpcUrl();
    const bodyText = JSON.stringify(body);
    const hasSendTx = Array.isArray(body)
      ? body.some((item) => (item as { method?: string })?.method === 'sendTransaction')
      : (body as { method?: string })?.method === 'sendTransaction';

    const shouldFanout =
      hasSendTx &&
      SOLANA_CLUSTER === 'mainnet-beta' &&
      !upstreamUrl.includes('api.mainnet-beta.solana.com');

    if (shouldFanout) {
      const [primaryRes, fallbackRes] = await Promise.allSettled([
        fetch(upstreamUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: bodyText,
          cache: 'no-store',
        }),
        fetch('https://api.mainnet-beta.solana.com', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: bodyText,
          cache: 'no-store',
        }),
      ]);

      const readRes = async (settled: PromiseSettledResult<Response>) => {
        if (settled.status !== 'fulfilled') return null;
        try {
          const text = await settled.value.text();
          return { status: settled.value.status, text };
        } catch {
          return null;
        }
      };

      const [primary, fallback] = await Promise.all([readRes(primaryRes), readRes(fallbackRes)]);
      if (primary && primary.status >= 200 && primary.status < 300) {
        try {
          const parsed = JSON.parse(primary.text) as { error?: unknown };
          if (!parsed?.error || !fallback || fallback.status < 200 || fallback.status >= 300) {
            return new NextResponse(primary.text, {
              status: primary.status,
              headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
            });
          }
        } catch {
          // Fallback check below
        }
      }
      if (fallback && fallback.status >= 200 && fallback.status < 300) {
        return new NextResponse(fallback.text, {
          status: fallback.status,
          headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
        });
      }
      if (primary) {
        return new NextResponse(primary.text, {
          status: primary.status,
          headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
        });
      }
    }

    const res = await fetch(upstreamUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: bodyText,
      cache: 'no-store',
    });

    const text = await res.text();
    return new NextResponse(text, {
      status: res.status,
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'no-store',
      },
    });
  } catch {
    return NextResponse.json(
      { jsonrpc: '2.0', error: { code: -32000, message: 'Upstream RPC unavailable' }, id: null },
      { status: 502 }
    );
  }
}
