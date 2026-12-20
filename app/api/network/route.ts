import { NextRequest, NextResponse } from 'next/server';
import { PROTOCOL_NETWORK, SOLANA_CLUSTER, isValidSolanaAddress } from '@shared/relic.mjs';
import {
  attachRelicDurableTx,
  cleanUsername,
  getDirectoryByAddress,
  getDirectoryUser,
  getStorageBackendMode,
  getSupabaseConfig,
  isHeliusConfigured,
  listDirectoryUsers,
  listRelics,
  markRelicClaimed,
  reconcilePendingRelicsOnChain,
  saveRelayedRelic,
  type RelayedRelic,
  upsertDirectoryUser,
} from '@/lib/server-store';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  const type = req.nextUrl.searchParams.get('type') || 'health';

  if (type === 'health') {
    return NextResponse.json({
      ok: true,
      cluster: SOLANA_CLUSTER,
      network: PROTOCOL_NETWORK,
      assets: ['SOL'],
      rpcProvider: isHeliusConfigured() ? 'helius' : 'public-rpc',
      storageMode: getStorageBackendMode(),
      supabaseConfigured: Boolean(getSupabaseConfig()),
    });
  }

  if (type === 'directory') {
    const q = cleanUsername(req.nextUrl.searchParams.get('q') || '');
    const addr = req.nextUrl.searchParams.get('address') || '';
    if (q) {
      const found = await getDirectoryUser(q);
      return NextResponse.json(
        found ? { found: true, username: found.username, address: found.address } : { found: false, username: q }
      );
    }
    if (addr && isValidSolanaAddress(addr)) {
      const match = await getDirectoryByAddress(addr);
      return NextResponse.json(
        match ? { found: true, username: match.username, address: match.address } : { found: false }
      );
    }
    const users = await listDirectoryUsers();
    return NextResponse.json({ users });
  }

  if (type === 'sync') {
    const addr = req.nextUrl.searchParams.get('address') || '';
    const vault = req.nextUrl.searchParams.get('vault') || '';
    if (!addr || !isValidSolanaAddress(addr)) {
      return NextResponse.json({ error: 'Invalid Solana address.' }, { status: 400 });
    }
    const queries = [listRelics({ receiver: addr }), listRelics({ sender: addr })];
    if (vault && isValidSolanaAddress(vault) && vault !== addr) {
      queries.push(listRelics({ receiver: vault }));
    }
    const [incoming, outgoing, vaultIncoming] = await Promise.all(queries);

    const combinedMap = new Map<string, RelayedRelic>();
    for (const r of [...incoming.relics, ...(vaultIncoming?.relics || [])]) {
      combinedMap.set(r.id, r);
    }
    const combinedRaw = [...combinedMap.values()].sort(
      (a, b) => (b.createdAt || 0) - (a.createdAt || 0)
    );
    const combinedIncoming = await reconcilePendingRelicsOnChain(combinedRaw);

    return NextResponse.json({
      incoming: combinedIncoming,
      outgoingIds: outgoing.relics.map((r) => r.id),
      outgoing: outgoing.relics.map((r) => ({
        id: r.id,
        relicName: r.relicName,
        relicNumber: r.relicNumber,
        asset: r.asset,
        receiverUsername: r.receiverUsername,
        payload: r.payload,
        status: r.status,
        claimTx: r.claimTx,
        createdAt: r.createdAt,
      })),
      lastRelicNumber: Math.max(
        incoming.lastRelicNumber,
        outgoing.lastRelicNumber,
        vaultIncoming?.lastRelicNumber || 0
      ),
      storageMode: getStorageBackendMode(),
    });
  }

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
    const body = (await req.json()) as Record<string, unknown>;
    const action = String(body.action || '');

    if (action === 'register' || ('username' in body && 'address' in body && !('payload' in body))) {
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
    }

    const res = await saveRelayedRelic(body as Partial<RelayedRelic>);
    if (!res.ok) {
      return NextResponse.json({ error: res.error }, { status: res.status });
    }
    return NextResponse.json({ ok: true, storageMode: getStorageBackendMode() });
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      action?: string;
      id?: string;
      claimTx?: string;
      payload?: Record<string, unknown>;
      signer?: string;
      authTimestamp?: number;
      authSignature?: string;
    };
    if (!body.id) {
      return NextResponse.json({ error: 'Missing Relic id.' }, { status: 400 });
    }
    if (body.action === 'attach-tx') {
      const res = await attachRelicDurableTx(body.id, body.payload || {}, {
        signer: body.signer,
        timestamp: body.authTimestamp,
        signature: body.authSignature,
      });
      if (!res.ok) {
        return NextResponse.json({ error: res.error }, { status: res.status });
      }
      return NextResponse.json({ ok: true });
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
