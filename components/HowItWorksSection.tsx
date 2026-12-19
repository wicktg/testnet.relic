import Link from 'next/link';
import { ArrowRight, Zap } from 'lucide-react';

const PROTOCOL_MEDALLIONS = [
  { label: 'ETH', bg: 'from-[#2e241f] to-[#14100e]', text: 'text-[#faf8f5]' },
  { label: '712', bg: 'from-[#a67c60] to-[#7a543e]', text: 'text-[#faf8f5]' },
  { label: 'OFF', bg: 'from-[#e5ddd4] to-[#cbbba9]', text: 'text-[#1c1714]' },
  { label: 'PWA', bg: 'from-[#7a543e] to-[#4a3123]', text: 'text-[#faf8f5]' },
  { label: 'SIG', bg: 'from-[#f3ede6] to-[#d9cbbc]', text: 'text-[#1c1714]' },
  { label: '46630', bg: 'from-[#4d382b] to-[#261a13]', text: 'text-[#faf8f5]' },
  { label: '120s', bg: 'from-[#d7c4b0] to-[#9b7a64]', text: 'text-[#1c1714]' },
];

export function HowItWorksSection() {
  return (
    <section id="how-it-works" className="mx-auto max-w-6xl px-4 py-20 sm:px-6 md:py-24">
      <div className="mx-auto max-w-[660px] text-center">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#e6ded4] bg-white px-3.5 py-1 text-[12px] font-medium text-[#6b5e54] shadow-xs">
          <Zap className="h-3.5 w-3.5 text-[#7a543e]" />
          How Relic works
        </span>

        <h2 className="mt-4 text-[2rem] font-semibold leading-[1.12] tracking-[-0.035em] text-[#1c1714] sm:text-[2.75rem]">
          Offline payments backed by{' '}
          <span className="inline-block rounded-lg bg-[#7a543e]/12 px-2.5 py-0.5 text-[#7a543e]">
            locked ETH
          </span>{' '}
          instead of trust.
        </h2>
      </div>

      <div className="mt-12 grid gap-5 md:grid-cols-2">
        {/* Left Dark Obsidian Card (1:1 Mineral left card) */}
        <article className="relative flex min-h-[390px] flex-col items-center justify-between overflow-hidden rounded-[26px] bg-gradient-to-b from-[#1e1714] via-[#14100e] to-[#0d0a09] p-8 text-center text-[#faf8f5] shadow-[0_24px_60px_rgba(20,16,14,0.14)]">
          <div className="relative z-10 mt-4">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#faf8f5] px-4 py-1 text-[12px] font-semibold text-[#14100e]">
              Safe Vault · 2 Min Wait
            </span>
          </div>

          <p className="relative z-10 my-6 max-w-[360px] text-[19px] font-medium leading-[1.4] tracking-[-0.01em] text-[#e8dfd5]">
            A short <span className="text-[#b89782]">safety wait</span> before withdrawals ensures every offline payment can settle first.
          </p>

          <Link
            href="/wallet"
            className="relative z-10 inline-flex items-center gap-2.5 rounded-full bg-[#7a543e] py-2 pl-4 pr-2 text-[13px] font-semibold text-[#faf8f5] transition-colors hover:bg-[#5c3d2c]"
          >
            <span>Open Mobile Wallet</span>
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#faf8f5] text-[#14100e]">
              <ArrowRight className="h-3.5 w-3.5" />
            </span>
          </Link>

          {/* Overlapping Glossy Medallion Strip */}
          <div className="relative z-10 mt-8 flex items-center justify-center">
            {PROTOCOL_MEDALLIONS.map((item, idx) => (
              <div
                key={item.label}
                className={`flex h-12 w-12 items-center justify-center rounded-full border border-white/25 bg-gradient-to-br ${item.bg} ${item.text} text-[10px] font-bold shadow-lg ${
                  idx > 0 ? '-ml-2.5' : ''
                }`}
              >
                {item.label}
              </div>
            ))}
          </div>
        </article>

        {/* Right Bespoke Obsidian Relic Voucher Card */}
        <article className="relative min-h-[390px] overflow-hidden rounded-[26px] border border-[#3a2a21] bg-[#2a201b] p-5 shadow-[0_24px_60px_rgba(20,16,14,0.14)]">
          <img
            src="/images/voucher-obsidian-card.jpg"
            alt="Obsidian Relic voucher artifact"
            className="absolute inset-0 h-full w-full object-cover object-center"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#14100e]/65 via-[#14100e]/25 to-transparent" />

          <div className="relative z-10 flex h-full flex-col justify-between rounded-[20px] border border-white/25 p-6 text-white">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-[18px] font-semibold tracking-tight">Offline Payment</div>
                <div className="text-[12px] text-white/80">Robinhood Testnet</div>
              </div>
              <span className="rounded-full bg-white/90 px-3 py-1 text-[11px] font-semibold text-[#14100e]">
                Verified Offline
              </span>
            </div>

            <div className="my-auto py-6">
              <div className="font-mono-code text-[22px] font-semibold tracking-[0.04em] text-[#f3e3d6]">
                Signed Voucher
              </div>
              <div className="mt-1 font-mono-code text-[12px] text-white/80">
                0x56c6…3F33 to 0x0E79…145b
              </div>
            </div>

            <div className="flex items-end justify-between">
              <div>
                <div className="text-[11px] text-white/75">Payment amount</div>
                <div className="text-[30px] font-semibold leading-none tracking-[-0.03em] tabular-nums">
                  0.0005 <span className="text-[14px] font-normal text-white/80">ETH</span>
                </div>
                <div className="mt-1 text-[12px] text-white/80">Instant check</div>
              </div>
              <div className="text-right font-mono-code text-[11px] text-white/75">
                Signed Locally
              </div>
            </div>
          </div>
        </article>
      </div>
    </section>
  );
}
