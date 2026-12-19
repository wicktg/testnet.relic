'use client';

import { useState } from 'react';
import Link from 'next/link';
import { SlidersHorizontal, Info, RotateCcw } from 'lucide-react';
import { RelicLogo } from './RelicLogo';

export function SimulatorSection() {
  const [deposit, setDeposit] = useState(0.002);
  const [voucherPct, setVoucherPct] = useState(25);
  const [ttlMinutes, setTtlMinutes] = useState(10);

  const voucherEth = Number(((deposit * voucherPct) / 100).toFixed(4));
  const exitEth = Math.max(0, Number((deposit - voucherEth).toFixed(4)));

  const barData = [
    { label: 'Dep', voucherH: 22, exitH: 64 },
    { label: 'Pay 1', voucherH: Math.max(14, Math.round(voucherPct * 0.72)), exitH: 26 },
    { label: 'Pay 2', voucherH: Math.max(12, Math.round(voucherPct * 0.52)), exitH: 30 },
    { label: 'Pay 3', voucherH: Math.max(10, Math.round(voucherPct * 0.36)), exitH: 34 },
    { label: 'Exit', voucherH: 14, exitH: Math.max(16, Math.round(((100 - voucherPct) / 100) * 76)) },
  ];

  const handleDepositChange = (val: string) => {
    const num = Math.max(0.001, Math.min(1, Number(val) || 0.002));
    setDeposit(num);
  };

  const handleVoucherChange = (val: string) => {
    const num = Math.max(0.0001, Math.min(deposit, Number(val) || 0.0005));
    const pct = Math.max(1, Math.min(100, Math.round((num / deposit) * 100)));
    setVoucherPct(pct);
  };

  const reset = () => {
    setDeposit(0.002);
    setVoucherPct(25);
    setTtlMinutes(10);
  };

  return (
    <section
      id="simulator"
      className="relative overflow-hidden py-24"
      style={{
        backgroundImage: 'url(/images/sim-hills-bg.jpg)',
        backgroundSize: 'cover',
        backgroundPosition: 'bottom center',
      }}
    >
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#faf8f5] via-transparent to-transparent" />

      {/* Floating 3D Brown/Obsidian Tokens matching Mineral Screenshot 2 */}
      <div
        className="pointer-events-none absolute left-[12%] top-20 hidden h-12 w-12 -rotate-12 items-center justify-center rounded-full border border-white/60 bg-gradient-to-br from-[#9c7157] to-[#4a3123] text-[11px] font-bold text-[#faf8f5] shadow-[0_14px_30px_rgba(20,16,14,0.18)] lg:flex"
        aria-hidden="true"
      >
        ETH
      </div>
      <div
        className="pointer-events-none absolute right-[13%] top-32 hidden h-12 w-12 rotate-12 items-center justify-center rounded-full border border-white/60 bg-gradient-to-br from-[#3a2a21] to-[#14100e] text-[11px] font-bold text-[#faf8f5] shadow-[0_14px_30px_rgba(20,16,14,0.18)] lg:flex"
        aria-hidden="true"
      >
        SIG
      </div>

      <div className="relative z-10 mx-auto max-w-[1040px] px-4 sm:px-6">
        <div className="mx-auto max-w-[600px] text-center">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#e6ded4] bg-white/90 px-3.5 py-1 text-[12px] font-medium text-[#6b5e54]">
            <SlidersHorizontal className="h-3.5 w-3.5 text-[#7a543e]" />
            Simulator
          </span>

          <h2 className="mt-4 text-[2.1rem] font-semibold leading-[1.1] tracking-[-0.035em] text-[#1c1714] sm:text-[2.95rem]">
            See your offline <span className="text-[#7c6a5e]">potential</span>
          </h2>

          <div className="mt-4 inline-flex items-center gap-3 rounded-[14px] border border-[#e6ded4] bg-white/90 px-4 py-2 shadow-xs">
            <span className="text-[19px] font-bold tracking-tight tabular-nums text-[#1c1714]">
              +{voucherPct}%
            </span>
            <svg className="h-5 w-14" viewBox="0 0 56 20" fill="none" aria-hidden="true">
              <path
                d="M2 16 C14 14, 22 6, 34 11 C42 14, 48 4, 54 2"
                stroke="#7A543E"
                strokeWidth="2"
                strokeLinecap="round"
              />
            </svg>
            <span className="flex h-5 w-5 items-center justify-center rounded-md bg-[#14100e] p-0.5">
              <RelicLogo className="h-full w-full brightness-150" />
            </span>
          </div>

          <p className="mt-3 text-[13.5px] text-[#6b5e54]">
            Preview how much ETH stays ready to withdraw after sending an offline payment.
          </p>
        </div>

        {/* 2-Column Bento matching Mineral Calculator */}
        <div className="mt-10 grid gap-5 lg:grid-cols-[360px_minmax(0,1fr)]">
          {/* Left Column */}
          <div className="flex flex-col gap-5">
            {/* Bespoke Collateral & Balance Card */}
            <div className="relative min-h-[215px] overflow-hidden rounded-[22px] border border-[#3a2a21] bg-[#2c1f18] p-6 text-white shadow-[0_18px_40px_rgba(20,16,14,0.14)]">
              <img
                src="/images/sim-collateral-card.jpg"
                alt="Collateral and offline payment balance blocks"
                className="absolute inset-0 h-full w-full object-cover object-center"
              />
              <div className="absolute inset-0 bg-gradient-to-r from-[#14100e]/80 via-[#2c1f18]/40 to-transparent" />
              <div className="relative z-10 flex h-full flex-col justify-between">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-white/90 p-1 shadow-xs">
                  <RelicLogo className="h-full w-full" />
                </span>
                <p className="mt-10 max-w-[235px] text-[17.5px] font-medium leading-[1.32] tracking-[-0.015em]">
                  Easily estimate your offline payments and remaining balance in seconds
                </p>
              </div>
            </div>

            {/* Stacked Pill Bar Chart Card */}
            <div className="flex flex-1 flex-col justify-between rounded-[22px] border border-[#e6ded4] bg-white/95 p-6 shadow-[0_18px_40px_rgba(20,16,14,0.06)]">
              <div className="flex items-center gap-4 text-[11px] font-medium text-[#6b5e54]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-sm bg-[#14100e]" />
                  Safe Exit
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-sm bg-[#9c7157]" />
                  Offline Vouchers
                </span>
              </div>

              <div className="mt-6 grid h-[170px] grid-cols-5 items-end gap-3">
                {barData.map((col) => (
                  <div key={col.label} className="flex h-full flex-col items-center justify-end gap-2">
                    <div className="flex w-6 flex-1 flex-col justify-end gap-1 overflow-hidden rounded-full bg-[#f5f0ea] p-0.5">
                      <div
                        className="w-full rounded-full bg-gradient-to-t from-[#7a543e] to-[#b88f74] transition-all duration-200"
                        style={{ height: `${col.voucherH}%` }}
                      />
                      <div
                        className="w-full rounded-full bg-gradient-to-t from-[#14100e] to-[#4a372c] transition-all duration-200"
                        style={{ height: `${col.exitH}%` }}
                      />
                    </div>
                    <span className="text-[11px] font-medium text-[#7c6a5e]">{col.label}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Right Interactive Simulator Card */}
          <div className="flex flex-col justify-between gap-6 rounded-[22px] border border-[#e6ded4] bg-white/95 p-7 shadow-[0_22px_50px_rgba(20,16,14,0.08)]">
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1.5 block text-[12px] font-medium text-[#7c6a5e]">
                  Locked Balance (ETH)
                </span>
                <div className="flex items-center justify-between rounded-[10px] border border-[#e6ded4] bg-[#faf8f5] px-3.5 py-2.5">
                  <input
                    id="sim-deposit-input"
                    type="number"
                    step="0.0005"
                    min="0.001"
                    max="1"
                    value={deposit}
                    onChange={(e) => handleDepositChange(e.target.value)}
                    className="w-full bg-transparent text-[15px] font-semibold tabular-nums text-[#1c1714] outline-none"
                  />
                  <Info className="h-4 w-4 shrink-0 text-[#b5a79a]" />
                </div>
              </label>

              <label className="block">
                <span className="mb-1.5 block text-[12px] font-medium text-[#7c6a5e]">
                  Payment Amount (ETH)
                </span>
                <div className="flex items-center justify-between rounded-[10px] border border-[#e6ded4] bg-[#faf8f5] px-3.5 py-2.5">
                  <input
                    id="sim-voucher-input"
                    type="number"
                    step="0.0001"
                    min="0.0001"
                    max={deposit}
                    value={voucherEth}
                    onChange={(e) => handleVoucherChange(e.target.value)}
                    className="w-full bg-transparent text-[15px] font-semibold tabular-nums text-[#1c1714] outline-none"
                  />
                  <Info className="h-4 w-4 shrink-0 text-[#b5a79a]" />
                </div>
              </label>
            </div>

            {/* Slider 1 */}
            <div>
              <div className="mb-2 flex items-center justify-between text-[13px] font-medium">
                <span className="text-[#1c1714]">Share to Send</span>
                <span
                  id="sim-pct-label"
                  className="rounded-full bg-[#7a543e]/12 px-2.5 py-0.5 text-[12px] font-semibold tabular-nums text-[#7a543e]"
                >
                  {voucherPct}% of balance
                </span>
              </div>
              <input
                id="sim-voucher-slider"
                type="range"
                min={1}
                max={100}
                value={voucherPct}
                onChange={(e) => setVoucherPct(Number(e.target.value))}
                className="relic-range"
                style={{
                  background: `linear-gradient(to right, #7a543e 0%, #7a543e ${voucherPct}%, #ebe3da ${voucherPct}%, #ebe3da 100%)`,
                }}
              />
              <div className="mt-1.5 flex justify-between text-[11px] text-[#8d7d71]">
                <span>1%</span>
                <span>25%</span>
                <span>50%</span>
                <span>75%</span>
                <span>100%</span>
              </div>
            </div>

            {/* Slider 2 */}
            <div>
              <div className="mb-2 flex items-center justify-between text-[13px] font-medium">
                <span className="text-[#1c1714]">Valid For</span>
                <span
                  id="sim-ttl-label"
                  className="rounded-full bg-[#7a543e]/12 px-2.5 py-0.5 text-[12px] font-semibold tabular-nums text-[#7a543e]"
                >
                  {ttlMinutes} min
                </span>
              </div>
              <input
                id="sim-ttl-slider"
                type="range"
                min={2}
                max={60}
                value={ttlMinutes}
                onChange={(e) => setTtlMinutes(Number(e.target.value))}
                className="relic-range"
                style={{
                  background: `linear-gradient(to right, #7a543e 0%, #7a543e ${Math.round(((ttlMinutes - 2) / 58) * 100)}%, #ebe3da ${Math.round(((ttlMinutes - 2) / 58) * 100)}%, #ebe3da 100%)`,
                }}
              />
              <div className="mt-1.5 flex justify-between text-[11px] text-[#8d7d71]">
                <span>2 min</span>
                <span>15 min</span>
                <span>30 min</span>
                <span>45 min</span>
                <span>60 min</span>
              </div>
            </div>

            {/* Projected Output Well */}
            <div className="rounded-[16px] bg-[#f5f1ec] p-6 text-center">
              <div className="text-[12px] font-medium text-[#7c6a5e]">Remaining Balance</div>
              <div
                id="sim-exit-value"
                className="mt-1 text-[34px] font-semibold tracking-[-0.03em] tabular-nums text-[#1c1714]"
              >
                {exitEth.toFixed(4)} <span className="text-[18px] font-medium text-[#7c6a5e]">ETH</span>
              </div>
              <div className="mt-1 text-[12px] font-medium text-[#7a543e]">
                2 min safety wait · Valid for {ttlMinutes} min
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
                <Link
                  href="/wallet"
                  className="rounded-full bg-[#14100e] px-5 py-2.5 text-[13px] font-semibold text-[#faf8f5] transition-colors hover:bg-[#2a201b]"
                >
                  Open in Wallet
                </Link>
                <button
                  id="sim-reset"
                  type="button"
                  onClick={reset}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#dfd5ca] bg-white px-4 py-2.5 text-[13px] font-semibold text-[#1c1714] transition-colors hover:border-[#7a543e]"
                >
                  <span>Reset</span>
                  <RotateCcw className="h-3.5 w-3.5 text-[#7a543e]" />
                </button>
              </div>
            </div>

            <p className="text-center text-[11px] leading-relaxed text-[#8d7d71]">
              * Payments can be claimed on Robinhood Testnet anytime before expiry by either the sender or the receiver.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
