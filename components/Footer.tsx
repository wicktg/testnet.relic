import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import { OpenWalletLink } from './OpenWalletAction';
import { RelicLogo } from './RelicLogo';

export function Footer() {
  return (
    <footer className="border-t border-[#e6ded4] bg-[#faf8f5] text-[#1c1714]">
      <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
        <div className="grid gap-10 md:grid-cols-[1.5fr_repeat(2,minmax(0,1fr))]">
          {/* Brand Column */}
          <div>
            <Link href="/" className="inline-flex items-center gap-2.5">
              <RelicLogo className="h-8 w-8" />
              <span className="text-[18px] font-semibold tracking-[-0.02em]">Relic</span>
            </Link>
            <p className="mt-3 max-w-[280px] text-[13.5px] leading-relaxed text-[#6b5e54]">
              Offline-first peer-to-peer Solana payments backed by durable nonce vaults.
            </p>
            <a
              href="https://explorer.solana.com"
              target="_blank"
              rel="noreferrer"
              className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-[#e6ded4] bg-white px-3 py-1.5 font-mono-code text-[11px] font-medium text-[#7a543e] transition-colors hover:border-[#7a543e]"
            >
              <span>Solana Mainnet Explorer</span>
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
                <a href="#token" className="hover:text-[#7a543e]">
                  $RELIC Token
                </a>
              </li>
              <li>
                <OpenWalletLink className="font-medium text-[#7a543e] hover:underline">
                  Mobile Wallet
                </OpenWalletLink>
              </li>
            </ul>
          </div>

          {/* Column 2 */}
          <div>
            <h3 className="text-[12px] font-semibold uppercase tracking-wider text-[#8d7d71]">
              Network
            </h3>
            <ul className="mt-4 space-y-2.5 text-[13.5px] text-[#52463e]">
              <li>Solana Mainnet</li>
              <li>
                <a
                  href="https://explorer.solana.com"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 hover:text-[#7a543e]"
                >
                  <span>Solana Explorer</span>
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </a>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-12 flex flex-col items-start justify-between gap-3 border-t border-[#e6ded4] pt-6 text-[12px] text-[#8d7d71] sm:flex-row sm:items-center">
          <span>© 2026 Relic · userelic.xyz</span>
          <a
            href="https://x.com/userelicxyz"
            target="_blank"
            rel="noreferrer"
            aria-label="Relic on X"
            className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[#e6ded4] bg-white text-[#1c1714] transition-colors hover:border-[#7a543e] hover:text-[#7a543e]"
          >
            <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
            </svg>
          </a>
        </div>
      </div>
    </footer>
  );
}
