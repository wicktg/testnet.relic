import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { RelicLogo } from './RelicLogo';
import {
  RelicLockIcon,
  RelicSealedVaultEmblem,
  RelicShieldSolidIcon,
  SolSymbol,
} from './RelicBrandIcons';

export function WalletAccessRestricted() {
  return (
    <div className="relative flex min-h-screen flex-col overflow-hidden bg-[#faf8f5] text-[#1c1714]">
      {/* Subtle architectural circuit lines matching HeroSection */}
      <div
        className="pointer-events-none absolute inset-x-0 top-0 mx-auto h-[540px] max-w-[1260px] opacity-65"
        aria-hidden="true"
      >
        <svg className="h-full w-full" viewBox="0 0 1260 540" fill="none" preserveAspectRatio="xMidYMid slice">
          <path d="M60 190 H240 L335 285 H470" stroke="#E6DED4" strokeWidth="1.2" />
          <path d="M1200 190 H1020 L925 285 H790" stroke="#E6DED4" strokeWidth="1.2" />
          <path d="M180 340 H315 L390 265" stroke="#E6DED4" strokeWidth="1.2" />
          <path d="M1080 340 H945 L870 265" stroke="#E6DED4" strokeWidth="1.2" />
        </svg>
      </div>

      {/* Minimal Header */}
      <header className="relative z-10 border-b border-[#e6ded4]/75 bg-[#faf8f5]/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3.5 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5 text-[#1c1714]">
            <RelicLogo className="h-8 w-8" />
            <span className="text-[17px] font-semibold tracking-[-0.02em]">Relic</span>
          </Link>

          <Link
            href="/"
            className="inline-flex items-center gap-2 rounded-full border border-[#e6ded4] bg-white px-4 py-1.5 text-[13px] font-semibold text-[#472d1f] transition hover:border-[#8a644d]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to home</span>
          </Link>
        </div>
      </header>

      {/* Main Restricted Access Card */}
      <main className="relative z-10 mx-auto flex w-full max-w-5xl flex-1 items-center px-4 py-12 sm:px-6">
        <div className="w-full overflow-hidden rounded-[32px] border border-[#3a2a21] bg-[#14100e] text-[#faf8f5] shadow-[0_28px_80px_rgba(20,16,14,0.18)]">
          <div className="grid lg:grid-cols-12">
            {/* Left Content */}
            <div className="relative flex flex-col justify-between p-7 sm:p-11 lg:col-span-7">
              <div
                className="pointer-events-none absolute inset-0 opacity-[0.06]"
                style={{
                  backgroundImage: 'radial-gradient(#eed8b8 0.9px, transparent 0.9px)',
                  backgroundSize: '14px 14px',
                }}
              />

              <div className="relative z-10">
                <div className="inline-flex items-center gap-2.5">
                  <RelicSealedVaultEmblem className="h-9 w-9" />
                  <span className="font-mono-code text-[11.5px] font-semibold tracking-wider text-[#eed8b8]">
                    WALLET GATE
                  </span>
                </div>

                <h1 className="mt-6 text-[2.15rem] font-semibold leading-[1.06] tracking-[-0.036em] sm:text-[3rem]">
                  Wallet access{' '}
                  <span className="block text-[#c5b3a6]">will be opened soon</span>
                </h1>

                <p className="mt-4 max-w-[440px] text-[14.5px] leading-relaxed text-[#d7cbc1]">
                  Relic Wallet and $RELIC go live together soon. Existing Solana vaults, keys, and on-chain records remain safely intact until access opens.
                </p>

                {/* Custom Safeguard Indicators */}
                <div className="mt-7 grid gap-2.5 sm:grid-cols-3">
                  <div className="rounded-[16px] border border-white/12 bg-white/[0.04] p-3.5">
                    <div className="flex items-center gap-2">
                      <RelicLockIcon className="h-4 w-4" />
                      <span className="text-[12px] font-semibold text-[#eed8b8]">Vaults Safe</span>
                    </div>
                    <p className="mt-1.5 text-[11.5px] text-[#b8a79b]">
                      Locked SOL untouched
                    </p>
                  </div>

                  <div className="rounded-[16px] border border-white/12 bg-white/[0.04] p-3.5">
                    <div className="flex items-center gap-2">
                      <RelicShieldSolidIcon className="h-4 w-4" />
                      <span className="text-[12px] font-semibold text-[#eed8b8]">Keys Preserved</span>
                    </div>
                    <p className="mt-1.5 text-[11.5px] text-[#b8a79b]">
                      Local state stays saved
                    </p>
                  </div>

                  <div className="rounded-[16px] border border-white/12 bg-white/[0.04] p-3.5">
                    <div className="flex items-center gap-2">
                      <SolSymbol className="h-3.5 w-3.5 text-[#eed8b8]" />
                      <span className="text-[12px] font-semibold text-[#eed8b8]">SOL Ready</span>
                    </div>
                    <p className="mt-1.5 text-[11.5px] text-[#b8a79b]">
                      Launches with $RELIC
                    </p>
                  </div>
                </div>
              </div>

              <div className="relative z-10 mt-8 flex flex-wrap items-center gap-3">
                <Link
                  href="/"
                  className="inline-flex items-center gap-2 rounded-full border border-[#8a644d]/50 bg-gradient-to-b from-[#6e4b37] via-[#593a29] to-[#472d1f] px-5 py-2.5 text-[13px] font-semibold text-[#faf8f5] transition hover:brightness-110"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>Explore Relic</span>
                </Link>

                <a
                  href="https://x.com/userelicxyz"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-4 py-2.5 text-[13px] font-semibold text-[#faf8f5] backdrop-blur-md transition hover:bg-white/15"
                >
                  <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                    <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
                  </svg>
                  <span>Follow updates</span>
                </a>
              </div>
            </div>

            {/* Right Visual Panel */}
            <div className="relative min-h-[280px] overflow-hidden border-t border-white/10 bg-[#18120f] lg:col-span-5 lg:min-h-[460px] lg:border-l lg:border-t-0">
              <img
                src="/images/wallet-access-locked.jpg"
                alt="Sealed obsidian Relic vault monolith"
                className="h-full w-full object-cover object-center"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#14100e]/80 via-transparent to-[#14100e]/30 lg:bg-gradient-to-r lg:from-[#14100e]/65 lg:via-transparent lg:to-transparent" />
              <svg
                className="pointer-events-none absolute inset-0 h-full w-full opacity-[0.16]"
                viewBox="0 0 400 500"
                fill="none"
                aria-hidden="true"
              >
                <circle cx="200" cy="250" r="140" stroke="#EED8B8" strokeWidth="1" strokeDasharray="3 6" />
                <circle cx="200" cy="250" r="96" stroke="#A67C60" strokeWidth="0.9" />
              </svg>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
