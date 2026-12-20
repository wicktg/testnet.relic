'use client';

import { useState } from 'react';
import { type RelicAsset, getExplorerTxUrl } from '@shared/relic.mjs';
import { copyTextSafe } from '@/lib/clipboard';
import { formatUsdEstimate } from '@/lib/sol-price';
import { ObsidianRelicStone } from './ObsidianRelicStone';
import {
  AssetSymbol,
  RelicCheckIcon,
  RelicConfirmedSealIcon,
  RelicCopyIcon,
  RelicExternalArrowIcon,
  RelicLockIcon,
  RelicSendIcon,
  RelicUnlockIcon,
} from './RelicBrandIcons';

export interface CenterModalState {
  status: 'pending' | 'success';
  kind: 'relic' | 'send' | 'lock' | 'unlock' | 'claim';
  title: string;
  asset?: RelicAsset;
  amountText?: string;
  amountNum?: number;
  recipientLabel?: string;
  relicName?: string;
  subtitle?: string;
  txSignature?: string;
  confirmedSlot?: number | null;
  statusText?: string;
}

interface CenterTxModalProps {
  modal: CenterModalState | null;
  solUsdPrice?: number | null;
  onClose: () => void;
}

const ROCK_BTN_FLAT =
  'bg-gradient-to-b from-[#6e4b37] via-[#593a29] to-[#472d1f] text-[#faf8f5] border border-[#8a644d]/40 transition active:scale-[0.985]';

function shortSig(sig: string): string {
  if (!sig || sig.length <= 16) return sig;
  return `${sig.slice(0, 8)}...${sig.slice(-6)}`;
}

export function CenterTxModal({ modal, solUsdPrice = null, onClose }: CenterTxModalProps) {
  const [copiedTx, setCopiedTx] = useState(false);

  if (!modal) return null;

  const isPending = modal.status === 'pending';
  const activeAsset: RelicAsset = modal.asset || 'SOL';
  const estUsd = modal.amountText
    ? formatUsdEstimate(modal.amountText, solUsdPrice, { withTilde: true })
    : null;

  const handleCopyTx = async () => {
    if (!modal.txSignature) return;
    const ok = await copyTextSafe(modal.txSignature);
    if (ok) {
      setCopiedTx(true);
      setTimeout(() => setCopiedTx(false), 1200);
    }
  };

  return (
    <div
      id="center-tx-modal"
      className="fixed inset-0 z-[95] flex items-center justify-center bg-[#14100e]/28 p-4 backdrop-blur-[6px]"
    >
      <div
        className="relative w-full max-w-[300px] overflow-hidden rounded-[24px] border border-white/90 bg-[#faf8f5] px-4 py-4 text-center animate-[modalPopIn_200ms_cubic-bezier(0.22,1,0.36,1)]"
        style={{
          backgroundImage:
            'radial-gradient(circle at 18% 0%, rgba(221,230,236,0.65) 0%, transparent 55%), radial-gradient(circle at 90% 100%, rgba(235,213,183,0.6) 0%, transparent 58%)',
        }}
      >
        <div className="relative z-10">
          {isPending ? (
            <div className="mx-auto mb-2.5 flex h-11 w-11 items-center justify-center rounded-[15px] border border-[#dfd2c3] bg-white">
              <svg className="h-6 w-6 animate-spin text-[#593a29]" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <circle cx="12" cy="12" r="9" stroke="#E8DFD5" strokeWidth="2.5" />
                <path d="M12 3A9 9 0 0 1 21 12" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
              </svg>
            </div>
          ) : modal.kind === 'relic' && typeof modal.amountNum === 'number' ? (
            <div className="mx-auto mb-1 flex justify-center">
              <ObsidianRelicStone amount={modal.amountNum} asset={activeAsset} size="sm" />
            </div>
          ) : (
            <div className="relative mx-auto mb-2.5 flex h-11 w-11 items-center justify-center rounded-[15px] border border-white bg-gradient-to-br from-[#f6f3ef] to-[#e7dfd6]">
              {modal.kind === 'lock' ? (
                <RelicLockIcon className="h-5.5 w-5.5" />
              ) : modal.kind === 'unlock' ? (
                <RelicUnlockIcon className="h-5.5 w-5.5" />
              ) : modal.kind === 'send' ? (
                <RelicSendIcon className="h-5.5 w-5.5" />
              ) : (
                <RelicConfirmedSealIcon className="h-6 w-6" />
              )}
              <span className="absolute -bottom-1 -right-1 flex h-4.5 w-4.5 items-center justify-center rounded-full border border-[#faf8f5] bg-[#593a29] text-[#faf8f5]">
                <RelicCheckIcon className="h-2.5 w-2.5" />
              </span>
            </div>
          )}

          {modal.relicName && modal.kind === 'relic' && (
            <span className="inline-flex rounded-full bg-[#eed8b8] px-2.5 py-0.5 text-[10px] font-bold tracking-tight text-[#5c3d2c]">
              {modal.relicName}
            </span>
          )}

          <h3 className="mt-1.5 text-[15px] font-bold tracking-[-0.02em] text-[#14100e]">
            {modal.title}
          </h3>

          {modal.amountText && (
            <div className="mt-1.5 inline-flex flex-wrap items-baseline justify-center gap-x-1.5 gap-y-0.5 leading-none tracking-[-0.02em] tabular-nums text-[#14100e]">
              <AssetSymbol asset={activeAsset} className="h-4.5 w-4.5 self-center text-[#593a29]" />
              <span className="text-[1.28rem] font-bold">{modal.amountText}</span>
              <span className="text-[11.5px] font-semibold text-[#7c6a5e]">{activeAsset}</span>
              {estUsd && (
                <span id="center-tx-usd" className="text-[11.5px] font-medium text-[#7c6a5e]">
                  {estUsd}
                </span>
              )}
            </div>
          )}

          {!isPending && (modal.txSignature || modal.recipientLabel || modal.statusText) && (
            <div className="mt-3 space-y-1.5 rounded-[16px] border border-[#e8dfd5] bg-white/90 px-3 py-2.5 text-left text-[11px]">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#7c6a5e]">Status</span>
                <span className="inline-flex items-center gap-1 font-semibold text-[#593a29]">
                  <RelicCheckIcon className="h-3 w-3" />
                  <span>
                    {modal.statusText || 'Done'}
                    {modal.confirmedSlot ? ` · #${modal.confirmedSlot.toLocaleString()}` : ''}
                  </span>
                </span>
              </div>

              {modal.recipientLabel && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#7c6a5e]">To</span>
                  <span className="truncate font-semibold text-[#14100e]">{modal.recipientLabel}</span>
                </div>
              )}

              {modal.txSignature && (
                <div className="flex items-center justify-between gap-2 border-t border-[#f2ebe3] pt-1.5">
                  <span className="text-[#7c6a5e]">Tx Hash</span>
                  <div className="flex items-center gap-2">
                    <button
                      id="btn-copy-confirmed-tx"
                      type="button"
                      onClick={handleCopyTx}
                      className="inline-flex items-center gap-1 font-mono-code font-medium text-[#593a29]"
                    >
                      <span id="center-tx-hash">{shortSig(modal.txSignature)}</span>
                      {copiedTx ? <RelicCheckIcon className="h-3 w-3" /> : <RelicCopyIcon className="h-3 w-3 opacity-75" />}
                    </button>
                    <a
                      id="link-confirmed-tx-explorer"
                      href={getExplorerTxUrl(modal.txSignature)}
                      target="_blank"
                      rel="noreferrer"
                      aria-label="View on Solana Explorer"
                      className="inline-flex items-center gap-0.5 rounded-full bg-[#f4ece3] px-2 py-0.5 text-[10px] font-semibold text-[#593a29]"
                    >
                      <span>View</span>
                      <RelicExternalArrowIcon className="h-2.5 w-2.5" />
                    </a>
                  </div>
                </div>
              )}
            </div>
          )}

          {modal.subtitle && (
            <p className="mt-2 text-[11px] leading-snug text-[#7c6a5e]">{modal.subtitle}</p>
          )}

          {!isPending && (
            <button
              id="btn-center-modal-done"
              type="button"
              onClick={onClose}
              className={`mt-3.5 w-full rounded-[14px] py-2.5 text-[12.5px] font-semibold ${ROCK_BTN_FLAT}`}
            >
              Done
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
