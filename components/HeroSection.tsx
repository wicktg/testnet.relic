'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import {
  RelicCrystalNavIcon,
  RelicLockIcon,
  RelicNetworkStoneIcon,
  RelicSendIcon,
  RelicShieldSolidIcon,
  SolSymbol,
  UsdcSymbol,
} from './RelicBrandIcons';
import { RelicLogo } from './RelicLogo';

const LEFT_NODES = [
  { id: 'shield', title: 'Ed25519 Offline Seal', pos: 'left-[15%] top-[92px]' },
  { id: 'network', title: 'Solana Devnet', pos: 'left-[5.5%] top-[192px]' },
  { id: 'send', title: 'Instant Transfer', pos: 'left-[15.5%] top-[312px]' },
];

const RIGHT_NODES = [
  { id: 'crystal', title: 'Obsidian Relics', pos: 'right-[15%] top-[92px]' },
  { id: 'sol', title: 'Native SOL & USDC', pos: 'right-[5.5%] top-[192px]' },
  { id: 'lock', title: 'Durable Nonce Vault', pos: 'right-[15.5%] top-[312px]' },
];

function renderNodeIcon(id: string) {
  switch (id) {
    case 'shield':
      return <RelicShieldSolidIcon className="h-5 w-5" />;
    case 'network':
      return <RelicNetworkStoneIcon className="h-5 w-5" />;
    case 'send':
      return <RelicSendIcon className="h-5 w-5" />;
    case 'crystal':
      return <RelicCrystalNavIcon className="h-5 w-5" />;
    case 'sol':
      return <SolSymbol className="h-5 w-5 text-[#593a29]" />;
    case 'lock':
      return <RelicLockIcon className="h-5 w-5" />;
    default:
      return <UsdcSymbol className="h-5 w-5 text-[#593a29]" />;
  }
}

export function HeroSection() {
  const [phoneTab, setPhoneTab] = useState<'sol' | 'usdc'>('sol');

  return (
    <section className="relative overflow-hidden bg-gradient-to-b from-[#ffffff] via-[#faf8f5] to-[#faf8f5] px-4 pb-12 pt-14 text-center sm:px-6 md:pt-20">
      {/* Radiating Circuit Network (Desktop) */}
      <div
        className="pointer-events-none absolute inset-x-0 top-0 mx-auto hidden h-[520px] max-w-[1260px] lg:block"
        aria-hidden="true"
      >
        <svg className="h-full w-full" viewBox="0 0 1260 520" fill="none" preserveAspectRatio="xMidYMid slice">
          <path d="M90 214 H230 L330 314 H480" stroke="#E5DDD3" strokeWidth="1.2" />
          <path d="M210 114 H290 L388 214 H490" stroke="#E5DDD3" strokeWidth="1.2" />
          <path d="M210 334 H305 L395 244 H495" stroke="#E5DDD3" strokeWidth="1.2" />
          <path d="M1170 214 H1030 L930 314 H780" stroke="#E5DDD3" strokeWidth="1.2" />
          <path d="M1050 114 H970 L872 214 H770" stroke="#E5DDD3" strokeWidth="1.2" />
          <path d="M1050 334 H955 L865 244 H765" stroke="#E5DDD3" strokeWidth="1.2" />
          <path d="M290 114 L348 172" stroke="#7A543E" strokeWidth="2" strokeLinecap="round" opacity="0.65" />
          <path d="M970 114 L912 172" stroke="#7A543E" strokeWidth="2" strokeLinecap="round" opacity="0.65" />
          <path d="M262 246 L305 289" stroke="#9C7157" strokeWidth="1.8" strokeLinecap="round" opacity="0.45" />
          <path d="M998 246 L955 289" stroke="#9C7157" strokeWidth="1.8" strokeLinecap="round" opacity="0.45" />
        </svg>

        {LEFT_NODES.map((n) => (
          <div
            key={n.id}
            title={n.title}
            className={`absolute flex h-11 w-11 items-center justify-center rounded-full border border-[#e6ded4] bg-white shadow-[0_8px_22px_rgba(28,23,20,0.06)] ${n.pos}`}
          >
            {renderNodeIcon(n.id)}
          </div>
        ))}

        {RIGHT_NODES.map((n) => (
          <div
            key={n.id}
            title={n.title}
            className={`absolute flex h-11 w-11 items-center justify-center rounded-full border border-[#e6ded4] bg-white shadow-[0_8px_22px_rgba(28,23,20,0.06)] ${n.pos}`}
          >
            {renderNodeIcon(n.id)}
          </div>
        ))}
      </div>

      {/* Centered Editorial Hero Copy */}
      <div className="relative z-10 mx-auto max-w-[760px]">
        <h1 className="text-[2.35rem] font-semibold leading-[1.06] tracking-[-0.04em] text-[#1c1714] sm:text-[3.4rem] md:text-[4.1rem]">
          A clear{' '}
          <span className="relative mx-1 inline-flex h-10 w-10 -translate-y-1 items-center justify-center overflow-visible align-middle sm:h-12 sm:w-12">
            <img
              src="/images/hero-phone-portrait.jpg"
              alt=""
              className="h-full w-full rounded-[12px] border border-[#e6ded4] object-cover object-top shadow-[0_6px_16px_rgba(28,23,20,0.12)]"
            />
            <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full border-2 border-white bg-[#7a543e]">
              <span className="h-1.5 w-1.5 rounded-full bg-white" />
            </span>
          </span>{' '}
          entry <span className="text-[#7c6a5e]">to the</span>
          <br className="hidden sm:inline" /> offline{' '}
          <span className="mx-1 inline-flex -translate-y-1 items-center align-middle">
            <span className="flex h-10 w-10 items-center justify-center rounded-full border-2 border-white bg-gradient-to-br from-[#f3ede6] to-[#ded2c5] text-[#472d1f] shadow-md sm:h-11 sm:w-11">
              <SolSymbol className="h-5 w-5" />
            </span>
            <span className="-ml-2.5 flex h-10 w-10 items-center justify-center rounded-full border-2 border-white bg-gradient-to-br from-[#faf8f5] to-[#e7dfd6] text-[#593a29] shadow-md sm:h-11 sm:w-11">
              <UsdcSymbol className="h-5 w-5" />
            </span>
          </span>{' '}
          <span className="text-[#7c6a5e]">Solana</span>
          <br />
          payments
        </h1>

        <p className="mx-auto mt-5 max-w-[460px] text-[14.5px] leading-relaxed text-[#6b5e54] sm:text-[15.5px]">
          Send Solana and USDC with zero signal. Lock funds in your offline vault, pass a signed Relic to any friend, and crack it open on-chain.
        </p>

        <div className="mt-6">
          <Link
            href="/wallet"
            className="inline-flex items-center gap-3 rounded-full border border-[#8a644d]/40 bg-gradient-to-b from-[#6e4b37] via-[#593a29] to-[#472d1f] py-2 pl-5 pr-2 text-[13.5px] font-semibold text-[#faf8f5] shadow-[0_12px_28px_rgba(71,45,31,0.22)] transition hover:scale-[1.01] hover:brightness-105"
          >
            <span>Open Mobile Wallet</span>
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#faf8f5] text-[#472d1f]">
              <ArrowRight className="h-3.5 w-3.5" />
            </span>
          </Link>
        </div>

        {/* Centered Realistic iPhone Frame */}
        <div className="mt-10 flex justify-center sm:mt-12">
          <div className="w-[292px] rounded-[46px] border border-[#3d3028] bg-gradient-to-b from-[#29201b] to-[#14100e] p-[9px] shadow-[0_32px_72px_rgba(20,16,14,0.22)] sm:w-[310px]">
            <div className="relative overflow-hidden rounded-[37px] bg-[#1e1714] text-left text-white">
              <img
                src="/images/hero-phone-portrait.jpg"
                alt="Relic Mobile Wallet preview"
                className="absolute inset-0 h-full w-full object-cover object-[74%_20%]"
              />
              <div className="absolute inset-0 bg-gradient-to-b from-[#3d2b20]/70 via-[#2a1d15]/45 to-[#14100e]/85" />

              <div className="relative z-10 flex min-h-[540px] flex-col justify-between p-4 pb-6">
                <div>
                  <div className="mx-auto mb-3.5 h-[20px] w-[86px] rounded-full bg-[#0e0b09]" />
                  <div className="mb-4 flex items-center justify-center gap-2">
                    <span className="flex h-5 w-5 items-center justify-center rounded-md bg-white/95 p-0.5">
                      <RelicLogo className="h-full w-full" />
                    </span>
                    <span className="text-[14px] font-semibold tracking-tight text-white">Relic</span>
                  </div>

                  <div className="rounded-[22px] border border-white/35 bg-[#1c140f]/30 p-4 backdrop-blur-md">
                    <div className="flex items-start justify-between">
                      <div>
                        <div className="text-[13px] font-semibold text-white">Offline Vault</div>
                        <div className="text-[11px] text-white/75">Solana Devnet</div>
                      </div>
                      <span className="rounded-full bg-white/15 px-2 py-0.5 font-mono-code text-[10px] text-white/90">
                        Active
                      </span>
                    </div>

                    <div className="mt-10">
                      <div className="text-[11px] text-white/75">
                        {phoneTab === 'sol' ? 'Locked SOL balance' : 'Offline USDC Relic'}
                      </div>
                      <div className="mt-0.5 inline-flex items-center gap-1.5 text-[28px] font-semibold leading-tight tracking-[-0.03em] tabular-nums text-white">
                        {phoneTab === 'sol' ? (
                          <SolSymbol className="h-5 w-5 text-[#e8d5c2]" />
                        ) : (
                          <UsdcSymbol className="h-5 w-5 text-[#e8d5c2]" />
                        )}
                        <span>{phoneTab === 'sol' ? '1.250' : '25.00'}</span>
                      </div>
                    </div>

                    <div className="mt-4 flex gap-2">
                      <button
                        type="button"
                        onClick={() => setPhoneTab('sol')}
                        className={`rounded-full px-3.5 py-1 text-[11px] font-semibold transition ${
                          phoneTab === 'sol'
                            ? 'bg-white text-[#472d1f]'
                            : 'bg-white/20 text-white hover:bg-white/30'
                        }`}
                      >
                        SOL
                      </button>
                      <button
                        type="button"
                        onClick={() => setPhoneTab('usdc')}
                        className={`rounded-full px-3.5 py-1 text-[11px] font-semibold transition ${
                          phoneTab === 'usdc'
                            ? 'bg-white text-[#472d1f]'
                            : 'bg-white/20 text-white hover:bg-white/30'
                        }`}
                      >
                        USDC
                      </button>
                    </div>

                    <svg className="mt-5 h-16 w-full" viewBox="0 0 220 68" fill="none" aria-hidden="true">
                      <path
                        d={
                          phoneTab === 'sol'
                            ? 'M8 56 L52 46 L94 49 L134 24 L172 34 L212 12'
                            : 'M8 52 L56 38 L104 42 L144 18 L182 22 L212 8'
                        }
                        stroke="rgba(255,255,255,0.85)"
                        strokeWidth="1.6"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                      <circle cx="134" cy="24" r="3" fill="#ffffff" />
                      <circle cx="212" cy={phoneTab === 'sol' ? '12' : '8'} r="3.5" fill="#d5b29b" />
                    </svg>
                  </div>
                </div>

                <p className="mx-auto max-w-[200px] text-center text-[11px] leading-snug text-white/85">
                  Built for Solana &amp; USDC offline payments.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
