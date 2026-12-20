import { NextRequest, NextResponse } from 'next/server';
import {
  getStorageBackendMode,
  listRelics,
  markRelicClaimed,
  type RelayedRelic,
  saveRelayedRelic,
} from '@/lib/server-store';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  const receiver = req.nextUrl.searchParams.get('receiver') || '';
  const sender = req.nextUrl.searchParams.get('sender') || '';
  const data = await listRelics({ receiver, sender });
  return NextResponse.json({
    ...data,
    storageMode: getStorageBackendMode(),
  });
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as Partial<RelayedRelic>;
    const res = await saveRelayedRelic(body);
    if (!res.ok) {
      return NextResponse.json({ error: res.error }, { status: res.status });
    }
    return NextResponse.json({ ok: true, storageMode: getStorageBackendMode() });
  } catch {
    return NextResponse.json({ error: 'Could not store Relic.' }, { status: 400 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      id?: string;
      claimTx?: string;
      signer?: string;
      authTimestamp?: number;
      authSignature?: string;
    };
    if (!body.id) {
      return NextResponse.json({ error: 'Missing Relic id.' }, { status: 400 });
    }
    const res = await markRelicClaimed(body.id, body.claimTx, {
      signer: body.signer,
      timestamp: body.authTimestamp,
      signature: body.authSignature,
    });
    if (!res.ok) {
      return NextResponse.json({ error: res.error }, { status: res.status });
    }
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: 'Update failed.' }, { status: 400 });
  }
}
