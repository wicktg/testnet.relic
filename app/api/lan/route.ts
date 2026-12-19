import os from 'node:os';
import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export function GET() {
  const nets = os.networkInterfaces();
  let ip: string | null = null;

  for (const [name, addrs] of Object.entries(nets)) {
    if (!addrs || /loopback|vethernet|virtual|wsl/i.test(name)) continue;
    for (const info of addrs) {
      if (info.family === 'IPv4' && !info.internal && !info.address.startsWith('169.254.')) {
        ip = info.address;
        break;
      }
    }
    if (ip) break;
  }

  return NextResponse.json({ ip });
}
