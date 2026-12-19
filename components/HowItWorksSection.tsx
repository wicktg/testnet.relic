import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { ObsidianRelicStone } from './ObsidianRelicStone';
import {
  EthSymbol,
  RelicCrystalNavIcon,
  RelicLockIcon,
  RelicSendIcon,
  UsernameVerifiedTick,
} from './RelicBrandIcons';

export function HowItWorksSection() {
  return (
    <section id="how-it-works" className="mx-auto max-w-6xl px-4 py-20 sm:px-6 md:py-24">
      <div className="mx-auto max-w-[680px] text-center">
        <span className="inline-flex items-center gap-2 rounded-full border border-[#e6ded4] bg-white px-3.5 py-1 text-[12px] font-medium text-[#6b5e54]">
          <RelicCrystalNavIcon className="h-3.5 w-3.5" />
          <span>How Relic works</span>
        </span>

        <h2 className="mt-4 text-[2rem] font-semibold leading-[1.12] tracking-[-0.035em] text-[#1c1714] sm:text-[2.75rem]">
          Offline payments backed by{' '}
          <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#7a543e]/12 px-2.5 py-0.5 text-[#7a543e]">
            locked <EthSymbol className="h-6 w-6 text-[#593a29]" />
          </span>{' '}
          instead of trust.
        </h2>
      </div>

      {/* 3-Step Bento Grid */}
      <div className="mt-12 grid gap-5 md:grid-cols-12">
        {/* Step 1: Lock Vault (Wide Left Bento Card) */}
        <article className="relative flex min-h-[370px] flex-col justify-between overflow-hidden rounded-[28px] border border-[#e6ded4] bg-[#faf8f5] p-7 md:col-span-7">
          <img
            src="/images/bento-step-lock.jpg"
            alt="Obsidian vault pedestal"
            className="absolute inset-0 h-full w-full object-cover object-right"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#faf8f5] via-[#faf8f5]/88 to-transparent" />
          {/* Fine mineral dot lattice texture */}
          <div
            className="pointer-events-none absolute inset-0 opacity-[0.06]"
            style={{
              backgroundImage: 'radial-gradient(#472d1f 0.9px, transparent 0.9px)',
              backgroundSize: '12px 12px',
            }}
          />

          <div className="relative z-10 max-w-[360px]">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#dfd2c3] bg-white/90 px-3 py-1 text-[11px] font-semibold text-[#593a29] backdrop-blur-sm">
              <RelicLockIcon className="h-3.5 w-3.5" />
              <span>Step 01 · Lock Escrow</span>
            </div>

            <h3 className="mt-4 text-[1.65rem] font-semibold leading-[1.15] tracking-[-0.03em] text-[#1c1714]">
              Lock funds once in your personal vault
            </h3>
            <p className="mt-2.5 text-[14px] leading-relaxed text-[#52463e]">
              Deposit once on Robinhood Chain Testnet. Your balance stays guarded by a 2-minute safety exit delay so receivers are always protected.
            </p>
          </div>

          <div className="relative z-10 mt-6 flex flex-wrap items-center justify-between gap-3">
            {/* Custom coded Vault Conduit Chip */}
            <div className="inline-flex items-center gap-3 rounded-[18px] border border-[#e6ded4] bg-white/90 px-4 py-2.5 backdrop-blur-md">
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#f3ede6] text-[#593a29]">
                <EthSymbol className="h-4 w-4" />
              </span>
              <svg className="h-4 w-12" viewBox="0 0 48 16" fill="none" aria-hidden="true">
                <path d="M2 8H40" stroke="#7a543e" strokeWidth="1.8" strokeDasharray="3 3" />
                <path d="M36 3L43 8L36 13" stroke="#593a29" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              <span className="text-[12px] font-semibold text-[#14100e]">Offline Vault</span>
            </div>

            <Link
              href="/wallet"
              className="inline-flex items-center gap-2 rounded-full border border-[#8a644d]/40 bg-gradient-to-b from-[#6e4b37] via-[#593a29] to-[#472d1f] py-2 pl-4 pr-2 text-[12.5px] font-semibold text-[#faf8f5] transition hover:brightness-105"
            >
              <span>Open Wallet</span>
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#faf8f5] text-[#472d1f]">
                <ArrowRight className="h-3 w-3" />
              </span>
            </Link>
          </div>
        </article>

        {/* Step 2: Sign Offline Relic (Right Bento Card) */}
        <article className="relative flex min-h-[370px] flex-col justify-between overflow-hidden rounded-[28px] border border-[#3a2a21] bg-[#1e1714] p-7 text-[#faf8f5] md:col-span-5">
          <img
            src="/images/bento-step-relic.jpg"
            alt="Faceted obsidian crystal Relic"
            className="absolute inset-0 h-full w-full object-cover object-center"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#1e1714]/82 via-[#1e1714]/35 to-[#14100e]/88" />
          {/* Micro obsidian diagonal texture */}
          <div
            className="pointer-events-none absolute inset-0 opacity-[0.09]"
            style={{
              backgroundImage:
                'repeating-linear-gradient(135deg, rgba(255,244,232,0.5) 0px, rgba(255,244,232,0.5) 1px, transparent 1px, transparent 12px)',
            }}
          />

          <div className="relative z-10">
            <div className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/15 px-3 py-1 text-[11px] font-semibold text-[#f3e3d6] backdrop-blur-md">
              <RelicSendIcon className="h-3.5 w-3.5" />
              <span>Step 02 · Zero Signal</span>
            </div>

            <h3 className="mt-4 text-[1.55rem] font-semibold leading-[1.15] tracking-[-0.03em] text-white">
              Send a Relic offline to any username
            </h3>
          </div>

          {/* Custom Coded Offline Relic Preview Card */}
          <div className="relative z-10 mt-6 rounded-[20px] border border-white/25 bg-[#1a1310]/70 p-4 backdrop-blur-xl">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="font-mono-code text-[12px] font-semibold text-[#f3e3d6]">
                  @friend
                </span>
                <UsernameVerifiedTick className="h-4 w-4" />
              </div>
              <span className="rounded-full bg-[#eed8b8] px-2.5 py-0.5 text-[10px] font-bold text-[#472d1f]">
                Relic#4829
              </span>
            </div>

            <div className="mt-3 flex items-end justify-between">
              <div className="inline-flex items-center gap-1.5 text-[24px] font-bold leading-none tabular-nums text-white">
                <EthSymbol className="h-5 w-5 text-[#e8d5c2]" />
                <span>0.0005</span>
              </div>
              <span className="text-[11px] font-medium text-white/75">Signed locally</span>
            </div>
          </div>
        </article>

        {/* Step 3: Tap, Crack & Settle (Full-Width Textured Bento Row) */}
        <article className="relative overflow-hidden rounded-[28px] border border-[#e6ded4] bg-[#f7f2ec] p-7 md:col-span-12 md:p-9">
          <img
            src="/images/bento-step-settle.jpg"
            alt="Cracked obsidian crystal refraction"
            className="absolute inset-0 h-full w-full object-cover object-center opacity-45"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#faf8f5]/95 via-[#faf8f5]/80 to-[#f3ede6]/60" />
          <div
            className="pointer-events-none absolute inset-0 opacity-[0.05]"
            style={{
              backgroundImage: 'radial-gradient(#593a29 1px, transparent 1px)',
              backgroundSize: '14px 14px',
            }}
          />

          <div className="relative z-10 grid items-center gap-8 lg:grid-cols-[1.1fr_1fr]">
            <div>
              <div className="inline-flex items-center gap-2 rounded-full border border-[#dfd2c3] bg-white/90 px-3 py-1 text-[11px] font-semibold text-[#593a29]">
                <RelicCrystalNavIcon className="h-3.5 w-3.5" />
                <span>Step 03 · Crack &amp; Settle</span>
              </div>

              <h3 className="mt-4 text-[1.75rem] font-semibold leading-[1.14] tracking-[-0.03em] text-[#1c1714]">
                Tap three times to shatter &amp; claim on-chain
              </h3>
              <p className="mt-2.5 max-w-[480px] text-[14px] leading-relaxed text-[#52463e]">
                When the recipient comes online, pending Relics sync into their wallet automatically. Three taps crack the obsidian stone open and transfer funds straight to their balance.
              </p>
            </div>

            {/* Custom Coded 3-Stage Shatter Progression */}
            <div className="grid grid-cols-3 gap-3 rounded-[24px] border border-white/90 bg-white/80 p-4 backdrop-blur-md">
              <div className="flex flex-col items-center rounded-[18px] border border-[#ece4da] bg-[#faf8f5] px-2 py-4 text-center">
                <ObsidianRelicStone amountEth={0.002} crackStage={1} size="sm" />
                <span className="mt-2 text-[11px] font-semibold text-[#593a29]">Tap 1 · Fracture</span>
              </div>
              <div className="flex flex-col items-center rounded-[18px] border border-[#ece4da] bg-[#faf8f5] px-2 py-4 text-center">
                <ObsidianRelicStone amountEth={0.05} crackStage={2} size="sm" />
                <span className="mt-2 text-[11px] font-semibold text-[#593a29]">Tap 2 · Split</span>
              </div>
              <div className="flex flex-col items-center rounded-[18px] border border-[#d8c4b0] bg-gradient-to-b from-[#fffbf5] to-[#f4e8d8] px-2 py-4 text-center">
                <ObsidianRelicStone amountEth={0.25} crackStage={3} size="sm" />
                <span className="mt-2 inline-flex items-center gap-1 text-[11px] font-bold text-[#472d1f]">
                  <span>Claim</span>
                  <EthSymbol className="h-3 w-3" />
                </span>
              </div>
            </div>
          </div>
        </article>
      </div>
    </section>
  );
}
