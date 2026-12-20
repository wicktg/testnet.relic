import { NextRequest, NextResponse } from 'next/server';
import {
  type ActivityEventRecord,
  getStorageBackendMode,
  listActivityEvents,
  saveActivityBatch,
} from '@/lib/server-store';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  const address = req.nextUrl.searchParams.get('address') || undefined;
  const eventType = req.nextUrl.searchParams.get('eventType') || undefined;
  const category = req.nextUrl.searchParams.get('category') || undefined;
  const limit = Number(req.nextUrl.searchParams.get('limit') || '50');

  const events = await listActivityEvents({ address, eventType, category, limit });
  return NextResponse.json({
    events,
    storageMode: getStorageBackendMode(),
  });
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      events?: Array<Partial<ActivityEventRecord>>;
    } & Partial<ActivityEventRecord>;

    const batch = Array.isArray(body.events) ? body.events : [body];
    const res = await saveActivityBatch(batch);
    return NextResponse.json({
      ok: res.ok,
      count: res.count,
      storageMode: getStorageBackendMode(),
    });
  } catch {
    return NextResponse.json({ error: 'Invalid activity payload.' }, { status: 400 });
  }
}
