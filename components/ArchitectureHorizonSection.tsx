import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import {
  ActivityVaultStoneIcon,
  RelicCrystalNavIcon,
  RelicLockIcon,
  RelicNetworkStoneIcon,
  RelicShieldSolidIcon,
  SolSymbol,
  UsdcSymbol,
} from './RelicBrandIcons';

export function ArchitectureHorizonSection() {
  return (
    <section id="architecture" className="mx-auto max-w-6xl px-4 py-14 sm:px-6 md:py-20">
      {/* Top Horizon Banner */}
      <div className="relative overflow-hidden rounded-[28px] bg-[#14100e] px-7 py-16 text-[#faf8f5] sm:px-14 sm:py-24">
        <img
          src="/images/horizon-beam.jpg"
          alt=""
          className="absolute inset-0 h-full w-full object-cover object-center opacity-90"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#14100e]/85 via-[#14100e]/35 to-[#14100e]/80" />

        <div className="relative z-10 flex flex-col justify-between gap-10 lg:flex-row lg:items-end">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/10 px-3.5 py-1 text-[11.5px] font-medium text-[#e8d5c2] backdrop-blur-md">
              <RelicNetworkStoneIcon className="h-3.5 w-3.5" />
              <span>Solana Architecture</span>
            </span>

            <h2 className="mt-5 max-w-[540px] text-[2.2rem] font-semibold leading-[1.06] tracking-[-0.035em] sm:text-[3.2rem]">
              Built to move{' '}
              <span className="inline-flex items-center gap-1.5 align-baseline">
                <SolSymbol className="inline h-8 w-8 text-[#e8d5c2]" />
                <UsdcSymbol className="inline h-8 w-8 text-[#e8d5c2]" />
              </span>
              <br />
              across zero-signal
              <br />
              <span className="text-[#c5b3a6]">environments</span>
            </h2>
          </div>

          <div className="max-w-[360px]">
            <div className="mb-5 h-px w-full bg-white/25" />
            <p className="text-[14px] leading-relaxed text-[#ddd1c7]">
              Send Solana or USDC face to face when mobile data drops. Durable nonces keep signed transactions valid until either party reconnects.
            </p>
            <div className="mt-6">
              <Link
                href="/wallet"
                className="inline-flex items-center gap-2.5 rounded-full border border-[#8a644d]/50 bg-gradient-to-b from-[#6e4b37] via-[#593a29] to-[#472d1f] py-2 pl-4 pr-2 text-[13px] font-semibold text-[#faf8f5] transition hover:brightness-105"
              >
                <span>Open Mobile Wallet</span>
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#faf8f5] text-[#472d1f]">
                  <ArrowRight className="h-3.5 w-3.5" />
                </span>
              </Link>
            </div>
          </div>
        </div>
      </div>

      {/* Expanded 3-Pillar Architecture Grid */}
      <div className="mt-6 grid gap-5 md:grid-cols-3">
        <article className="relative overflow-hidden rounded-[26px] border border-[#e6ded4] bg-white p-6">
          <div
            className="pointer-events-none absolute inset-0 opacity-[0.04]"
            style={{
              backgroundImage: 'radial-gradient(#593a29 0.9px, transparent 0.9px)',
              backgroundSize: '10px 10px',
            }}
          />
          <div className="relative z-10">
            <div className="flex items-center justify-between">
              <div className="flex h-10 w-10 items-center justify-center rounded-[13px] border border-[#e6ded4] bg-[#faf8f5]">
                <RelicLockIcon className="h-5 w-5" />
              </div>
              <span className="font-mono-code text-[11px] font-semibold text-[#7a543e]">01</span>
            </div>

            <h3 className="mt-5 text-[1.15rem] font-semibold tracking-[-0.02em] text-[#1c1714]">
              Durable Nonce Vaults
            </h3>
            <p className="mt-2 text-[13.5px] leading-relaxed text-[#6b5e54]">
              Normal Solana transactions expire within seconds. Locking funds initializes an on-chain durable nonce account so offline Relics stay broadcastable indefinitely.
            </p>

            <div className="mt-5 flex items-center justify-between rounded-[16px] border border-[#ede5dc] bg-[#faf8f5] px-3.5 py-2.5 text-[12px]">
              <span className="font-medium text-[#6b5e54]">Supported coins</span>
              <span className="inline-flex items-center gap-1.5 font-semibold text-[#593a29]">
                <SolSymbol className="h-3.5 w-3.5" />
                <span>SOL ·</span>
                <UsdcSymbol className="h-3.5 w-3.5" />
                <span>USDC</span>
              </span>
            </div>
          </div>
        </article>

        <article className="relative overflow-hidden rounded-[26px] border border-[#e6ded4] bg-white p-6">
          <div
            className="pointer-events-none absolute inset-0 opacity-[0.04]"
            style={{
              backgroundImage: 'radial-gradient(#593a29 0.9px, transparent 0.9px)',
              backgroundSize: '10px 10px',
            }}
          />
          <div className="relative z-10">
            <div className="flex items-center justify-between">
              <div className="flex h-10 w-10 items-center justify-center rounded-[13px] border border-[#e6ded4] bg-[#faf8f5]">
                <RelicShieldSolidIcon className="h-5 w-5" />
              </div>
              <span className="font-mono-code text-[11px] font-semibold text-[#7a543e]">02</span>
            </div>

            <h3 className="mt-5 text-[1.15rem] font-semibold tracking-[-0.02em] text-[#1c1714]">
              Ed25519 Keys &amp; Smart Detection
            </h3>
            <p className="mt-2 text-[13.5px] leading-relaxed text-[#6b5e54]">
              Standard Solana keys stay encrypted inside your browser database. When offline, Send switches automatically into Relic signing without any extra switches.
            </p>

            <div className="mt-5 flex items-center justify-between rounded-[16px] border border-[#ede5dc] bg-[#faf8f5] px-3.5 py-2.5 text-[12px]">
              <span className="font-medium text-[#6b5e54]">Replay protection</span>
              <span className="font-semibold text-[#593a29]">Nonce lock</span>
            </div>
          </div>
        </article>

        <article className="relative overflow-hidden rounded-[26px] border border-[#e6ded4] bg-white p-6">
          <div
            className="pointer-events-none absolute inset-0 opacity-[0.04]"
            style={{
              backgroundImage: 'radial-gradient(#593a29 0.9px, transparent 0.9px)',
              backgroundSize: '10px 10px',
            }}
          />
          <div className="relative z-10">
            <div className="flex items-center justify-between">
              <div className="flex h-10 w-10 items-center justify-center rounded-[13px] border border-[#e6ded4] bg-[#faf8f5]">
                <ActivityVaultStoneIcon className="h-5 w-5" />
              </div>
              <span className="font-mono-code text-[11px] font-semibold text-[#7a543e]">03</span>
            </div>

            <h3 className="mt-5 text-[1.15rem] font-semibold tracking-[-0.02em] text-[#1c1714]">
              Persistent Relay &amp; SPL Claim
            </h3>
            <p className="mt-2 text-[13.5px] leading-relaxed text-[#6b5e54]">
              Usernames resolve without copying Solana public keys. Sender vaults cover network fees and token account creation automatically when claiming USDC.
            </p>

            <div className="mt-5 flex items-center justify-between rounded-[16px] border border-[#ede5dc] bg-[#faf8f5] px-3.5 py-2.5 text-[12px]">
              <span className="font-medium text-[#6b5e54]">Settlement chain</span>
              <span className="inline-flex items-center gap-1 font-semibold text-[#593a29]">
                <SolSymbol className="h-3.5 w-3.5" />
                <span>Solana Devnet</span>
              </span>
            </div>
          </div>
        </article>
      </div>

      {/* End-to-End Flow Strip */}
      <div className="mt-5 rounded-[24px] border border-[#e6ded4] bg-[#f5efe8]/80 px-6 py-5">
        <div className="grid items-center gap-4 text-center md:grid-cols-5">
          <div className="rounded-[16px] border border-white bg-white/85 px-4 py-3">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[#7c6a5e]">1. Fund</div>
            <div className="mt-1 inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#1c1714]">
              <span>Lock</span>
              <SolSymbol className="h-3.5 w-3.5 text-[#593a29]" />
              <UsdcSymbol className="h-3.5 w-3.5 text-[#593a29]" />
            </div>
          </div>

          <div className="hidden justify-center md:flex" aria-hidden="true">
            <ArrowRight className="h-4 w-4 text-[#9c7157]" />
          </div>

          <div className="rounded-[16px] border border-white bg-white/85 px-4 py-3">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[#7c6a5e]">2. Offline Sign</div>
            <div className="mt-1 inline-flex items-center gap-1 text-[13px] font-semibold text-[#1c1714]">
              <RelicCrystalNavIcon className="h-3.5 w-3.5" />
              <span>Send Relic</span>
            </div>
          </div>

          <div className="hidden justify-center md:flex" aria-hidden="true">
            <ArrowRight className="h-4 w-4 text-[#9c7157]" />
          </div>

          <div className="rounded-[16px] border border-[#dfd2c3] bg-gradient-to-b from-[#6e4b37] to-[#472d1f] px-4 py-3 text-white">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[#e8d5c2]">3. Claim</div>
            <div className="mt-1 inline-flex items-center gap-1 text-[13px] font-semibold">
              <span>Crack &amp; Settle</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
