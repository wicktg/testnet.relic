'use client';

import { AlertCircle, X } from 'lucide-react';

interface TopErrorToastProps {
  message: string | null;
  onClose: () => void;
}

export function TopErrorToast({ message, onClose }: TopErrorToastProps) {
  if (!message) return null;

  return (
    <div
      id="top-error-toast"
      role="alert"
      className="pointer-events-none fixed inset-x-3 top-3 z-[90] mx-auto max-w-[420px] animate-[slideDown_180ms_ease-out]"
    >
      <div className="pointer-events-auto flex items-center justify-between gap-2.5 rounded-[16px] border border-[#c48a75]/55 bg-[#47251c]/95 px-3.5 py-2.5 text-[#faf8f5] backdrop-blur-md">
        <div className="flex min-w-0 items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0 text-[#f2bba8]" />
          <span className="truncate text-[12.5px] font-medium leading-tight">{message}</span>
        </div>
        <button
          type="button"
          aria-label="Dismiss error"
          onClick={onClose}
          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white/10 text-white/80"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
