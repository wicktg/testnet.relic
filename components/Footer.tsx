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
              Simple offline ETH payments backed by locked ETH on Robinhood Chain Testnet.
            </p>
            <a
              href="https://explorer.testnet.chain.robinhood.com/address/0xf6bc71f9bd2f01f638d236f7e643707628dd28f8"
              target="_blank"
              rel="noreferrer"
              className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-[#e6ded4] bg-white px-3 py-1.5 font-mono-code text-[11px] font-medium text-[#7a543e] transition-colors hover:border-[#7a543e]"
            >
              <span>RelicVault: 0xf6bc…28f8</span>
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
                <a href="#simulator" className="hover:text-[#7a543e]">
                  Offline Simulator
                </a>
              </li>
              <li>
                <a href="#architecture" className="hover:text-[#7a543e]">
                  Settlement Horizon
                </a>
              </li>
              <li>
                <Link href="/wallet" className="font-medium text-[#7a543e] hover:underline">
                  Mobile Wallet PWA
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
              <li>Signed Offline</li>
              <li>2 Min Safety Wait</li>
              <li>Duplicate Protection</li>
              <li>Automatic Expiry</li>
            </ul>
          </div>

          {/* Column 3 */}
          <div>
            <h3 className="text-[12px] font-semibold uppercase tracking-wider text-[#8d7d71]">
              Network
            </h3>
            <ul className="mt-4 space-y-2.5 text-[13.5px] text-[#52463e]">
              <li>Robinhood Chain Testnet</li>
              <li className="font-mono-code text-[12px] text-[#7c6a5e]">Chain ID: 46630</li>
              <li>
                <a
                  href="https://explorer.testnet.chain.robinhood.com"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 hover:text-[#7a543e]"
                >
                  <span>Block Explorer</span>
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </a>
              </li>
              <li>
                <a
                  href="https://faucet.testnet.chain.robinhood.com"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 hover:text-[#7a543e]"
                >
                  <span>Testnet Faucet</span>
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </a>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-12 flex flex-col items-start justify-between gap-3 border-t border-[#e6ded4] pt-6 text-[12px] text-[#8d7d71] sm:flex-row sm:items-center">
          <span>© 2026 Relic. Built for offline-first peer-to-peer ETH payments.</span>
          <span className="font-mono-code text-[#7a543e]">Offline Ready · Chain 46630</span>
        </div>
      </div>
    </footer>
  );
}
