import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import { RelicLogo } from './RelicLogo';

export function Footer() {
  return (
    <footer className="border-t border-[#e6ded4] bg-[#faf8f5] text-[#1c1714]">
      <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
        <div className="grid gap-10 md:grid-cols-[1.4fr_repeat(3,minmax(0,1fr))]">
          {/* Brand Column */}
          <div>
            <Link href="/" className="inline-flex items-center gap-2.5">
              <RelicLogo className="h-8 w-8" />
              <span className="text-[18px] font-semibold tracking-[-0.02em]">Relic</span>
            </Link>
            <p className="mt-3 max-w-[280px] text-[13.5px] leading-relaxed text-[#6b5e54]">
              Offline-first peer-to-peer Solana and USDC payments backed by durable nonce vaults.
            </p>
            <a
              href="https://explorer.solana.com/?cluster=devnet"
              target="_blank"
              rel="noreferrer"
              className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-[#e6ded4] bg-white px-3 py-1.5 font-mono-code text-[11px] font-medium text-[#7a543e] transition-colors hover:border-[#7a543e]"
            >
              <span>Solana Devnet Explorer</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </a>
          </div>

          {/* Column 1 */}
          <div>
            <h3 className="text-[12px] font-semibold uppercase tracking-wider text-[#8d7d71]">
              Product
            </h3>
            <ul className="mt-4 space-y-2.5 text-[13.5px] text-[#52463e]">
              <li>
                <a href="#how-it-works" className="hover:text-[#7a543e]">
                  How Relic works
                </a>
              </li>
              <li>
                <a href="#architecture" className="hover:text-[#7a543e]">
                  Architecture
                </a>
              </li>
              <li>
                <Link href="/wallet" className="font-medium text-[#7a543e] hover:underline">
                  Mobile Wallet
                </Link>
              </li>
            </ul>
          </div>

          {/* Column 2 */}
          <div>
            <h3 className="text-[12px] font-semibold uppercase tracking-wider text-[#8d7d71]">
              Safety
            </h3>
            <ul className="mt-4 space-y-2.5 text-[13.5px] text-[#52463e]">
              <li>Signed Offline Relics</li>
              <li>Durable Nonce Locks</li>
              <li>SOL &amp; USDC Only</li>
              <li>Replay Protection</li>
            </ul>
          </div>

          {/* Column 3 */}
          <div>
            <h3 className="text-[12px] font-semibold uppercase tracking-wider text-[#8d7d71]">
              Network
            </h3>
            <ul className="mt-4 space-y-2.5 text-[13.5px] text-[#52463e]">
              <li>Solana Devnet</li>
              <li>
                <a
                  href="https://faucet.solana.com"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 hover:text-[#7a543e]"
                >
                  <span>SOL Faucet</span>
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </a>
              </li>
              <li>
                <a
                  href="https://faucet.circle.com"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 hover:text-[#7a543e]"
                >
                  <span>USDC Faucet</span>
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </a>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-12 flex flex-col items-start justify-between gap-3 border-t border-[#e6ded4] pt-6 text-[12px] text-[#8d7d71] sm:flex-row sm:items-center">
          <span>© 2026 Relic. Built for offline-first Solana &amp; USDC payments.</span>
          <span className="font-mono-code text-[#7a543e]">Solana Devnet</span>
        </div>
      </div>
    </footer>
  );
}
