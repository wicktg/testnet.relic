import Link from 'next/link';
import { ArrowRight } from 'lucide-react';

export function ArchitectureHorizonSection() {
  return (
    <section id="architecture" className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <div className="relative overflow-hidden rounded-[28px] bg-[#14100e] px-7 py-16 text-[#faf8f5] shadow-[0_30px_70px_rgba(20,16,14,0.22)] sm:px-14 sm:py-24">
        <img
          src="/images/horizon-beam.jpg"
          alt=""
          className="absolute inset-0 h-full w-full object-cover object-center opacity-90"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#14100e]/80 via-[#14100e]/35 to-[#14100e]/75" />

        <div className="relative z-10 flex flex-col justify-between gap-10 lg:flex-row lg:items-end">
          <h2 className="max-w-[520px] text-[2.2rem] font-semibold leading-[1.06] tracking-[-0.035em] sm:text-[3.2rem]">
            Expansion
            <br />
            potential <span className="text-[#c5b3a6]">of the</span>
            <br />
            offline ETH
            <br />
            <span className="text-[#c5b3a6]">network</span>
          </h2>

          <div className="max-w-[340px]">
            <div className="mb-5 h-px w-full bg-white/25" />
            <p className="text-[14px] leading-relaxed text-[#ddd1c7]">
              Send ETH face to face even when the signal drops. Whoever gets back online first completes the transfer.
            </p>
            <div className="mt-6">
              <Link
                href="/wallet"
                className="inline-flex items-center gap-2.5 rounded-full bg-[#7a543e] py-2 pl-4 pr-2 text-[13px] font-semibold text-[#faf8f5] transition-colors hover:bg-[#5c3d2c]"
              >
                <span>Open Mobile Wallet</span>
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#faf8f5] text-[#14100e]">
                  <ArrowRight className="h-3.5 w-3.5" />
                </span>
              </Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
