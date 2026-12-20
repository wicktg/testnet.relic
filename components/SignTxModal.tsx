'use client';

import { useEffect, useState } from 'react';
import { copyTextSafe } from '@/lib/clipboard';
import { trackActivity } from '@/lib/activity-tracker';
import { formatShortError } from '@/lib/error-toast';
import { formatUsdEstimate } from '@/lib/sol-price';
import { hasBiometricSet, verifyWalletBiometric } from '@/lib/wallet-storage';
import {
  RelicCheckIcon,
  RelicCloseIcon,
  RelicCopyIcon,
  RelicFingerprintIcon,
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
  solUsdPrice?: number | null;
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

export function SignTxModal({
  preview,
  solUsdPrice = null,
  busy = false,
  onCancel,
  onConfirm,
}: SignTxModalProps) {
  const [copiedField, setCopiedField] = useState<'hash' | 'nonce' | null>(null);
  const [verifyingBio, setVerifyingBio] = useState(false);
  const [bioError, setBioError] = useState<string | null>(null);

  useEffect(() => {
    setCopiedField(null);
    setVerifyingBio(false);
    setBioError(null);
  }, [preview]);

  if (!preview) return null;

  const isBusy = busy || verifyingBio;
  const estUsd = formatUsdEstimate(preview.amountText, solUsdPrice, { withTilde: true });

  const copyField = async (key: 'hash' | 'nonce', val: string) => {
    const ok = await copyTextSafe(val);
    if (ok) {
      setCopiedField(key);
      setTimeout(() => setCopiedField(null), 1200);
    }
  };

  const handleConfirmClick = async () => {
    if (isBusy) return;
    setBioError(null);

    if (!hasBiometricSet()) {
      setBioError('Set up fingerprint first to sign.');
      trackActivity({
        eventType: 'tx_sign_blocked_no_biometric',
        category: 'security',
        actorAddress: preview.fromAddress,
        status: 'blocked',
        metadata: { kind: preview.kind },
      });
      return;
    }

    setVerifyingBio(true);
    try {
      const ok = await verifyWalletBiometric();
      if (!ok) {
        setBioError('Fingerprint did not match.');
        trackActivity({
          eventType: 'biometric_mismatch',
          category: 'security',
          actorAddress: preview.fromAddress,
          status: 'blocked',
          metadata: { kind: preview.kind },
        });
        return;
      }
      trackActivity({
        eventType: 'tx_sign_confirmed',
        category: 'security',
        actorAddress: preview.fromAddress,
        counterpartyAddress: preview.toAddress,
        status: 'success',
        metadata: { kind: preview.kind, digestHash: preview.digestHash },
      });
      onConfirm();
    } catch (err) {
      setBioError(formatShortError(err));
      trackActivity({
        eventType: 'biometric_mismatch',
        category: 'security',
        actorAddress: preview.fromAddress,
        status: 'blocked',
        metadata: { kind: preview.kind },
      });
    } finally {
      setVerifyingBio(false);
    }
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
            disabled={isBusy}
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
          <div className="mt-1.5 flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 leading-none tracking-[-0.03em] tabular-nums">
            <SolSymbol className="h-5 w-5 self-center text-[#593a29]" />
            <span className="text-[1.4rem] font-bold">
              {preview.directionSign}
              {preview.amountText}
            </span>
            <span className="text-[12px] font-semibold text-[#7c6a5e]">SOL</span>
            {estUsd && (
              <span id="sign-tx-usd" className="text-[12px] font-medium text-[#7c6a5e]">
                {estUsd}
              </span>
            )}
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

        {/* Fingerprint Mismatch Error (shown only when verification fails) */}
        {bioError && (
          <div className="mt-2.5 rounded-[14px] border border-[#b33b2e]/25 bg-[#fdf3f2] px-3.5 py-2.5">
            <p id="sign-tx-bio-error" className="text-[11.5px] font-semibold text-[#b33b2e]">
              {bioError}
            </p>
          </div>
        )}

        {/* Actions */}
        <div className="mt-3.5 grid grid-cols-2 gap-2">
          <button
            id="btn-sign-tx-cancel"
            type="button"
            disabled={isBusy}
            onClick={onCancel}
            className="rounded-[14px] border border-[#e6ded4] bg-white py-2.5 text-[12.5px] font-semibold text-[#52463e] disabled:opacity-40"
          >
            Cancel
          </button>
          <button
            id="btn-sign-tx-confirm"
            type="button"
            disabled={isBusy}
            onClick={handleConfirmClick}
            className={`inline-flex items-center justify-center gap-1.5 rounded-[14px] py-2.5 text-[12.5px] font-semibold disabled:opacity-55 ${ROCK_BTN_FLAT}`}
          >
            <RelicFingerprintIcon className="h-3.5 w-3.5" />
            <span>{isBusy ? 'Verifying...' : preview.confirmLabel}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
