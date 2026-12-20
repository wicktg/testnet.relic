'use client';

import { useEffect, useState } from 'react';
import { copyTextSafe } from '@/lib/clipboard';
import { hasPasswordSet, verifyWalletPassword } from '@/lib/wallet-storage';
import {
  RelicCheckIcon,
  RelicCloseIcon,
  RelicCopyIcon,
  RelicEyeClosedIcon,
  RelicEyeOpenIcon,
  RelicLockIcon,
  RelicSendIcon,
  RelicShieldSolidIcon,
  RelicUnlockIcon,
  SolSymbol,
} from './RelicBrandIcons';

export interface TxSignPreview {
  kind: 'send' | 'relic' | 'lock' | 'unlock' | 'claim';
  networkLabel: string;
  actionTitle: string;
  amountText: string;
  directionSign: '-' | '+';
  fromLabel: string;
  fromAddress: string;
  toLabel: string;
  toAddress: string;
  digestHash: string;
  nonceLabel: string;
  nonceValue: string;
  feeText: string;
  simulationStatus: string;
  expiryText?: string;
  confirmLabel: string;
}

interface SignTxModalProps {
  preview: TxSignPreview | null;
  busy?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

function shortVal(v: string): string {
  if (!v || v.length <= 16) return v;
  return `${v.slice(0, 8)}...${v.slice(-6)}`;
}

const ROCK_BTN_FLAT =
  'bg-gradient-to-b from-[#6e4b37] via-[#593a29] to-[#472d1f] text-[#faf8f5] border border-[#8a644d]/40 transition active:scale-[0.985]';

export function SignTxModal({ preview, busy = false, onCancel, onConfirm }: SignTxModalProps) {
  const [copiedField, setCopiedField] = useState<'hash' | 'nonce' | null>(null);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [pwError, setPwError] = useState<string | null>(null);

  useEffect(() => {
    setCopiedField(null);
    setPassword('');
    setShowPassword(false);
    setPwError(null);
  }, [preview]);

  if (!preview) return null;

  const requiresPassword = hasPasswordSet();

  const copyField = async (key: 'hash' | 'nonce', val: string) => {
    const ok = await copyTextSafe(val);
    if (ok) {
      setCopiedField(key);
      setTimeout(() => setCopiedField(null), 1200);
    }
  };

  const handleConfirmClick = () => {
    if (busy) return;
    if (requiresPassword) {
      if (!password) {
        setPwError('Enter wallet password to sign.');
        return;
      }
      if (!verifyWalletPassword(password)) {
        setPwError('Incorrect password. Please try again.');
        return;
      }
    }
    setPassword('');
    setPwError(null);
    onConfirm();
  };

  return (
    <div
      id="sign-tx-modal"
      className="fixed inset-0 z-[92] flex items-center justify-center bg-[#14100e]/30 p-4 backdrop-blur-[6px]"
    >
      <div className="w-full max-w-[336px] overflow-hidden rounded-[24px] border border-white/90 bg-[#faf8f5] p-4 text-[#14100e] animate-[modalPopIn_200ms_cubic-bezier(0.22,1,0.36,1)]">
        {/* Rabby-Style Header */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="flex h-7 w-7 items-center justify-center rounded-[10px] border border-[#e6ded4] bg-white">
              {preview.kind === 'lock' ? (
                <RelicLockIcon className="h-3.5 w-3.5" />
              ) : preview.kind === 'unlock' ? (
                <RelicUnlockIcon className="h-3.5 w-3.5" />
              ) : preview.kind === 'send' ? (
                <RelicSendIcon className="h-3.5 w-3.5" />
              ) : (
                <RelicShieldSolidIcon className="h-3.5 w-3.5" />
              )}
            </div>
            <span className="text-[13.5px] font-bold tracking-tight">{preview.actionTitle}</span>
          </div>

          <button
            id="btn-sign-modal-close"
            type="button"
            disabled={busy}
            onClick={onCancel}
            aria-label="Cancel signing"
            className="flex h-7 w-7 items-center justify-center rounded-full bg-white text-[#6b5e54] disabled:opacity-40"
          >
            <RelicCloseIcon className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Balance Impact */}
        <div className="mt-3.5 rounded-[18px] border border-[#e8dfd5] bg-white px-4 py-3">
          <span className="text-[11px] font-medium text-[#7c6a5e]">Estimated Change</span>
          <div className="mt-1.5 flex items-center gap-1.5 text-[1.4rem] font-bold leading-none tracking-[-0.03em] tabular-nums">
            <SolSymbol className="h-5 w-5 text-[#593a29]" />
            <span>
              {preview.directionSign}
              {preview.amountText}
            </span>
            <span className="text-[12px] font-semibold text-[#7c6a5e]">SOL</span>
          </div>
        </div>

        {/* Technical Signature Details Table (Hash, Nonce, From/To, Fee) */}
        <div className="mt-2.5 space-y-2 rounded-[18px] border border-[#ece3d9] bg-white/85 px-3.5 py-3 text-[11.5px]">
          <div className="flex items-center justify-between gap-3">
            <span className="shrink-0 text-[#7c6a5e]">From</span>
            <span className="truncate font-mono-code font-medium text-[#14100e]">
              {preview.fromLabel} ({shortVal(preview.fromAddress)})
            </span>
          </div>

          <div className="flex items-center justify-between gap-3">
            <span className="shrink-0 text-[#7c6a5e]">To</span>
            <span className="truncate font-mono-code font-medium text-[#14100e]">
              {preview.toLabel} ({shortVal(preview.toAddress)})
            </span>
          </div>

          <div className="flex items-center justify-between gap-3 border-t border-[#f2ebe3] pt-2">
            <span className="shrink-0 text-[#7c6a5e]">Hash</span>
            <button
              id="btn-copy-sign-hash"
              type="button"
              onClick={() => copyField('hash', preview.digestHash)}
              className="inline-flex items-center gap-1 font-mono-code font-medium text-[#593a29]"
            >
              <span id="sign-tx-hash">{shortVal(preview.digestHash)}</span>
              {copiedField === 'hash' ? (
                <RelicCheckIcon className="h-3 w-3" />
              ) : (
                <RelicCopyIcon className="h-3 w-3 opacity-70" />
              )}
            </button>
          </div>

          <div className="flex items-center justify-between gap-3">
            <span className="shrink-0 text-[#7c6a5e]">{preview.nonceLabel}</span>
            <button
              id="btn-copy-sign-nonce"
              type="button"
              onClick={() => copyField('nonce', preview.nonceValue)}
              className="inline-flex items-center gap-1 font-mono-code font-medium text-[#14100e]"
            >
              <span id="sign-tx-nonce">{shortVal(preview.nonceValue)}</span>
              {copiedField === 'nonce' ? (
                <RelicCheckIcon className="h-3 w-3 text-[#593a29]" />
              ) : (
                <RelicCopyIcon className="h-3 w-3 opacity-60" />
              )}
            </button>
          </div>

          {preview.expiryText && (
            <div className="flex items-center justify-between gap-3">
              <span className="shrink-0 text-[#7c6a5e]">Expiry</span>
              <span className="font-mono-code font-medium text-[#14100e]">{preview.expiryText}</span>
            </div>
          )}

          <div className="flex items-center justify-between gap-3 border-t border-[#f2ebe3] pt-2">
            <span className="shrink-0 text-[#7c6a5e]">Network Fee</span>
            <span className="font-mono-code font-semibold text-[#593a29]">{preview.feeText}</span>
          </div>
        </div>

        {/* Password Confirmation */}
        {requiresPassword && (
          <div className="mt-2.5 rounded-[16px] border border-[#e8dfd5] bg-white px-3 py-2.5">
            <div className="flex items-center gap-2">
              <RelicLockIcon className="h-3.5 w-3.5 shrink-0" />
              <input
                id="input-sign-tx-password"
                type={showPassword ? 'text' : 'password'}
                value={password}
                disabled={busy}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (pwError) setPwError(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleConfirmClick();
                }}
                placeholder="Confirm with password"
                autoComplete="current-password"
                className="min-w-0 flex-1 bg-transparent text-[12.5px] font-medium text-[#14100e] outline-none placeholder:text-[#9a887a]"
              />
              <button
                type="button"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                onClick={() => setShowPassword((v) => !v)}
                className="shrink-0 text-[#7c6a5e]"
              >
                {showPassword ? <RelicEyeClosedIcon className="h-3.5 w-3.5" /> : <RelicEyeOpenIcon className="h-3.5 w-3.5" />}
              </button>
            </div>
            {pwError && (
              <p id="sign-tx-pw-error" className="mt-1.5 text-[11px] font-semibold text-[#b33b2e]">
                {pwError}
              </p>
            )}
          </div>
        )}

        {/* Actions */}
        <div className="mt-3.5 grid grid-cols-2 gap-2">
          <button
            id="btn-sign-tx-cancel"
            type="button"
            disabled={busy}
            onClick={onCancel}
            className="rounded-[14px] border border-[#e6ded4] bg-white py-2.5 text-[12.5px] font-semibold text-[#52463e] disabled:opacity-40"
          >
            Cancel
          </button>
          <button
            id="btn-sign-tx-confirm"
            type="button"
            disabled={busy}
            onClick={handleConfirmClick}
            className={`rounded-[14px] py-2.5 text-[12.5px] font-semibold disabled:opacity-55 ${ROCK_BTN_FLAT}`}
          >
            {busy ? 'Signing...' : preview.confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
