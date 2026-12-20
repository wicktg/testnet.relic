import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { RelicLogo } from './RelicLogo';

export function Navbar() {
  return (
    <header className="sticky top-0 z-40 border-b border-[#e6ded4]/70 bg-[#faf8f5]/85 backdrop-blur-md">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3.5 sm:px-6">
        <Link href="/" className="flex items-center gap-2.5 text-[#1c1714]">
          <RelicLogo className="h-8 w-8" />
          <span className="text-[17px] font-semibold tracking-[-0.02em]">Relic</span>
        </Link>

        <nav className="hidden items-center gap-8 text-[14px] font-medium text-[#6b5e54] md:flex">
          <a href="#how-it-works" className="transition-colors hover:text-[#1c1714]">
            How it works
          </a>
          <a href="#architecture" className="transition-colors hover:text-[#1c1714]">
            Architecture
          </a>
          <a href="#token" className="transition-colors hover:text-[#1c1714]">
            $RELIC
          </a>
        </nav>

        <div className="flex items-center gap-3">
          <span className="hidden rounded-full bg-[#7a543e]/10 px-3 py-1 text-[12px] font-semibold text-[#7a543e] sm:inline-flex">
            Solana Mainnet
          </span>
          <Link
            href="/wallet"
            className="inline-flex items-center gap-2.5 rounded-full border border-[#8a644d]/40 bg-gradient-to-b from-[#6e4b37] via-[#593a29] to-[#472d1f] py-1.5 pl-4 pr-1.5 text-[13px] font-semibold text-[#faf8f5] transition hover:brightness-105"
          >
            <span>Open Wallet</span>
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#faf8f5] text-[#472d1f]">
              <ArrowRight className="h-3.5 w-3.5" />
            </span>
          </Link>
        </div>
      </div>
    </header>
  );
}
