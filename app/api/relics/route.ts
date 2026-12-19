import { NextRequest, NextResponse } from 'next/server';
import { getAddress, isAddress } from 'viem';
import { type RelayedRelic, readServerStore, writeServerStore } from '@/lib/server-store';

export const dynamic = 'force-dynamic';

export function GET(req: NextRequest) {
  const receiver = req.nextUrl.searchParams.get('receiver') || '';
  const sender = req.nextUrl.searchParams.get('sender') || '';
  const store = readServerStore();

  let list = store.relics;
  if (receiver && isAddress(receiver)) {
    const norm = getAddress(receiver).toLowerCase();
    list = list.filter((r) => r.receiver.toLowerCase() === norm);
  }
  if (sender && isAddress(sender)) {
    const norm = getAddress(sender).toLowerCase();
    list = list.filter((r) => r.sender.toLowerCase() === norm);
  }

  return NextResponse.json({
    relics: list.slice(0, 60),
    lastRelicNumber: store.lastRelicNumber,
  });
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as Partial<RelayedRelic>;
    if (!body.id || !body.relicName || !body.sender || !body.receiver || !body.payload) {
      return NextResponse.json({ error: 'Missing required Relic fields.' }, { status: 400 });
    }
    if (!isAddress(body.sender) || !isAddress(body.receiver)) {
      return NextResponse.json({ error: 'Invalid sender or receiver address.' }, { status: 400 });
    }

    const store = readServerStore();
    const exists = store.relics.some((r) => r.id === body.id);
    if (!exists) {
      const num = typeof body.relicNumber === 'number' ? body.relicNumber : Date.now() % 9000;
      const entry: RelayedRelic = {
        id: body.id,
        relicName: body.relicName,
        relicNumber: num,
        sender: getAddress(body.sender),
        receiver: getAddress(body.receiver),
        receiverUsername: body.receiverUsername,
        amountWei: String(body.amountWei || '0'),
        payload: body.payload,
        status: body.status === 'claimed' ? 'claimed' : 'pending',
        claimTx: body.claimTx,
        createdAt: body.createdAt || Date.now(),
      };
      store.relics.unshift(entry);
      store.relics = store.relics.slice(0, 200);
      if (num > store.lastRelicNumber) store.lastRelicNumber = num;
      writeServerStore(store);
    }

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: 'Could not store Relic.' }, { status: 400 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const body = (await req.json()) as { id?: string; status?: 'claimed'; claimTx?: string };
    if (!body.id) {
      return NextResponse.json({ error: 'Missing Relic id.' }, { status: 400 });
    }
    const store = readServerStore();
    const idx = store.relics.findIndex((r) => r.id === body.id);
    if (idx !== -1) {
      store.relics[idx] = {
        ...store.relics[idx],
        status: 'claimed',
        claimTx: body.claimTx || store.relics[idx].claimTx,
      };
      writeServerStore(store);
    }
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: 'Update failed.' }, { status: 400 });
  }
}
