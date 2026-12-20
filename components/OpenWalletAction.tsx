'use client';

import type { ReactNode } from 'react';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { X } from 'lucide-react';
import { isWalletComingSoonOnly } from '@/lib/wallet-access';
import { RelicLogo } from './RelicLogo';

const COMING_SOON_EVENT = 'relic:coming-soon';

export function OpenWalletLink({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  if (!isWalletComingSoonOnly()) {
    return (
      <Link href="/wallet" className={className}>
        {children}
      </Link>
    );
  }

  return (
    <button
      type="button"
      onClick={() => {
        window.dispatchEvent(new CustomEvent(COMING_SOON_EVENT));
      }}
      className={`${className || ''} cursor-pointer`}
    >
      {children}
    </button>
  );
}

export function ComingSoonPopup() {
  const [visible, setVisible] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const onShow = () => {
      setVisible(true);
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => {
        setVisible(false);
      }, 2800);
    };
    window.addEventListener(COMING_SOON_EVENT, onShow);
    return () => {
      window.removeEventListener(COMING_SOON_EVENT, onShow);
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  if (!visible) return null;

  return (
    <div
      id="coming-soon-toast"
      role="status"
      aria-live="polite"
      className="fixed inset-x-0 top-[76px] z-50 flex justify-center px-4 pointer-events-none"
    >
      <div className="pointer-events-auto flex items-center gap-3 rounded-full border border-[#3a2a21] bg-[#14100e] py-2 pl-3 pr-2.5 text-[#faf8f5] shadow-[0_14px_38px_rgba(20,16,14,0.28)] animate-[slideDown_180ms_ease-out]">
        <RelicLogo className="h-5 w-5 shrink-0" />
        <span className="text-[13px] font-semibold tracking-[-0.01em] text-[#faf8f5]">
          Coming soon
        </span>
        <button
          type="button"
          aria-label="Close"
          onClick={() => setVisible(false)}
          className="flex h-5 w-5 items-center justify-center rounded-full bg-white/10 text-[#c5b3a6] transition hover:bg-white/20 hover:text-white"
        >
          <X className="h-3 w-3" />
        </button>
      </div>
    </div>
  );
}
