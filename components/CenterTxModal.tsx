'use client';

import type { RelicAsset } from '@shared/relic.mjs';
import { ObsidianRelicStone } from './ObsidianRelicStone';
import {
  AssetSymbol,
  RelicLockIcon,
  RelicSendIcon,
  RelicShieldSolidIcon,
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
}

interface CenterTxModalProps {
  modal: CenterModalState | null;
  onClose: () => void;
}

const ROCK_BTN_FLAT =
  'bg-gradient-to-b from-[#6e4b37] via-[#593a29] to-[#472d1f] text-[#faf8f5] border border-[#8a644d]/40 transition active:scale-[0.985]';

export function CenterTxModal({ modal, onClose }: CenterTxModalProps) {
  if (!modal) return null;

  const isPending = modal.status === 'pending';
  const activeAsset: RelicAsset = modal.asset || 'SOL';

  return (
    <div
      id="center-tx-modal"
      className="fixed inset-0 z-[95] flex items-center justify-center bg-[#14100e]/28 p-5 backdrop-blur-[6px]"
    >
      <div
        className="relative w-full max-w-[330px] overflow-hidden rounded-[28px] border border-white/90 bg-[#faf8f5] p-6 text-center animate-[modalPopIn_220ms_cubic-bezier(0.22,1,0.36,1)]"
        style={{
          backgroundImage:
            'radial-gradient(circle at 18% 0%, rgba(221,230,236,0.7) 0%, transparent 55%), radial-gradient(circle at 90% 100%, rgba(235,213,183,0.65) 0%, transparent 58%)',
        }}
      >
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.04]"
          style={{
            backgroundImage: 'radial-gradient(#14100e 0.8px, transparent 0.8px)',
            backgroundSize: '10px 10px',
          }}
        />

        <div className="relative z-10">
          {isPending ? (
            <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full border border-[#dfd2c3] bg-white">
              <div className="h-9 w-9 animate-spin rounded-full border-[3px] border-[#e6ded4] border-t-[#593a29]" />
            </div>
          ) : modal.kind === 'relic' && typeof modal.amountNum === 'number' ? (
            <div className="mx-auto mb-2 flex justify-center">
              <ObsidianRelicStone amount={modal.amountNum} asset={activeAsset} size="md" />
            </div>
          ) : (
            <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-[20px] border border-white bg-gradient-to-br from-[#f6f3ef] to-[#e7dfd6]">
              {modal.kind === 'lock' ? (
                <RelicLockIcon className="h-7 w-7" />
              ) : modal.kind === 'unlock' ? (
                <RelicUnlockIcon className="h-7 w-7 text-[#593a29]" />
              ) : modal.kind === 'send' ? (
                <RelicSendIcon className="h-7 w-7" />
              ) : (
                <RelicShieldSolidIcon className="h-7 w-7" />
              )}
            </div>
          )}

          {modal.relicName && modal.kind === 'relic' && (
            <span className="inline-flex rounded-full bg-[#eed8b8] px-3 py-0.5 text-[11px] font-bold tracking-tight text-[#5c3d2c]">
              {modal.relicName}
            </span>
          )}

          <h3 className="mt-2 text-[1.2rem] font-bold tracking-[-0.02em] text-[#14100e]">
            {modal.title}
          </h3>

          {modal.amountText && (
            <div className="mt-2 inline-flex items-center justify-center gap-1.5 rounded-[16px] border border-[#e6ded4] bg-white/90 px-4 py-2 text-[1.5rem] font-bold tabular-nums text-[#14100e]">
              <AssetSymbol asset={activeAsset} className="h-5 w-5 text-[#593a29]" />
              <span>{modal.amountText}</span>
              <span className="text-[12px] font-semibold text-[#7c6a5e]">{activeAsset}</span>
            </div>
          )}

          {modal.recipientLabel && (
            <div className="mt-2.5 text-[12.5px] font-medium text-[#52463e]">
              To <span className="font-semibold text-[#14100e]">{modal.recipientLabel}</span>
            </div>
          )}

          {modal.subtitle && (
            <p className="mt-1.5 text-[12px] text-[#7c6a5e]">{modal.subtitle}</p>
          )}

          {!isPending && (
            <button
              id="btn-center-modal-done"
              type="button"
              onClick={onClose}
              className={`mt-5 w-full rounded-[16px] py-3 text-[13.5px] font-semibold ${ROCK_BTN_FLAT}`}
            >
              Done
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
