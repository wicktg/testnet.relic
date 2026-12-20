import { NextRequest, NextResponse } from 'next/server';
import { isValidSolanaAddress } from '@shared/relic.mjs';
import {
  cleanUsername,
  getDirectoryByAddress,
  getDirectoryUser,
  getStorageBackendMode,
  listDirectoryUsers,
  upsertDirectoryUser,
} from '@/lib/server-store';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  const q = cleanUsername(req.nextUrl.searchParams.get('q') || '');
  const addr = req.nextUrl.searchParams.get('address') || '';

  if (q) {
    const found = await getDirectoryUser(q);
    if (!found) {
      return NextResponse.json({ found: false, username: q, storageMode: getStorageBackendMode() });
    }
    return NextResponse.json({
      found: true,
      username: found.username,
      address: found.address,
      storageMode: getStorageBackendMode(),
    });
  }

  if (addr && isValidSolanaAddress(addr)) {
    const match = await getDirectoryByAddress(addr);
    return NextResponse.json(
      match ? { found: true, username: match.username, address: match.address } : { found: false }
    );
  }

  const users = await listDirectoryUsers();
  return NextResponse.json({ users, storageMode: getStorageBackendMode() });
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      username?: string;
      address?: string;
      authTimestamp?: number;
      authSignature?: string;
    };
    const res = await upsertDirectoryUser(String(body.username || ''), String(body.address || ''), {
      timestamp: Number(body.authTimestamp || 0),
      signature: String(body.authSignature || ''),
    });
    if (!res.ok) {
      return NextResponse.json({ error: res.error }, { status: res.status });
    }
    return NextResponse.json({
      ok: true,
      username: res.username,
      address: res.address,
      storageMode: getStorageBackendMode(),
    });
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }
}
