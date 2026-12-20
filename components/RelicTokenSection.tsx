import {
  RelicAirdropRewardIcon,
  RelicBurnFlameIcon,
  RelicFairLaunchIcon,
  RelicScamAlertIcon,
  RelicTokenCoinIcon,
  SolSymbol,
} from './RelicBrandIcons';

export function RelicTokenSection() {
  return (
    <section id="token" className="mx-auto max-w-6xl px-4 py-14 sm:px-6 md:py-20">
      {/* Top Monolith Hero Banner */}
      <div className="relative overflow-hidden rounded-[28px] bg-[#14100e] px-7 py-14 text-[#faf8f5] sm:px-14 sm:py-20">
        <img
          src="/images/token-relic-hero.jpg"
          alt="Obsidian $RELIC monolith"
          className="absolute inset-0 h-full w-full object-cover object-[78%_center] opacity-95"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#14100e] via-[#14100e]/78 to-[#14100e]/20" />
        {/* Custom coded dot & topographic geometry texture */}
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.07]"
          style={{
            backgroundImage: 'radial-gradient(#eed8b8 0.9px, transparent 0.9px)',
            backgroundSize: '14px 14px',
          }}
        />
        <svg
          className="pointer-events-none absolute -right-12 -top-12 h-[340px] w-[340px] opacity-[0.14]"
          viewBox="0 0 320 320"
          fill="none"
          aria-hidden="true"
        >
          <circle cx="160" cy="160" r="142" stroke="#EED8B8" strokeWidth="1" strokeDasharray="4 6" />
          <circle cx="160" cy="160" r="102" stroke="#A67C60" strokeWidth="1" />
          <path d="M160 32L252 108L230 226L160 284L90 226L68 108L160 32Z" stroke="#EED8B8" strokeWidth="0.9" />
        </svg>

        <div className="relative z-10 flex flex-col justify-between gap-10 lg:flex-row lg:items-end">
          <div className="max-w-[520px]">
            <h2 className="text-[2.35rem] font-semibold leading-[1.04] tracking-[-0.038em] sm:text-[3.4rem]">
              $RELIC{' '}
              <span className="block text-[#c5b3a6]">is coming soon</span>
            </h2>

            <p className="mt-4 max-w-[440px] text-[14.5px] leading-relaxed text-[#ddd1c7]">
              Built to grow alongside Relic on Solana with clean supply mechanics, fee buybacks and burns, and ongoing rewards for everyday wallet users.
            </p>
          </div>

          <div className="w-full max-w-[360px] rounded-[22px] border border-white/15 bg-[#1b1512]/75 p-5 backdrop-blur-xl">
            <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-[#c5b3a6]">
              <span>Launch Posture</span>
              <span className="inline-flex items-center gap-1 text-[#eed8b8]">
                <SolSymbol className="h-3 w-3" />
                <span>Solana</span>
              </span>
            </div>

            <div className="mt-3.5 grid grid-cols-2 gap-2.5">
              <div className="rounded-[14px] border border-white/10 bg-white/[0.04] px-3 py-2.5">
                <div className="text-[10.5px] text-[#b4a397]">Dev Buy</div>
                <div className="mt-0.5 font-mono-code text-[15px] font-semibold text-[#faf8f5]">
                  0%
                </div>
              </div>
              <div className="rounded-[14px] border border-white/10 bg-white/[0.04] px-3 py-2.5">
                <div className="text-[10.5px] text-[#b4a397]">Insider Clusters</div>
                <div className="mt-0.5 font-mono-code text-[15px] font-semibold text-[#faf8f5]">
                  None
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Tokenomics & Launch Safeguards Grid */}
      <div className="mt-6 grid gap-5 md:grid-cols-12">
        {/* Card 1: No Dev Buy & Zero Clusters */}
        <article className="relative flex flex-col justify-between overflow-hidden rounded-[26px] border border-[#3a2a21] bg-[#1a1411] p-7 text-[#faf8f5] md:col-span-5">
          <div
            className="pointer-events-none absolute inset-0 opacity-[0.06]"
            style={{
              backgroundImage: 'radial-gradient(#eed8b8 0.9px, transparent 0.9px)',
              backgroundSize: '12px 12px',
            }}
          />

          <div className="relative z-10">
            <div className="flex items-center">
              <div className="flex h-10 w-10 items-center justify-center rounded-[13px] border border-white/15 bg-white/10">
                <RelicFairLaunchIcon className="h-5 w-5" />
              </div>
            </div>

            <h3 className="mt-5 text-[1.45rem] font-semibold leading-[1.16] tracking-[-0.028em]">
              No dev buy. No clusters.
            </h3>
            <p className="mt-2.5 text-[13.5px] leading-relaxed text-[#cfc2b7]">
              Zero developer pre-buys, zero bundled side wallets, and zero hidden supply clusters, keeping every launch step fair and clean.
            </p>
          </div>

          {/* Custom coded verification bars */}
          <div className="relative z-10 mt-6 space-y-2 rounded-[18px] border border-white/12 bg-black/25 p-4">
            <div className="flex items-center justify-between text-[12px]">
              <span className="text-[#c5b3a6]">Developer Wallet Buy</span>
              <span className="font-mono-code font-semibold text-[#eed8b8]">0.00%</span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
              <div className="h-full w-[4%] rounded-full bg-[#eed8b8]/70" />
            </div>

            <div className="flex items-center justify-between pt-1.5 text-[12px]">
              <span className="text-[#c5b3a6]">Clustered / Bundled Supply</span>
              <span className="font-mono-code font-semibold text-[#eed8b8]">0.00%</span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
              <div className="h-full w-[4%] rounded-full bg-[#a67c60]/70" />
            </div>
          </div>
        </article>

        {/* Card 2: Fee Buyback & Burn + Wallet User Airdrops */}
        <article className="relative flex flex-col justify-between overflow-hidden rounded-[26px] border border-[#e6ded4] bg-[#faf8f5] p-7 md:col-span-7">
          <img
            src="/images/token-treasury-stone.jpg"
            alt="Carved stone geometric discs on travertine marble"
            className="absolute inset-0 h-full w-full object-cover object-right opacity-90"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#faf8f5] via-[#faf8f5]/94 to-[#faf8f5]/35" />
          <div
            className="pointer-events-none absolute inset-0 opacity-[0.05]"
            style={{
              backgroundImage: 'radial-gradient(#472d1f 0.9px, transparent 0.9px)',
              backgroundSize: '11px 11px',
            }}
          />

          <div className="relative z-10 max-w-[440px]">
            <span className="inline-flex items-center gap-2 rounded-full border border-[#dfd2c3] bg-white/90 px-3 py-1 text-[11px] font-semibold text-[#593a29] backdrop-blur-sm">
              <RelicTokenCoinIcon className="h-3.5 w-3.5" />
              <span>Protocol Fee Alignment</span>
            </span>

            <h3 className="mt-4 text-[1.55rem] font-semibold leading-[1.15] tracking-[-0.03em] text-[#1c1714]">
              Fees buy back, burn &amp; reward active wallets
            </h3>
            <p className="mt-2 text-[13.5px] leading-relaxed text-[#52463e]">
              Every fee cycle reinforces scarcity for holders while returning real value to the people actually transacting with Relic.
            </p>
          </div>

          <div className="relative z-10 mt-6 grid gap-3 sm:grid-cols-2">
            <div className="rounded-[18px] border border-[#e6ded4] bg-white/92 p-4 backdrop-blur-md">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[11px] border border-[#ede5dc] bg-[#faf8f5]">
                  <RelicBurnFlameIcon className="h-4.5 w-4.5" />
                </div>
                <div className="text-[13.5px] font-semibold text-[#1c1714]">
                  Buyback &amp; Burn
                </div>
              </div>
              <p className="mt-2.5 text-[12.5px] leading-relaxed text-[#6b5e54]">
                A portion of fees generated is systematically used to buy back and permanently burn $RELIC supply.
              </p>
            </div>

            <div className="rounded-[18px] border border-[#e6ded4] bg-white/92 p-4 backdrop-blur-md">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[11px] border border-[#ede5dc] bg-[#faf8f5]">
                  <RelicAirdropRewardIcon className="h-4.5 w-4.5" />
                </div>
                <div className="text-[13.5px] font-semibold text-[#1c1714]">
                  Wallet Airdrops
                </div>
              </div>
              <p className="mt-2.5 text-[12.5px] leading-relaxed text-[#6b5e54]">
                A portion of fees funds ongoing rewards and direct airdrops for regular, active Relic wallet users.
              </p>
            </div>
          </div>
        </article>
      </div>

      {/* Anti-Scam Safety Strip */}
      <div className="relative mt-5 overflow-hidden rounded-[22px] border border-[#dfd2c3] bg-gradient-to-r from-[#f6efe7] via-white to-[#f6efe7] px-6 py-4.5">
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.04]"
          style={{
            backgroundImage: 'repeating-linear-gradient(-45deg, #593a29 0px, #593a29 1px, transparent 1px, transparent 10px)',
          }}
        />
        <div className="relative z-10 flex items-start gap-3 sm:items-center">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[11px] border border-[#e6ded4] bg-white">
            <RelicScamAlertIcon className="h-4.5 w-4.5" />
          </div>
          <div>
            <div className="text-[13.5px] font-semibold text-[#1c1714]">
              No $RELIC token has launched yet. Beware of scams.
            </div>
            <p className="mt-0.5 text-[12.5px] text-[#6b5e54]">
              Do not buy unverified contracts or click fake claim links. Any launch updates will only be shared via{' '}
              <span className="font-mono-code font-semibold text-[#593a29]">userelic.xyz</span>.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
