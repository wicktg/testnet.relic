import Link from 'next/link';
import { ArrowRight, Smartphone } from 'lucide-react';
import { SolSymbol } from './RelicBrandIcons';

export function ClosingShowcaseSection() {
  return (
    <section className="pt-8">
      <div className="closing-chevron relative overflow-hidden bg-[#261c17] pb-24 pt-20 text-center text-white sm:pb-28 sm:pt-24">
        <img
          src="/images/closing-sky-portrait.jpg"
          alt="Relic mobile experience"
          className="absolute inset-0 h-full w-full object-cover object-[50%_22%]"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-[#1e1714]/45 via-[#2a1f18]/20 to-[#14100e]/65" />

        <div className="relative z-10 mx-auto max-w-6xl px-4 sm:px-6">
          <h2 className="mx-auto max-w-[660px] text-[2.25rem] font-semibold leading-[1.06] tracking-[-0.038em] text-white sm:text-[3.4rem]">
            The rise <span className="text-white/75">of offline</span>
            <br />
            <span className="text-white/75">Solana payments</span> begins here
          </h2>

          <p className="mx-auto mt-4 max-w-[430px] text-[14px] leading-relaxed text-white/85">
            Open your mobile wallet and move SOL anywhere, with or without internet.
          </p>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <Link
              href="/wallet"
              className="inline-flex items-center gap-2 rounded-full border border-[#8a644d]/40 bg-gradient-to-b from-[#6e4b37] via-[#593a29] to-[#472d1f] px-5 py-2.5 text-[13px] font-semibold text-[#faf8f5] shadow-lg transition hover:brightness-105"
            >
              <Smartphone className="h-4 w-4 text-[#e8d5c2]" />
              <span>Open Mobile Wallet</span>
            </Link>
            <a
              href="https://explorer.solana.com/?cluster=devnet"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 rounded-full border border-white/80 bg-white/90 px-5 py-2.5 text-[13px] font-semibold text-[#472d1f] shadow-lg backdrop-blur-md transition hover:bg-white"
            >
              <span>Solana Explorer</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </a>
          </div>

          {/* 3D Curved Perspective Card Ring */}
          <div
            className="mx-auto mt-24 grid max-w-[1020px] grid-cols-1 gap-3 sm:grid-cols-3 lg:grid-cols-5 lg:items-center"
            style={{ perspective: '1200px' }}
          >
            {/* Card 1 */}
            <div className="hidden rounded-[18px] border border-white/50 bg-white/88 p-4 text-left text-[#1c1714] shadow-xl backdrop-blur-md lg:block lg:[transform:rotateY(20deg)_translateY(14px)]">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-[#7c6a5e]">
                Solana Vault
              </div>
              <div className="mt-2 flex h-16 items-end gap-1.5">
                <span className="h-7 w-2.5 rounded-full bg-[#7a543e]/35" />
                <span className="h-10 w-2.5 rounded-full bg-[#7a543e]/55" />
                <span className="h-12 w-2.5 rounded-full bg-[#7a543e]/80" />
                <span className="h-14 w-2.5 rounded-full bg-[#593a29]" />
              </div>
              <div className="mt-2 text-[11px] font-semibold text-[#1c1714]">Durable Nonce</div>
            </div>

            {/* Card 2 */}
            <div className="rounded-[18px] border border-white/55 bg-white/92 p-4 text-left text-[#1c1714] shadow-xl backdrop-blur-md lg:[transform:rotateY(10deg)_translateY(6px)]">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-[#7c6a5e]">
                Pay Offline
              </div>
              <div className="mt-1 text-[15px] font-semibold leading-snug">
                Instant Seal
              </div>
              <div className="mt-3 flex items-center justify-between rounded-xl bg-[#f3ede6] px-3 py-2">
                <span className="font-mono-code text-[12px] font-semibold text-[#7a543e]">
                  Relic
                </span>
                <span className="text-[11px] font-semibold text-[#593a29]">No Signal</span>
              </div>
            </div>

            {/* Center Card (Warm Obsidian Glass) */}
            <div className="rounded-[20px] border border-white/45 bg-[#2a201b]/75 p-5 text-left text-white shadow-2xl backdrop-blur-xl lg:scale-105">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-[#d5b29b]">
                Relic Mobile
              </div>
              <div className="mt-1.5 text-[16px] font-semibold leading-snug">
                Move SOL without signal effortlessly
              </div>
              <div className="mt-5 text-[11px] text-white/75">Locked Balance</div>
              <div className="mt-0.5 inline-flex items-center gap-1.5 text-[22px] font-semibold tracking-tight tabular-nums">
                <SolSymbol className="h-4.5 w-4.5 text-[#e8d5c2]" />
                <span>1.250</span>
              </div>
            </div>

            {/* Card 4 (Warm Bronze Signature Card) */}
            <div className="rounded-[18px] border border-white/40 bg-gradient-to-br from-[#8c6148] to-[#3f291d] p-4 text-left text-white shadow-xl lg:[transform:rotateY(-10deg)_translateY(6px)]">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-white/80">
                Receiver
              </div>
              <div className="mt-1 text-[15px] font-semibold">Crack &amp; Claim</div>
              <div className="mt-5 text-[11px] text-white/75">SOL Relic</div>
              <div className="mt-0.5 inline-flex items-center gap-1 font-mono-code text-[17px] font-semibold tabular-nums">
                <SolSymbol className="h-4 w-4 text-[#f5e7d8]" />
                <span>0.250</span>
              </div>
            </div>

            {/* Card 5 */}
            <div className="hidden rounded-[18px] border border-white/50 bg-white/88 p-4 text-left text-[#1c1714] shadow-xl backdrop-blur-md lg:block lg:[transform:rotateY(-20deg)_translateY(14px)]">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-[#7c6a5e]">
                Asset
              </div>
              <div className="mt-2 inline-flex items-center gap-1.5 text-[17px] font-semibold text-[#1c1714]">
                <SolSymbol className="h-4 w-4 text-[#593a29]" />
                <span>SOL Only</span>
              </div>
              <div className="mt-1 text-[11px] text-[#6b5e54]">Pure Solana native</div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
