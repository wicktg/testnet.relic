import { NextRequest, NextResponse } from 'next/server';
import { getAddress, isAddress } from 'viem';
import { readServerStore, writeServerStore } from '@/lib/server-store';

export const dynamic = 'force-dynamic';

function cleanUsername(raw: string): string {
  return String(raw || '')
    .trim()
    .replace(/^@+/, '')
    .toLowerCase();
}

export function GET(req: NextRequest) {
  const q = cleanUsername(req.nextUrl.searchParams.get('q') || '');
  const addr = req.nextUrl.searchParams.get('address') || '';
  const store = readServerStore();

  if (q) {
    const found = store.users[q];
    if (!found) {
      return NextResponse.json({ found: false, username: q });
    }
    return NextResponse.json({ found: true, username: found.username, address: found.address });
  }

  if (addr && isAddress(addr)) {
    const norm = getAddress(addr).toLowerCase();
    const match = Object.values(store.users).find((u) => u.address.toLowerCase() === norm);
    return NextResponse.json(
      match
        ? { found: true, username: match.username, address: match.address }
        : { found: false }
    );
  }

  return NextResponse.json({ users: Object.values(store.users) });
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as { username?: string; address?: string };
    const username = cleanUsername(body.username || '');
    const address = String(body.address || '').trim();

    if (!/^[a-z0-9_]{3,18}$/.test(username)) {
      return NextResponse.json(
        { error: 'Username must be 3-18 letters, numbers, or underscores.' },
        { status: 400 }
      );
    }
    if (!isAddress(address)) {
      return NextResponse.json({ error: 'Invalid wallet address.' }, { status: 400 });
    }

    const checksummed = getAddress(address);
    const store = readServerStore();
    const existing = store.users[username];
    if (existing && existing.address.toLowerCase() !== checksummed.toLowerCase()) {
      return NextResponse.json({ error: 'Username is already taken.' }, { status: 409 });
    }

    // Remove previous username owned by same address if changing/migrating
    for (const [key, val] of Object.entries(store.users)) {
      if (val.address.toLowerCase() === checksummed.toLowerCase() && key !== username) {
        delete store.users[key];
      }
    }

    store.users[username] = {
      username,
      address: checksummed,
      updatedAt: Date.now(),
    };
    writeServerStore(store);

    return NextResponse.json({ ok: true, username, address: checksummed });
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }
}
