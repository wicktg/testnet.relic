'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  Trash2,
  X,
} from 'lucide-react';
import {
  PublicKey,
  SystemProgram,
  Transaction,
} from '@solana/web3.js';
import bs58 from 'bs58';
import {
  APP_ORIGIN,
  NONCE_ACCOUNT_LENGTH,
  RELIC_CLAIM_FEE_LAMPORTS,
  RELIC_COMPUTE_UNIT_LIMIT,
  RELIC_OFFLINE_TX_FEE_LAMPORTS,
  type RelicAsset,
  SOLANA_CLUSTER,
  buildPriorityFeeInstructions,
  computeRelicDigestHex,
  computeTransactionDigestHex,
  confirmTransactionHttp,
  createVaultDurableNonceAccount,
  createVaultDurableNonceBatch,
  estimatePriorityMicroLamports,
  fetchDurableNonceState,
  fetchSolanaWalletBalances,
  fetchVaultNoncePoolStates,
  formatAssetAmount,
  getDeterministicTxFeeLamports,
  getExplorerTxUrl,
  getClientSolanaRpcUrl,
  getSolanaConnection,
  isValidSolanaAddress,
  normalizeSolanaAddress,
  parseAssetAmount,
  signRelicOffline,
  verifyRelicOffline,
} from '@shared/relic.mjs';
import {
  type BalanceHistoryPoint,
  type InboxEntry,
  type RecentRecipientEntry,
  type SentEntry,
  type SolanaRelicPayload,
  type WalletNotification,
  type WalletRecord,
  addNotification,
  attachDurableTxToSentRelic,
  claimAvailableNonceSlot,
  clearNotifications,
  enrollWalletBiometric,
  flushRelicOutbox,
  getAvailableNonceSlots,
  getBalanceHistory,
  getCachedBalances,
  getInbox,
  getNotifications,
  getRecentRecipients,
  getSavedUsername,
  getSavedWallet,
  getSentRelics,
  getVaultNonceCache,
  getVaultNoncePool,
  type WalletTxHistoryEntry,
  getTxHistory,
  hasBiometricSet,
  hasWalletSetup,
  hydrateLocalDatabase,
  lockWalletSession,
  lookupRecipientUsername,
  markAllNotificationsRead,
  markNonceSlotReserved,
  markServerRelicClaimed,
  mergeNewVaultNonces,
  normalizeUsername,
  reconcileVaultNoncePoolWithChain,
  recordBalancePoint,
  recordRecentRecipient,
  recordTxHistoryEntry,
  resetAllWalletData,
  saveAndRegisterUsername,
  saveCachedBalances,
  saveInbox,
  saveSentRelic,
  saveVaultNonceCache,
  syncIncomingRelicsFromServer,
  syncRelicSendAndOutbox,
  verifyWalletBiometric,
} from '@/lib/wallet-storage';
import { copyTextSafe } from '@/lib/clipboard';
import { flushActivityQueue, trackActivity } from '@/lib/activity-tracker';
import { formatShortError } from '@/lib/error-toast';
import {
  fetchLiveSolPrice,
  formatUsdEstimate,
  getCachedSolPrice,
} from '@/lib/sol-price';
import { type CenterModalState, CenterTxModal } from './CenterTxModal';
import { ObsidianRelicStone } from './ObsidianRelicStone';
import {
  ActivityReceivedStoneIcon,
  ActivitySentStoneIcon,
  ActivityVaultStoneIcon,
  AssetSymbol,
  RelicBellSolidIcon,
  RelicCrystalNavIcon,
  RelicFingerprintIcon,
  RelicGearIcon,
  RelicKeySolidIcon,
  RelicLockIcon,
  RelicPendingBadgeIcon,
  RelicReceiveIcon,
  RelicSendIcon,
  RelicShieldSolidIcon,
  RelicUnlockIcon,
  SolSymbol,
  UsernameVerifiedTick,
} from './RelicBrandIcons';
import { RelicLogo } from './RelicLogo';
import { SignTxModal, type TxSignPreview } from './SignTxModal';
import { TopErrorToast } from './TopErrorToast';
import { WalletOnboardingWizard } from './WalletOnboardingWizard';

const NETWORK_LABEL = SOLANA_CLUSTER === 'devnet' ? 'Solana Devnet' : 'Solana Mainnet';

type WalletScreen = 'home' | 'balance' | 'send' | 'lock' | 'receive' | 'relics';

const ROCK_BTN =
  'bg-gradient-to-b from-[#6e4b37] via-[#593a29] to-[#472d1f] text-[#faf8f5] border border-[#8a644d]/40 transition active:scale-[0.985]';

function buildCurvePoints(
  values: number[],
  width: number,
  height: number,
  padY = 12
): { path: string; points: Array<{ x: number; y: number; val: number }> } {
  const safe = values.length >= 2 ? values : [values[0] ?? 0, values[0] ?? 0];
  const minVal = Math.min(...safe);
  const maxVal = Math.max(...safe);
  const span = maxVal - minVal;
  const usableH = Math.max(8, height - padY * 2);

  const points = safe.map((val, i) => {
    const x = (i / Math.max(1, safe.length - 1)) * width;
    const norm = span > 1e-9 ? (val - minVal) / span : 0.5;
    const y = height - padY - norm * usableH;
    return { x, y, val };
  });

  let d = `M${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
  for (let i = 1; i < points.length; i++) {
    const prev = points[i - 1];
    const curr = points[i];
    const cx = ((prev.x + curr.x) / 2).toFixed(1);
    d += ` C${cx} ${prev.y.toFixed(1)}, ${cx} ${curr.y.toFixed(1)}, ${curr.x.toFixed(1)} ${curr.y.toFixed(1)}`;
  }
  return { path: d, points };
}

function buildCurvePath(values: number[], width: number, height: number, padY = 12): string {
  return buildCurvePoints(values, width, height, padY).path;
}

function getLast7DaysLabels() {
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const out: Array<{ num: string; label: string; active: boolean }> = [];
  const now = Date.now();
  for (let offset = 6; offset >= 0; offset--) {
    const dt = new Date(now - offset * 86_400_000);
    out.push({
      num: String(dt.getDate()),
      label: days[dt.getDay()],
      active: offset === 0,
    });
  }
  return out;
}

function shortAddr(addr: string) {
  if (!addr || addr.length < 10) return addr;
  return `${addr.slice(0, 5)}...${addr.slice(-4)}`;
}

function formatShortTime(ts: number) {
  return new Date(ts).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
  });
}

function formatSentElapsed(ts: number): string {
  const diffMs = Math.max(0, Date.now() - ts);
  const hours = Math.floor(diffMs / 3_600_000);
  if (hours < 1) return '<1h ago';
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

function looksLikeInvalidSolanaAddress(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed || isValidSolanaAddress(trimmed)) return false;
  if (trimmed.startsWith('@')) {
    return trimmed.length > 1 && !/^@[a-z0-9_]{1,18}$/.test(trimmed);
  }
  return !/^[a-z0-9_]{1,18}$/.test(trimmed);
}

function formatAssetDisplay(baseUnits: bigint, _asset: RelicAsset = 'SOL'): string {
  if (baseUnits <= 0n) return '0.000';
  const num = Number(formatAssetAmount(baseUnits, 'SOL'));
  if (num < 0.0001) return '<0.0001';
  const fixed4 = num.toFixed(4);
  return fixed4.endsWith('0') ? num.toFixed(3) : fixed4;
}

const DEFAULT_SOLANA_RENT_EXEMPT_LAMPORTS = 329_600n;
const DEFAULT_NONCE_RENT_EXEMPT_LAMPORTS = 535_600n;

async function validateSolanaTransferPreflight(opts: {
  conn: ReturnType<typeof getSolanaConnection>;
  sourcePubkey: PublicKey;
  destPubkey: PublicKey;
  feePayerPubkey: PublicKey;
  amountLamports: bigint;
  feeLamports: bigint;
  allowSweepToZero?: boolean;
}): Promise<{ error: string | null; adjustedAmount?: bigint; rentMin: bigint }> {
  const {
    conn,
    sourcePubkey,
    destPubkey,
    feePayerPubkey,
    amountLamports,
    feeLamports,
    allowSweepToZero = false,
  } = opts;
  const sameFeePayer = sourcePubkey.equals(feePayerPubkey);

  const [sourceBalNum, destBalNum, feePayerBalNum, rentMinNum] = await Promise.all([
    conn.getBalance(sourcePubkey, 'confirmed'),
    conn.getBalance(destPubkey, 'confirmed'),
    sameFeePayer ? Promise.resolve(0) : conn.getBalance(feePayerPubkey, 'confirmed'),
    conn.getMinimumBalanceForRentExemption(0).catch(() => Number(DEFAULT_SOLANA_RENT_EXEMPT_LAMPORTS)),
  ]);

  const sourceBal = BigInt(sourceBalNum);
  const destBal = BigInt(destBalNum);
  const feePayerBal = sameFeePayer ? sourceBal : BigInt(feePayerBalNum);
  const rentMin = BigInt(rentMinNum || DEFAULT_SOLANA_RENT_EXEMPT_LAMPORTS);

  let effectiveAmount = amountLamports;

  if (sameFeePayer) {
    if (allowSweepToZero && sourceBal > feeLamports && sourceBal - effectiveAmount <= feeLamports + 25_000n) {
      effectiveAmount = sourceBal - feeLamports;
    }
    if (sourceBal < effectiveAmount + feeLamports) {
      return { error: 'Not enough SOL balance.', rentMin };
    }
    const remaining = sourceBal - effectiveAmount - feeLamports;
    if (remaining > 0n && remaining < rentMin) {
      if (allowSweepToZero) {
        effectiveAmount = sourceBal - feeLamports;
      } else {
        return { error: 'Leave 0.0004 SOL rent or tap Max.', rentMin };
      }
    }
  } else {
    if (allowSweepToZero && sourceBal > 0n && sourceBal - effectiveAmount <= 25_000n) {
      effectiveAmount = sourceBal;
    }
    if (sourceBal < effectiveAmount) {
      return { error: 'Not enough SOL in Offline Vault.', rentMin };
    }
    if (feePayerBal < feeLamports) {
      return { error: 'Main Wallet needs SOL for fee.', rentMin };
    }
    const remainingSource = sourceBal - effectiveAmount;
    if (remainingSource > 0n && remainingSource < rentMin) {
      return { error: 'Leave 0.0004 SOL rent or tap Max.', rentMin };
    }
  }

  if (destBal + effectiveAmount < rentMin) {
    return { error: 'Min 0.0004 SOL needed for Solana rent.', rentMin };
  }

  return {
    error: null,
    adjustedAmount: effectiveAmount !== amountLamports ? effectiveAmount : undefined,
    rentMin,
  };
}

export function MobileWalletExperience() {
  const [mounted, setMounted] = useState(false);
  const [isMobileView, setIsMobileView] = useState(false);
  const [unlocked, setUnlocked] = useState(false);
  const [biometricReady, setBiometricReady] = useState(false);
  const [bioSetupBusy, setBioSetupBusy] = useState(false);
  const [wallet, setWallet] = useState<WalletRecord | null>(null);
  const [username, setUsername] = useState<string | null>(null);
  const [promptUsername, setPromptUsername] = useState('');
  const [usernameBusy, setUsernameBusy] = useState(false);

  const [isOnline, setIsOnline] = useState(true);
  const [screen, setScreen] = useState<WalletScreen>('home');

  // Top Pop-up Error Toast
  const [topError, setTopError] = useState<string | null>(null);
  const errorTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showError = useCallback((err: unknown) => {
    const concise = formatShortError(err);
    setTopError(concise);
    if (errorTimerRef.current) clearTimeout(errorTimerRef.current);
    errorTimerRef.current = setTimeout(() => {
      setTopError(null);
    }, 4200);
  }, []);

  // Center Rabby-Style Transaction Confirmation & Signing Modals
  const [txModal, setTxModal] = useState<CenterModalState | null>(null);
  const [pendingSignature, setPendingSignature] = useState<{
    preview: TxSignPreview;
    onCancelReset?: () => void;
    execute: () => Promise<void>;
  } | null>(null);
  const [signConfirmBusy, setSignConfirmBusy] = useState(false);

  // Sheets
  const [showNotificationsSheet, setShowNotificationsSheet] = useState(false);
  const [showSettingsSheet, setShowSettingsSheet] = useState(false);
  const [copiedAddr, setCopiedAddr] = useState(false);
  const [mobileUrl, setMobileUrl] = useState('');
  const [copiedUrl, setCopiedUrl] = useState(false);

  // Settings Modal Sub-views
  const [settingsTab, setSettingsTab] = useState<
    'menu' | 'phrase' | 'privateKey' | 'reset'
  >('menu');
  const [settingsBioBusy, setSettingsBioBusy] = useState(false);
  const [settingsSecretUnlocked, setSettingsSecretUnlocked] = useState(false);
  const [copiedSecret, setCopiedSecret] = useState(false);

  // Lock / Vault Flows
  const [lockTab, setLockTab] = useState<'lock' | 'unlock'>('lock');
  const [lockAmt, setLockAmt] = useState('0.05');
  const [unlockAmt, setUnlockAmt] = useState('0.05');
  const [lockBusy, setLockBusy] = useState(false);

  // Notifications
  const [notifications, setNotifications] = useState<WalletNotification[]>([]);

  // Send Screen
  const [amountInput, setAmountInput] = useState('0.000');
  const [amountPristine, setAmountPristine] = useState(true);
  const usedMaxSendRef = useRef(false);
  const usedMaxLockRef = useRef(false);
  const [recipientInput, setRecipientInput] = useState('');
  const [resolvedRecipient, setResolvedRecipient] = useState<{
    username?: string;
    address?: string;
    verified: boolean;
  }>({ verified: false });
  const [recentRecipients, setRecentRecipients] = useState<RecentRecipientEntry[]>([]);
  const [showRecipientDropdown, setShowRecipientDropdown] = useState(false);
  const recipientCapsuleRef = useRef<HTMLDivElement | null>(null);
  const [sendBusy, setSendBusy] = useState(false);
  const [swipeProgress, setSwipeProgress] = useState(0);
  const swipeStartX = useRef<number | null>(null);

  // Relics Interactive Claim Screen
  const [activeRelicIndex, setActiveRelicIndex] = useState<number | null>(null);
  const [crackStage, setCrackStage] = useState<0 | 1 | 2 | 3>(0);
  const [shakingRelic, setShakingRelic] = useState(false);
  const [revealedAmountText, setRevealedAmountText] = useState<string | null>(null);
  const [claimingRelic, setClaimingRelic] = useState(false);

  // Data & Balances
  const [sentList, setSentList] = useState<SentEntry[]>([]);
  const [inbox, setInbox] = useState<InboxEntry[]>([]);
  const [txHistory, setTxHistory] = useState<WalletTxHistoryEntry[]>([]);
  const [balanceHistory, setBalanceHistory] = useState<BalanceHistoryPoint[]>([]);
  const [hoveredGraph, setHoveredGraph] = useState<{
    line: 'total' | 'vault';
    idx: number;
  } | null>(null);

  const [mainSolLamports, setMainSolLamports] = useState<bigint>(0n);
  const [vaultSolLamports, setVaultSolLamports] = useState<bigint>(0n);
  const [hasLoadedBalances, setHasLoadedBalances] = useState(false);
  const [hasDurableNonce, setHasDurableNonce] = useState(false);
  const [noncePoolStats, setNoncePoolStats] = useState<{ ready: number; total: number }>({
    ready: 0,
    total: 0,
  });
  const [slotBatchBusy, setSlotBatchBusy] = useState(false);
  const [solUsdPrice, setSolUsdPrice] = useState<number | null>(null);

  const syncNoncePoolUIState = useCallback(() => {
    const pool = getVaultNoncePool();
    const ready = getAvailableNonceSlots(pool).length;
    setNoncePoolStats({ ready, total: pool.length });
    setHasDurableNonce(ready > 0);
  }, []);

  const refreshSolPrice = useCallback(async () => {
    const snap = await fetchLiveSolPrice();
    if (snap?.usd) {
      setSolUsdPrice(snap.usd);
    }
  }, []);

  useEffect(() => {
    setMounted(true);
    const checkViewport = () => {
      const standalone = window.matchMedia('(display-mode: standalone)').matches;
      setIsMobileView(window.innerWidth < 768 || standalone);
    };
    checkViewport();
    window.addEventListener('resize', checkViewport);

    setIsOnline(navigator.onLine);
    const currentUrl = new URL(window.location.href);
    const isLocalHost =
      currentUrl.hostname === 'localhost' ||
      currentUrl.hostname === '127.0.0.1' ||
      currentUrl.hostname.startsWith('192.168.') ||
      currentUrl.hostname.startsWith('10.');
    if (isLocalHost) {
      setMobileUrl(currentUrl.toString());
      if (currentUrl.hostname === 'localhost' || currentUrl.hostname === '127.0.0.1') {
        fetch('/api/lan')
          .then((r) => (r.ok ? r.json() : null))
          .then((data: { ip?: string } | null) => {
            if (data?.ip) {
              currentUrl.hostname = data.ip;
              setMobileUrl(currentUrl.toString());
            }
          })
          .catch(() => {});
      }
    } else {
      setMobileUrl(`${APP_ORIGIN}/wallet`);
    }

    const loadCachedState = () => {
      if (hasWalletSetup()) {
        const saved = getSavedWallet();
        if (saved) {
          setWallet(saved);
          setUnlocked(true);
          setBiometricReady(hasBiometricSet());
          setUsername(getSavedUsername());
          setSentList(getSentRelics());
          setTxHistory(getTxHistory());
          setRecentRecipients(getRecentRecipients());
          setInbox(getInbox());
          setNotifications(getNotifications());
          setBalanceHistory(getBalanceHistory());
          syncNoncePoolUIState();
          const cachedBal = getCachedBalances();
          if (cachedBal) {
            setMainSolLamports(cachedBal.mainSolLamports);
            setVaultSolLamports(cachedBal.vaultSolLamports);
            setHasLoadedBalances(true);
          }
        }
      }
    };

    loadCachedState();
    const cachedSpot = getCachedSolPrice();
    if (cachedSpot?.usd) {
      setSolUsdPrice(cachedSpot.usd);
    }
    void refreshSolPrice();
    hydrateLocalDatabase().then(() => {
      loadCachedState();
    });

    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);

    return () => {
      window.removeEventListener('resize', checkViewport);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  useEffect(() => {
    if (!isMobileView) return;
    const prevHtmlOverflow = document.documentElement.style.overflow;
    const prevHtmlOverscroll = document.documentElement.style.overscrollBehavior;
    const prevBodyOverflow = document.body.style.overflow;
    const prevBodyOverscroll = document.body.style.overscrollBehavior;

    document.documentElement.style.overflow = 'hidden';
    document.documentElement.style.overscrollBehavior = 'none';
    document.body.style.overflow = 'hidden';
    document.body.style.overscrollBehavior = 'none';

    return () => {
      document.documentElement.style.overflow = prevHtmlOverflow;
      document.documentElement.style.overscrollBehavior = prevHtmlOverscroll;
      document.body.style.overflow = prevBodyOverflow;
      document.body.style.overscrollBehavior = prevBodyOverscroll;
    };
  }, [isMobileView]);

  const refreshLiveState = useCallback(async () => {
    if (!wallet) return;

    if (!isOnline) {
      setSentList(getSentRelics());
      setInbox(getInbox());
      return;
    }

    const activeUsername = getSavedUsername();
    if (activeUsername) {
      void saveAndRegisterUsername(activeUsername, wallet.address);
    }

    void flushRelicOutbox();
    void flushActivityQueue();
    void refreshSolPrice();
    syncIncomingRelicsFromServer(wallet.address, wallet.vaultAddress).then(
      ({ inbox: updatedInbox, sent: updatedSent, newlyArrived }) => {
        setInbox(updatedInbox);
        setSentList(updatedSent);
        setRecentRecipients(getRecentRecipients());
        for (const item of newlyArrived) {
          const amtText = formatAssetDisplay(BigInt(item.payload.relic.amount), 'SOL');
          setNotifications(
            addNotification({
              kind: 'received',
              title: 'New Relic waiting',
              detail: `${amtText} SOL ready to open.`,
            })
          );
        }
      }
    );

    try {
      const conn = getSolanaConnection(getClientSolanaRpcUrl());
      const [mainBal, vaultBal] = await Promise.all([
        fetchSolanaWalletBalances(conn, wallet.address),
        fetchSolanaWalletBalances(conn, wallet.vaultAddress),
      ]);

      const pool = getVaultNoncePool();
      if (pool.length > 0) {
        const chainStates = await fetchVaultNoncePoolStates(
          conn,
          pool.map((s) => s.nonceAccountAddress)
        );
        reconcileVaultNoncePoolWithChain(chainStates, wallet.vaultAddress);
        syncNoncePoolUIState();

        // Auto-attach durable nonce transactions to any overflow Relics queued offline without a free slot
        const unhydrated = getSentRelics().filter(
          (s) => s.status !== 'claimed' && !s.payload?.durableTxBase64
        );
        if (unhydrated.length > 0) {
          let hydratedAny = false;
          for (const queued of unhydrated) {
            const freeSlot = claimAvailableNonceSlot();
            if (!freeSlot) break;
            try {
              const updatedPayload = (await signRelicOffline({
                mainAddress: wallet.address,
                vaultSecretKeyBase58: wallet.vaultSecretKeyBase58,
                receiver: queued.payload.relic.receiver,
                feePayerAddress: queued.payload.relic.receiver,
                asset: 'SOL',
                amountBaseUnits: queued.payload.relic.amount,
                nonce: queued.payload.relic.nonce,
                expiry: queued.payload.relic.expiry,
                durableNonceAccount: freeSlot.nonceAccountAddress,
                durableNonceValue: freeSlot.durableNonceValue,
              })) as SolanaRelicPayload;
              markNonceSlotReserved(
                freeSlot.nonceAccountAddress,
                queued.id,
                freeSlot.durableNonceValue
              );
              await attachDurableTxToSentRelic(queued.id, updatedPayload, wallet.mainKeypair);
              hydratedAny = true;
            } catch {
              // Skip this queued Relic until next sync
            }
          }
          if (hydratedAny) {
            setSentList(getSentRelics());
            syncNoncePoolUIState();
          }
        }
      }

      const prevCached = getCachedBalances();
      if (prevCached) {
        const incSol =
          mainBal.solLamports +
          vaultBal.solLamports -
          (prevCached.mainSolLamports + prevCached.vaultSolLamports);

        if (incSol > 10_000n) {
          setNotifications(
            addNotification({
              kind: 'received',
              title: `Received +${formatAssetDisplay(incSol, 'SOL')} SOL`,
              detail: `Funds arrived on ${NETWORK_LABEL}.`,
            })
          );
        }
      }

      setMainSolLamports(mainBal.solLamports);
      setVaultSolLamports(vaultBal.solLamports);
      setHasLoadedBalances(true);

      saveCachedBalances({
        mainSolLamports: mainBal.solLamports,
        vaultSolLamports: vaultBal.solLamports,
      });
      setBalanceHistory(getBalanceHistory());
    } catch {
      // Offline resilient: keep cached balances
    }
  }, [isOnline, wallet]);

  useEffect(() => {
    if (!unlocked) return;
    refreshLiveState();
    const timer = setInterval(() => {
      refreshLiveState();
    }, 2500);
    const onFocusOrVisible = () => {
      if (document.visibilityState === 'visible') {
        refreshLiveState();
      }
    };
    window.addEventListener('focus', onFocusOrVisible);
    document.addEventListener('visibilitychange', onFocusOrVisible);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', onFocusOrVisible);
      document.removeEventListener('visibilitychange', onFocusOrVisible);
    };
  }, [unlocked, screen, isOnline, refreshLiveState]);

  useEffect(() => {
    if (!unlocked || !isOnline) return;
    if (screen === 'send' || screen === 'receive' || screen === 'balance' || screen === 'lock') {
      void refreshSolPrice();
    }
  }, [unlocked, isOnline, screen, refreshSolPrice]);

  useEffect(() => {
    if ((pendingSignature || txModal) && isOnline) {
      void refreshSolPrice();
    }
  }, [pendingSignature, txModal, isOnline, refreshSolPrice]);

  useEffect(() => {
    if (!showRecipientDropdown) return;
    const handlePointerDown = (e: MouseEvent | TouchEvent) => {
      if (
        recipientCapsuleRef.current &&
        !recipientCapsuleRef.current.contains(e.target as Node)
      ) {
        setShowRecipientDropdown(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
    };
  }, [showRecipientDropdown]);

  useEffect(() => {
    const raw = recipientInput.trim();
    if (!raw || isValidSolanaAddress(raw)) {
      setResolvedRecipient({ verified: false });
      return;
    }
    const clean = normalizeUsername(raw);
    if (clean.length < 3) {
      setResolvedRecipient({ verified: false });
      return;
    }
    let cancelled = false;
    const t = setTimeout(async () => {
      const hit = await lookupRecipientUsername(clean);
      if (cancelled) return;
      if (hit.found && hit.address && hit.username) {
        setResolvedRecipient({ username: hit.username, address: hit.address, verified: true });
      } else {
        setResolvedRecipient({ verified: false });
      }
    }, 220);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [recipientInput]);

  const handleWalletReady = (readyWallet: WalletRecord, mode: 'created' | 'imported' | 'unlocked') => {
    setWallet(readyWallet);
    setUnlocked(true);
    setBiometricReady(hasBiometricSet());
    setUsername(getSavedUsername());
    setSentList(getSentRelics());
    setTxHistory(getTxHistory());
    setRecentRecipients(getRecentRecipients());
    setInbox(getInbox());
    setBalanceHistory(getBalanceHistory());
    syncNoncePoolUIState();

    trackActivity({
      eventType: `wallet_${mode}`,
      category: 'onboarding',
      actorAddress: readyWallet.address,
      actorUsername: getSavedUsername() || undefined,
      status: 'success',
    });

    if (mode === 'created') {
      setNotifications(
        addNotification({
          kind: 'system',
          title: 'Solana wallet ready',
          detail: 'Main wallet and Offline Vault are set up.',
        })
      );
    } else if (mode === 'imported') {
      setNotifications(
        addNotification({
          kind: 'system',
          title: 'Wallet imported',
          detail: 'Recovered Solana wallet on this device.',
        })
      );
    } else {
      setNotifications(getNotifications());
    }
  };

  const handleSaveMissingUsername = async () => {
    if (!wallet || usernameBusy) return;
    setUsernameBusy(true);
    try {
      const res = await saveAndRegisterUsername(promptUsername, wallet.address);
      if (!res.ok) {
        showError(res.error || 'Choose another username.');
        return;
      }
      setUsername(res.username);
    } finally {
      setUsernameBusy(false);
    }
  };

  const handleEnrollExistingBiometric = async () => {
    if (!wallet || bioSetupBusy) return;
    setBioSetupBusy(true);
    try {
      await enrollWalletBiometric(username ? `@${username}` : 'Relic Wallet', wallet.address);
      setBiometricReady(true);
      trackActivity({
        eventType: 'biometric_enrolled',
        category: 'security',
        actorAddress: wallet.address,
        actorUsername: username || undefined,
        status: 'success',
      });
    } catch (err) {
      showError(err);
    } finally {
      setBioSetupBusy(false);
    }
  };

  const resetSettingsModalState = () => {
    setSettingsTab('menu');
    setSettingsBioBusy(false);
    setSettingsSecretUnlocked(false);
    setCopiedSecret(false);
  };

  const openSettingsSheet = () => {
    resetSettingsModalState();
    setShowSettingsSheet(true);
  };

  const openNotificationsSheet = () => {
    setShowNotificationsSheet(true);
    setNotifications(markAllNotificationsRead());
  };

  const handleLockWallet = () => {
    lockWalletSession();
    setUnlocked(false);
    setShowNotificationsSheet(false);
    setShowSettingsSheet(false);
    resetSettingsModalState();
  };

  const handleResetWalletConfirm = () => {
    resetAllWalletData();
    setWallet(null);
    setUsername(null);
    setSentList([]);
    setTxHistory([]);
    setInbox([]);
    setNotifications([]);
    setUnlocked(false);
    setShowSettingsSheet(false);
    resetSettingsModalState();
  };

  const handleKeypadPress = (key: string) => {
    usedMaxSendRef.current = false;
    if (amountPristine) {
      setAmountPristine(false);
      if (key === 'back') {
        setAmountInput('0');
        return;
      }
      if (key === '.') {
        setAmountInput('0.');
        return;
      }
      setAmountInput(key);
      return;
    }
    if (key === 'back') {
      setAmountInput((prev) => (prev.length <= 1 ? '0' : prev.slice(0, -1)));
      return;
    }
    if (key === '.') {
      setAmountInput((prev) => (prev.includes('.') ? prev : `${prev}.`));
      return;
    }
    setAmountInput((prev) => {
      if (prev === '0') return key;
      if (prev.length >= 10) return prev;
      return `${prev}${key}`;
    });
  };

  const handleMaxPress = () => {
    setAmountPristine(false);
    // Offline Relics use receiver as feePayer so Vault sends 100% with 0 fee deduction
    const feeReserve = !isOnline
      ? 0n
      : getDeterministicTxFeeLamports(RELIC_COMPUTE_UNIT_LIMIT);
    const srcUnits = !isOnline ? availableOfflineVaultLamports : mainSolLamports;
    if (srcUnits > feeReserve) {
      usedMaxSendRef.current = true;
      setAmountInput(formatAssetAmount(srcUnits - feeReserve, 'SOL'));
    } else {
      usedMaxSendRef.current = false;
      setAmountInput('0.000');
    }
  };

  const handleSendSubmit = async () => {
    if (!wallet || sendBusy) return;

    const rawDest = recipientInput.trim();
    if (looksLikeInvalidSolanaAddress(rawDest)) {
      showError('Invalid Solana wallet address.');
      return;
    }

    let targetAddr: string | null = null;
    let targetLabel = '';

    if (isValidSolanaAddress(rawDest)) {
      targetAddr = normalizeSolanaAddress(rawDest);
      targetLabel = shortAddr(targetAddr);
    } else if (resolvedRecipient.verified && resolvedRecipient.address) {
      targetAddr = resolvedRecipient.address;
      targetLabel = `@${resolvedRecipient.username}`;
    } else {
      const quickLookup = await lookupRecipientUsername(rawDest);
      if (quickLookup.found && quickLookup.address) {
        targetAddr = quickLookup.address;
        targetLabel = `@${quickLookup.username}`;
      }
    }

    if (!targetAddr) {
      showError('Enter a valid username or Solana address.');
      return;
    }

    let parsedUnits = 0n;
    try {
      parsedUnits = parseAssetAmount(amountInput || '0', 'SOL');
    } catch (err) {
      showError(err);
      return;
    }
    if (parsedUnits <= 0n) {
      showError('Enter an amount greater than zero.');
      return;
    }

    const numAmount = Number(formatAssetAmount(parsedUnits, 'SOL'));
    const autoOfflineRelic = !isOnline;

    if (autoOfflineRelic) {
      if (parsedUnits > availableOfflineVaultLamports) {
        showError('Not enough SOL in Offline Vault.');
        return;
      }
      const vaultRemainder = availableOfflineVaultLamports - parsedUnits;
      if (vaultRemainder > 0n && vaultRemainder < DEFAULT_SOLANA_RENT_EXEMPT_LAMPORTS) {
        showError('Leave 0.0004 SOL rent or tap Max.');
        return;
      }

      const nonceBig = BigInt(Date.now());
      const expiry = BigInt(Math.floor(Date.now() / 1000) + 86400);
      const nonceSlot = claimAvailableNonceSlot();

      const previewBody = {
        asset: 'SOL' as const,
        mint: null,
        decimals: 9,
        sender: wallet.address,
        vault: wallet.vaultAddress,
        receiver: targetAddr,
        amount: parsedUnits.toString(),
        nonce: nonceBig.toString(),
        expiry: expiry.toString(),
      };
      const digestHash = computeRelicDigestHex(previewBody);

      setPendingSignature({
        preview: {
          kind: 'relic',
          networkLabel: NETWORK_LABEL,
          actionTitle: 'Sign Offline Relic',
          amountText: amountInput,
          directionSign: '-',
          fromLabel: 'Offline Vault',
          fromAddress: wallet.vaultAddress,
          toLabel: resolvedRecipient.username ? `@${resolvedRecipient.username}` : 'Recipient',
          toAddress: targetAddr,
          digestHash,
          nonceLabel: nonceSlot?.durableNonceValue ? 'Durable Slot' : 'Relic Nonce',
          nonceValue: nonceSlot?.durableNonceValue || nonceBig.toString(),
          feeText: '0 SOL',
          simulationStatus: nonceSlot ? 'Ed25519 Offline Seal' : 'Ed25519 Offline Queue',
          expiryText: '24 hours',
          confirmLabel: 'Sign Relic',
        },
        execute: async () => {
          const payload = (await signRelicOffline({
            mainAddress: wallet.address,
            vaultSecretKeyBase58: wallet.vaultSecretKeyBase58,
            receiver: targetAddr!,
            feePayerAddress: targetAddr!,
            asset: 'SOL',
            amountBaseUnits: parsedUnits,
            nonce: nonceBig,
            expiry,
            durableNonceAccount: nonceSlot?.nonceAccountAddress || null,
            durableNonceValue: nonceSlot?.durableNonceValue || null,
          })) as SolanaRelicPayload;

          const saved = saveSentRelic(payload, {
            receiverUsername: resolvedRecipient.username,
          });
          if (nonceSlot) {
            markNonceSlotReserved(
              nonceSlot.nonceAccountAddress,
              saved.id,
              nonceSlot.durableNonceValue
            );
            syncNoncePoolUIState();
          }
          setSentList(getSentRelics());
          setRecentRecipients(recordRecentRecipient(targetAddr!, resolvedRecipient.username));
          setShowRecipientDropdown(false);
          void syncRelicSendAndOutbox(saved);

          const curTotSol = Number(mainSolLamports + vaultSolLamports) / 1e9;
          const curValSol = Number(vaultSolLamports) / 1e9;
          setBalanceHistory(
            recordBalancePoint(
              Math.max(0, curTotSol - numAmount),
              Math.max(0, curValSol - numAmount)
            )
          );

          setNotifications(
            addNotification({
              kind: 'sent',
              title: `${saved.relicName} sent`,
              detail: `${amountInput} SOL sent to ${targetLabel}.`,
            })
          );

          setTxModal({
            status: 'success',
            kind: 'relic',
            title: 'Sent',
            asset: 'SOL',
            relicName: saved.relicName,
            amountText: amountInput,
            amountNum: numAmount,
            recipientLabel: targetLabel,
          });
          trackActivity({
            eventType: 'relic_sent_offline',
            category: 'relic',
            actorAddress: wallet.address,
            actorUsername: username || undefined,
            counterpartyAddress: targetAddr!,
            amountBaseUnits: parsedUnits.toString(),
            relicId: saved.id,
            status: 'success',
            isOnline: false,
            metadata: { relicName: saved.relicName },
          });
        },
      });
      return;
    }

    setSendBusy(true);
    try {
      const conn = getSolanaConnection(getClientSolanaRpcUrl());
      const destPub = new PublicKey(targetAddr);
      const priorityMicro = await estimatePriorityMicroLamports(conn, [
        wallet.address,
        targetAddr,
      ]);
      const tx = new Transaction().add(
        ...buildPriorityFeeInstructions({
          units: RELIC_COMPUTE_UNIT_LIMIT,
          microLamports: priorityMicro,
        }),
        SystemProgram.transfer({
          fromPubkey: wallet.mainKeypair.publicKey,
          toPubkey: destPub,
          lamports: Number(parsedUnits),
        })
      );

      const latest = await conn.getLatestBlockhash('confirmed');
      tx.recentBlockhash = latest.blockhash;
      tx.feePayer = wallet.mainKeypair.publicKey;

      let feeLamports = 5000n;
      try {
        const feeRes = await conn.getFeeForMessage(tx.compileMessage(), 'confirmed');
        if (typeof feeRes?.value === 'number' && feeRes.value > 0) {
          feeLamports = BigInt(feeRes.value);
        }
      } catch {
        // Fallback to standard 5000 lamports base fee
      }

      const preflight = await validateSolanaTransferPreflight({
        conn,
        sourcePubkey: wallet.mainKeypair.publicKey,
        destPubkey: destPub,
        feePayerPubkey: wallet.mainKeypair.publicKey,
        amountLamports: parsedUnits,
        feeLamports,
        allowSweepToZero: usedMaxSendRef.current,
      });
      if (preflight.error) {
        showError(preflight.error);
        return;
      }

      let finalSendUnits = parsedUnits;
      let finalAmountDisplay = amountInput;
      let activeTx = tx;
      if (preflight.adjustedAmount && preflight.adjustedAmount > 0n) {
        finalSendUnits = preflight.adjustedAmount;
        finalAmountDisplay = formatAssetAmount(finalSendUnits, 'SOL');
        activeTx = new Transaction().add(
          ...buildPriorityFeeInstructions({
            units: RELIC_COMPUTE_UNIT_LIMIT,
            microLamports: priorityMicro,
          }),
          SystemProgram.transfer({
            fromPubkey: wallet.mainKeypair.publicKey,
            toPubkey: destPub,
            lamports: Number(finalSendUnits),
          })
        );
        activeTx.recentBlockhash = latest.blockhash;
        activeTx.feePayer = wallet.mainKeypair.publicKey;
      }

      const digestHash = computeTransactionDigestHex(activeTx);

      setPendingSignature({
        preview: {
          kind: 'send',
          networkLabel: NETWORK_LABEL,
          actionTitle: 'Sign Transaction',
          amountText: finalAmountDisplay,
          directionSign: '-',
          fromLabel: 'Main Wallet',
          fromAddress: wallet.address,
          toLabel: resolvedRecipient.username ? `@${resolvedRecipient.username}` : 'Recipient',
          toAddress: targetAddr,
          digestHash,
          nonceLabel: 'Blockhash',
          nonceValue: latest.blockhash,
          feeText: `${formatAssetAmount(feeLamports, 'SOL')} SOL`,
          simulationStatus: 'Simulation passed',
          confirmLabel: 'Sign & Confirm',
        },
        execute: async () => {
          setTxModal({
            status: 'pending',
            kind: 'send',
            title: 'Sending SOL',
            asset: 'SOL',
            amountText: finalAmountDisplay,
            recipientLabel: targetLabel,
            subtitle: `Confirming on ${NETWORK_LABEL}...`,
          });
          try {
            activeTx.sign(wallet.mainKeypair);
            const rawTx = activeTx.serialize();
            const sig = await conn.sendRawTransaction(rawTx, {
              skipPreflight: false,
              preflightCommitment: 'confirmed',
              maxRetries: 5,
            });
            const conf = await confirmTransactionHttp(conn, sig, {
              lastValidBlockHeight: latest.lastValidBlockHeight,
              rawTransaction: rawTx,
            });

            usedMaxSendRef.current = false;
            setRecentRecipients(recordRecentRecipient(targetAddr!, resolvedRecipient.username));
            setShowRecipientDropdown(false);
            setTxHistory(
              recordTxHistoryEntry({
                kind: 'send',
                title: 'Sent SOL',
                subtitle: `To ${targetLabel}`,
                amount: formatAssetDisplay(finalSendUnits, 'SOL'),
                txSignature: sig,
              })
            );
            setNotifications(
              addNotification({
                kind: 'sent',
                title: `Sent ${finalAmountDisplay} SOL`,
                detail: `To ${targetLabel}`,
              })
            );
            setTxModal({
              status: 'success',
              kind: 'send',
              title: 'SOL Sent',
              asset: 'SOL',
              amountText: finalAmountDisplay,
              recipientLabel: targetLabel,
              txSignature: sig,
              confirmedSlot: conf.slot,
              statusText: 'Confirmed',
              subtitle: `Transaction done on ${NETWORK_LABEL}.`,
            });
            trackActivity({
              eventType: 'sol_sent',
              category: 'transfer',
              actorAddress: wallet.address,
              actorUsername: username || undefined,
              counterpartyAddress: targetAddr!,
              amountBaseUnits: finalSendUnits.toString(),
              txSignature: sig,
              status: 'success',
              isOnline: true,
              metadata: { slot: conf.slot },
            });
            refreshLiveState();
          } catch (err) {
            setTxModal(null);
            throw err;
          }
        },
      });
    } catch (err) {
      showError(err);
    } finally {
      setSendBusy(false);
    }
  };

  const handleLockOrUnlockSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!wallet || lockBusy) return;

    const rawAmt = lockTab === 'lock' ? lockAmt : unlockAmt;
    let parsedUnits = 0n;
    try {
      parsedUnits = parseAssetAmount(rawAmt || '0', 'SOL');
    } catch (err) {
      showError(err);
      return;
    }
    if (parsedUnits <= 0n) {
      showError('Enter an amount greater than zero.');
      return;
    }

    const fromKeypair = lockTab === 'lock' ? wallet.mainKeypair : wallet.vaultKeypair;
    const toPubkey =
      lockTab === 'lock' ? wallet.vaultKeypair.publicKey : wallet.mainKeypair.publicKey;

    setLockBusy(true);
    try {
      const conn = getSolanaConnection(getClientSolanaRpcUrl());
      const priorityMicro = await estimatePriorityMicroLamports(conn, [
        fromKeypair.publicKey.toBase58(),
        toPubkey.toBase58(),
      ]);
      const tx = new Transaction().add(
        ...buildPriorityFeeInstructions({
          units: RELIC_COMPUTE_UNIT_LIMIT,
          microLamports: priorityMicro,
        }),
        SystemProgram.transfer({
          fromPubkey: fromKeypair.publicKey,
          toPubkey,
          lamports: Number(parsedUnits),
        })
      );

      const latest = await conn.getLatestBlockhash('confirmed');
      tx.recentBlockhash = latest.blockhash;
      tx.feePayer = wallet.mainKeypair.publicKey;

      let feeLamports = 5000n;
      try {
        const feeRes = await conn.getFeeForMessage(tx.compileMessage(), 'confirmed');
        if (typeof feeRes?.value === 'number' && feeRes.value > 0) {
          feeLamports = BigInt(feeRes.value);
        }
      } catch {
        // Fallback base fee
      }

      const preflight = await validateSolanaTransferPreflight({
        conn,
        sourcePubkey: fromKeypair.publicKey,
        destPubkey: toPubkey,
        feePayerPubkey: wallet.mainKeypair.publicKey,
        amountLamports: parsedUnits,
        feeLamports,
        allowSweepToZero: usedMaxLockRef.current && (lockTab === 'unlock' || hasDurableNonce),
      });
      if (preflight.error) {
        showError(preflight.error);
        return;
      }

      let finalLockUnits = parsedUnits;
      let finalLockDisplay = rawAmt;
      let activeLockTx = tx;
      if (preflight.adjustedAmount && preflight.adjustedAmount > 0n) {
        finalLockUnits = preflight.adjustedAmount;
        finalLockDisplay = formatAssetAmount(finalLockUnits, 'SOL');
        activeLockTx = new Transaction().add(
          ...buildPriorityFeeInstructions({
            units: RELIC_COMPUTE_UNIT_LIMIT,
            microLamports: priorityMicro,
          }),
          SystemProgram.transfer({
            fromPubkey: fromKeypair.publicKey,
            toPubkey,
            lamports: Number(finalLockUnits),
          })
        );
        activeLockTx.recentBlockhash = latest.blockhash;
        activeLockTx.feePayer = wallet.mainKeypair.publicKey;
      }

      const digestHash = computeTransactionDigestHex(activeLockTx);

      setPendingSignature({
        preview: {
          kind: lockTab,
          networkLabel: NETWORK_LABEL,
          actionTitle: lockTab === 'lock' ? 'Lock Balance' : 'Move to Main',
          amountText: finalLockDisplay,
          directionSign: lockTab === 'lock' ? '-' : '+',
          fromLabel: lockTab === 'lock' ? 'Main Wallet' : 'Offline Vault',
          fromAddress: fromKeypair.publicKey.toBase58(),
          toLabel: lockTab === 'lock' ? 'Offline Vault' : 'Main Wallet',
          toAddress: toPubkey.toBase58(),
          digestHash,
          nonceLabel: 'Blockhash',
          nonceValue: latest.blockhash,
          feeText: `${formatAssetAmount(feeLamports, 'SOL')} SOL`,
          simulationStatus: 'Simulation passed',
          confirmLabel: 'Sign & Confirm',
        },
        execute: async () => {
          setTxModal({
            status: 'pending',
            kind: lockTab,
            title: lockTab === 'lock' ? 'Locking in Offline Vault' : 'Moving to Main Wallet',
            asset: 'SOL',
            amountText: finalLockDisplay,
            subtitle: `Confirming on ${NETWORK_LABEL}...`,
          });

          try {
            const signers =
              fromKeypair.publicKey.toBase58() === wallet.mainKeypair.publicKey.toBase58()
                ? [wallet.mainKeypair]
                : [wallet.mainKeypair, wallet.vaultKeypair];
            activeLockTx.sign(...signers);
            const rawTx = activeLockTx.serialize();
            const sig = await conn.sendRawTransaction(rawTx, {
              skipPreflight: false,
              preflightCommitment: 'confirmed',
              maxRetries: 5,
            });
            const conf = await confirmTransactionHttp(conn, sig, {
              lastValidBlockHeight: latest.lastValidBlockHeight,
              rawTransaction: rawTx,
            });

            if (lockTab === 'lock' && getVaultNoncePool().length === 0) {
              try {
                const nonceCreated = await createVaultDurableNonceAccount({
                  connection: conn,
                  payerKeypair: wallet.mainKeypair,
                  vaultKeypair: wallet.vaultKeypair,
                });
                saveVaultNonceCache({
                  nonceAccountAddress: nonceCreated.nonceAccountAddress,
                  durableNonceValue: nonceCreated.durableNonceValue,
                  updatedAt: Date.now(),
                });
                syncNoncePoolUIState();
              } catch {
                // Non-fatal: vault balance locked even if rent reserve skipped
              }
            }

            usedMaxLockRef.current = false;
            setTxHistory(
              recordTxHistoryEntry({
                kind: lockTab,
                title: lockTab === 'lock' ? 'Locked SOL' : 'Moved to Main',
                subtitle: lockTab === 'lock' ? 'Offline Vault' : 'Main Wallet',
                amount: formatAssetDisplay(finalLockUnits, 'SOL'),
                txSignature: sig,
              })
            );

            setNotifications(
              addNotification({
                kind: 'vault',
                title:
                  lockTab === 'lock'
                    ? `Locked ${finalLockDisplay} SOL`
                    : `Unlocked ${finalLockDisplay} SOL`,
                detail:
                  lockTab === 'lock'
                    ? 'Moved into your Solana Offline Vault.'
                    : 'Returned to your Main Wallet.',
              })
            );

            setTxModal({
              status: 'success',
              kind: lockTab,
              title: lockTab === 'lock' ? 'Balance Locked' : 'Moved to Main Wallet',
              asset: 'SOL',
              amountText: finalLockDisplay,
              txSignature: sig,
              confirmedSlot: conf.slot,
              statusText: 'Confirmed',
              subtitle:
                lockTab === 'lock'
                  ? 'Transaction done. Ready to send Relics offline.'
                  : 'Transaction done. Available in your Main Wallet.',
            });
            trackActivity({
              eventType: lockTab === 'lock' ? 'vault_locked' : 'vault_unlocked',
              category: 'vault',
              actorAddress: wallet.address,
              actorUsername: username || undefined,
              counterpartyAddress: toPubkey.toBase58(),
              amountBaseUnits: finalLockUnits.toString(),
              txSignature: sig,
              status: 'success',
              metadata: { slot: conf.slot },
            });
            refreshLiveState();
          } catch (err) {
            setTxModal(null);
            throw err;
          }
        },
      });
    } catch (err) {
      showError(err);
    } finally {
      setLockBusy(false);
    }
  };

  const handleCreateNonceSlots = async (count: number) => {
    if (!wallet || slotBatchBusy || !isOnline) return;
    setSlotBatchBusy(true);
    try {
      const conn = getSolanaConnection(getClientSolanaRpcUrl());
      const [mainBalNum, slotRentNum, latest] = await Promise.all([
        conn.getBalance(wallet.mainKeypair.publicKey, 'confirmed'),
        conn
          .getMinimumBalanceForRentExemption(NONCE_ACCOUNT_LENGTH)
          .catch(() => Number(DEFAULT_NONCE_RENT_EXEMPT_LAMPORTS)),
        conn.getLatestBlockhash('confirmed'),
      ]);
      const slotRent = BigInt(slotRentNum || DEFAULT_NONCE_RENT_EXEMPT_LAMPORTS);
      const txChunks = BigInt(Math.ceil(count / 6));
      const estFeePerTx = 25_000n;
      const totalRent = slotRent * BigInt(count);
      const estTotalCost = totalRent + txChunks * estFeePerTx;
      const mainBal = BigInt(mainBalNum);

      if (mainBal < estTotalCost + DEFAULT_SOLANA_RENT_EXEMPT_LAMPORTS) {
        throw new Error(`Not enough SOL balance.`);
      }

      const costText = formatAssetDisplay(totalRent, 'SOL');
      setPendingSignature({
        preview: {
          kind: 'lock',
          networkLabel: NETWORK_LABEL,
          actionTitle: `Add ${count} Offline Slots`,
          amountText: costText,
          directionSign: '-',
          fromLabel: 'Main Wallet',
          fromAddress: wallet.address,
          toLabel: 'Offline Slot Pool',
          toAddress: wallet.vaultAddress,
          digestHash: `SOLANA-SLOT-POOL-X${count}`,
          nonceLabel: 'Blockhash',
          nonceValue: latest.blockhash,
          feeText: `${formatAssetAmount(txChunks * estFeePerTx, 'SOL')} SOL`,
          simulationStatus: 'Simulation passed',
          confirmLabel: 'Sign & Confirm',
        },
        execute: async () => {
          setTxModal({
            status: 'pending',
            kind: 'lock',
            title: `Adding ${count} Offline Slots`,
            asset: 'SOL',
            amountText: costText,
            subtitle: `Confirming on ${NETWORK_LABEL}...`,
          });
          try {
            const batchRes = await createVaultDurableNonceBatch({
              connection: conn,
              payerKeypair: wallet.mainKeypair,
              vaultKeypair: wallet.vaultKeypair,
              count,
            });
            mergeNewVaultNonces(batchRes.slots);
            syncNoncePoolUIState();
            setTxModal({
              status: 'success',
              kind: 'lock',
              title: `${batchRes.slots.length} Slots Ready`,
              asset: 'SOL',
              amountText: costText,
              txSignature: batchRes.signatures[0],
              statusText: 'Confirmed',
              subtitle: 'Ready for back-to-back offline Relics.',
            });
            refreshLiveState();
          } catch (err) {
            setTxModal(null);
            throw err;
          }
        },
      });
    } catch (err) {
      showError(err);
    } finally {
      setSlotBatchBusy(false);
    }
  };

  const handleTapPendingRelic = async (idx: number) => {
    const entry = inbox[idx];
    if (!entry || claimingRelic) return;
    if (activeRelicIndex !== idx) {
      setActiveRelicIndex(idx);
      setCrackStage(0);
      setRevealedAmountText(null);
      return;
    }

    setShakingRelic(true);
    setTimeout(() => setShakingRelic(false), 340);

    if (crackStage < 2) {
      setCrackStage((s) => (s + 1) as 0 | 1 | 2 | 3);
      return;
    }

    setCrackStage(3);
    const p = entry.payload;
    const amtText = formatAssetDisplay(BigInt(p.relic.amount), 'SOL');

    try {
      const check = await verifyRelicOffline(p, {
        expectedReceivers: wallet ? [wallet.address, wallet.vaultAddress] : null,
        minTtlSeconds: 0,
        ignoreExpiry: Boolean(p.durableTxBase64),
      });
      if (!check.valid) {
        throw new Error(check.reason || 'Invalid Relic');
      }

      if (!p.durableTxBase64) {
        throw new Error(`Waiting for sender nonce slot to settle on ${NETWORK_LABEL}.`);
      }

      const txBytes = Uint8Array.from(atob(p.durableTxBase64), (c) => c.charCodeAt(0));
      const embeddedTx = Transaction.from(txBytes);
      const digestHash = computeTransactionDigestHex(embeddedTx);
      const nonceVal = embeddedTx.nonceInfo?.nonce || embeddedTx.recentBlockhash || p.relic.nonce;
      const vaultPub = new PublicKey(p.relic.vault);
      const feePayerPub = embeddedTx.feePayer || vaultPub;
      const receiverKeypair =
        wallet && embeddedTx.feePayer?.equals(wallet.mainKeypair.publicKey)
          ? wallet.mainKeypair
          : wallet && embeddedTx.feePayer?.equals(wallet.vaultKeypair.publicKey)
            ? wallet.vaultKeypair
            : null;
      const receiverPaysFee = Boolean(receiverKeypair && !feePayerPub.equals(vaultPub));
      let claimFee = receiverPaysFee ? RELIC_CLAIM_FEE_LAMPORTS : RELIC_OFFLINE_TX_FEE_LAMPORTS;

      if (isOnline) {
        const conn = getSolanaConnection(getClientSolanaRpcUrl());
        const embeddedSigBytes = embeddedTx.signatures?.[0]?.signature;
        if (embeddedSigBytes) {
          const candidateSig = bs58.encode(embeddedSigBytes);
          const alreadyRes = await conn
            .getSignatureStatuses([candidateSig], { searchTransactionHistory: true })
            .catch(() => null);
          const alreadySt = alreadyRes?.value?.[0];
          if (
            alreadySt &&
            !alreadySt.err &&
            (alreadySt.confirmationStatus === 'confirmed' ||
              alreadySt.confirmationStatus === 'finalized')
          ) {
            const updated = [...inbox];
            updated[idx] = { ...entry, status: 'claimed', claimTx: candidateSig };
            saveInbox(updated);
            setInbox(updated);
            void markServerRelicClaimed(entry.id, candidateSig, wallet?.mainKeypair);
            setRevealedAmountText(amtText);
            setTxModal({
              status: 'success',
              kind: 'claim',
              title: 'Relic Claimed',
              asset: 'SOL',
              amountText: amtText,
              txSignature: candidateSig,
              confirmedSlot: alreadySt.slot || null,
              statusText: 'Confirmed',
              subtitle: 'Transaction done and added to your balance.',
            });
            refreshLiveState();
            return;
          }
        }

        // Preflight check Vault, Durable Nonce, and receiver fee balance BEFORE prompting fingerprint
        const nonceAccPub = embeddedTx.instructions?.[0]?.keys?.[0]?.pubkey?.toBase58();
        const relicLamports = BigInt(p.relic.amount);
        const destPub = new PublicKey(p.relic.receiver);
        const [vaultBalNum, feePayerBalNum, destBalNum, feeRes, rentMinNum, nonceState] =
          await Promise.all([
            conn.getBalance(vaultPub, 'confirmed'),
            receiverPaysFee ? conn.getBalance(feePayerPub, 'confirmed') : Promise.resolve(0),
            !receiverPaysFee || !destPub.equals(feePayerPub)
              ? conn.getBalance(destPub, 'confirmed')
              : Promise.resolve(0),
            conn.getFeeForMessage(embeddedTx.compileMessage(), 'confirmed').catch(() => null),
            conn
              .getMinimumBalanceForRentExemption(0)
              .catch(() => Number(DEFAULT_SOLANA_RENT_EXEMPT_LAMPORTS)),
            nonceAccPub
              ? fetchDurableNonceState(conn, nonceAccPub).catch(() => null)
              : Promise.resolve(null),
          ]);

        if (nonceState && nonceState.nonce !== nonceVal) {
          throw new Error('Relic nonce already spent.');
        }

        if (typeof feeRes?.value === 'number' && feeRes.value > 0) {
          claimFee = BigInt(feeRes.value);
        }

        const senderVaultBal = BigInt(vaultBalNum);
        const rentMin = BigInt(rentMinNum || DEFAULT_SOLANA_RENT_EXEMPT_LAMPORTS);

        if (receiverPaysFee) {
          const receiverFeeBal = BigInt(feePayerBalNum);
          if (senderVaultBal < relicLamports) {
            throw new Error('Sender vault lacks SOL for this Relic.');
          }
          const vaultLeftover = senderVaultBal - relicLamports;
          if (vaultLeftover > 0n && vaultLeftover < rentMin) {
            throw new Error('Sender vault below Solana rent limit.');
          }
          if (receiverFeeBal < claimFee) {
            throw new Error('Need 0.000011 SOL in wallet for claim fee.');
          }
          const destAfter =
            destPub.equals(feePayerPub)
              ? receiverFeeBal - claimFee + relicLamports
              : BigInt(destBalNum) + relicLamports;
          if (destAfter < rentMin) {
            throw new Error('Leave 0.0004 SOL rent for claim.');
          }
        } else {
          if (senderVaultBal < relicLamports + claimFee) {
            throw new Error('Sender vault lacks SOL for this Relic.');
          }
          const vaultLeftover = senderVaultBal - relicLamports - claimFee;
          if (vaultLeftover > 0n && vaultLeftover < rentMin) {
            throw new Error('Sender vault below Solana rent limit.');
          }
        }
      }

      setPendingSignature({
        preview: {
          kind: 'claim',
          networkLabel: NETWORK_LABEL,
          actionTitle: `Claim ${entry.relicName}`,
          amountText: amtText,
          directionSign: '+',
          fromLabel: 'Sender Vault',
          fromAddress: p.relic.vault,
          toLabel: 'Your Wallet',
          toAddress: p.relic.receiver,
          digestHash,
          nonceLabel: 'Durable Nonce',
          nonceValue: nonceVal,
          feeText: receiverPaysFee ? `${formatAssetAmount(claimFee, 'SOL')} SOL` : '0 SOL',
          simulationStatus: 'Verified Signature',
          confirmLabel: 'Confirm & Claim',
        },
        onCancelReset: () => setCrackStage(2),
        execute: async () => {
          setClaimingRelic(true);
          setTxModal({
            status: 'pending',
            kind: 'claim',
            title: `Claiming ${entry.relicName}`,
            asset: 'SOL',
            amountText: amtText,
            subtitle: `Confirming on ${NETWORK_LABEL}...`,
          });
          try {
            const conn = getSolanaConnection(getClientSolanaRpcUrl());
            if (receiverPaysFee && receiverKeypair) {
              embeddedTx.partialSign(receiverKeypair);
            }
            const rawToSend = receiverPaysFee ? embeddedTx.serialize() : txBytes;
            let sig: string;
            let conf: { confirmed: boolean; confirmationStatus: string; slot: number | null };
            try {
              sig = await conn.sendRawTransaction(rawToSend, {
                skipPreflight: false,
                preflightCommitment: 'confirmed',
                maxRetries: 5,
              });
              conf = await confirmTransactionHttp(conn, sig, {
                rawTransaction: rawToSend,
              });
            } catch (sendErr) {
              const embeddedSigBytes = embeddedTx.signatures?.[0]?.signature;
              if (embeddedSigBytes) {
                const candidateSig = bs58.encode(embeddedSigBytes);
                const statusCheck = await conn
                  .getSignatureStatuses([candidateSig], { searchTransactionHistory: true })
                  .catch(() => null);
                const existingStatus = statusCheck?.value?.[0];
                if (
                  existingStatus &&
                  !existingStatus.err &&
                  (existingStatus.confirmationStatus === 'confirmed' ||
                    existingStatus.confirmationStatus === 'finalized')
                ) {
                  sig = candidateSig;
                  conf = {
                    confirmed: true,
                    confirmationStatus: existingStatus.confirmationStatus,
                    slot: existingStatus.slot || null,
                  };
                } else {
                  throw sendErr;
                }
              } else {
                throw sendErr;
              }
            }

            const updated = [...inbox];
            updated[idx] = { ...entry, status: 'claimed', claimTx: sig };
            saveInbox(updated);
            setInbox(updated);
            void markServerRelicClaimed(entry.id, sig, wallet?.mainKeypair);

            setRevealedAmountText(amtText);
            setNotifications(
              addNotification({
                kind: 'received',
                title: `Received +${amtText} SOL`,
                detail: 'Claimed into your Solana wallet.',
              })
            );
            setTxModal({
              status: 'success',
              kind: 'claim',
              title: 'Relic Claimed',
              asset: 'SOL',
              amountText: amtText,
              txSignature: sig,
              confirmedSlot: conf.slot,
              statusText: 'Confirmed',
              subtitle: 'Transaction done and added to your balance.',
            });
            trackActivity({
              eventType: 'relic_claimed',
              category: 'relic',
              actorAddress: wallet?.address,
              actorUsername: username || undefined,
              counterpartyAddress: p.relic.sender,
              amountBaseUnits: p.relic.amount,
              txSignature: sig,
              relicId: entry.id,
              status: 'success',
              metadata: { relicName: entry.relicName, slot: conf.slot },
            });
            refreshLiveState();
          } catch (err) {
            setTxModal(null);
            setCrackStage(2);
            throw err;
          } finally {
            setClaimingRelic(false);
          }
        },
      });
    } catch (err) {
      setCrackStage(2);
      showError(err);
    }
  };

  if (!mounted) {
    return <div className="min-h-screen bg-[#faf8f5]" />;
  }

  const pendingSentCommittedUnits = sentList.reduce((acc, s) => {
    if (s.status === 'claimed') return acc;
    try {
      return acc + BigInt(s.payload.relic.amount || '0');
    } catch {
      return acc;
    }
  }, 0n);
  const availableOfflineVaultLamports =
    vaultSolLamports > pendingSentCommittedUnits
      ? vaultSolLamports - pendingSentCommittedUnits
      : 0n;
  const offlineVaultAvailText = hasLoadedBalances
    ? formatAssetDisplay(availableOfflineVaultLamports, 'SOL')
    : '0.000';

  const mainSolText = hasLoadedBalances ? formatAssetDisplay(mainSolLamports, 'SOL') : '0.000';
  const vaultSolText = hasLoadedBalances ? formatAssetDisplay(vaultSolLamports, 'SOL') : '0.000';
  const totalSolText = hasLoadedBalances
    ? formatAssetDisplay(mainSolLamports + vaultSolLamports, 'SOL')
    : '0.000';

  const pendingRelics = inbox.filter((i) => i.status === 'pending');
  const pendingActiveUnits = pendingRelics.reduce(
    (acc, i) => acc + BigInt(i.payload.relic.amount),
    0n
  );
  const pendingActiveText = formatAssetDisplay(pendingActiveUnits, 'SOL');
  const totalUsdText = formatUsdEstimate(mainSolLamports + vaultSolLamports, solUsdPrice, {
    withTilde: true,
  });
  const mainUsdText = formatUsdEstimate(mainSolLamports, solUsdPrice, { withTilde: true });
  const vaultUsdText = formatUsdEstimate(vaultSolLamports, solUsdPrice, { withTilde: true });
  const pendingUsdText = formatUsdEstimate(pendingActiveUnits, solUsdPrice, { withTilde: true });
  const sendAmountUsd = formatUsdEstimate(amountInput, solUsdPrice, { withTilde: true });
  const lockAmountUsd = formatUsdEstimate(lockTab === 'lock' ? lockAmt : unlockAmt, solUsdPrice, {
    withTilde: true,
  });

  const effectiveSeries =
    balanceHistory.length >= 2
      ? balanceHistory
      : [
          {
            time: Date.now() - 3600_000,
            totalSol: Number(mainSolLamports + vaultSolLamports) / 1e9,
            vaultSol: Number(vaultSolLamports) / 1e9,
          },
          {
            time: Date.now(),
            totalSol: Number(mainSolLamports + vaultSolLamports) / 1e9,
            vaultSol: Number(vaultSolLamports) / 1e9,
          },
        ];

  const totalSeries = effectiveSeries.map((p) => p.totalSol);
  const vaultSeries = effectiveSeries.map((p) => p.vaultSol);
  const homeTotalPath = buildCurvePath(totalSeries, 140, 42, 7);
  const homeVaultPath = buildCurvePath(vaultSeries, 140, 42, 9);
  const totalCurve = buildCurvePoints(totalSeries, 320, 112, 18);
  const vaultCurve = buildCurvePoints(vaultSeries, 320, 112, 22);
  const analyticsTotalPath = totalCurve.path;
  const analyticsVaultPath = vaultCurve.path;
  const maxSeriesPeak = Math.max(0.0001, ...totalSeries, ...vaultSeries);
  const liveBars = Array.from({ length: 24 }, (_, idx) => {
    const mappedIdx = Math.min(
      totalSeries.length - 1,
      Math.floor((idx / 23) * Math.max(0, totalSeries.length - 1))
    );
    const val = totalSeries[mappedIdx] ?? 0;
    const pct = maxSeriesPeak > 0 && val > 0 ? Math.round((val / maxSeriesPeak) * 78) + 16 : 18;
    return Math.min(94, Math.max(16, pct));
  });
  const liveWeekDays = getLast7DaysLabels();
  const activeHoverPoints = hoveredGraph?.line === 'vault' ? vaultCurve.points : totalCurve.points;
  const hoveredPoint =
    hoveredGraph !== null &&
    hoveredGraph.idx >= 0 &&
    hoveredGraph.idx < activeHoverPoints.length
      ? activeHoverPoints[hoveredGraph.idx]
      : null;

  const combinedHistory = [
    ...inbox.map((entry, idx) => {
      return {
        kind: 'received' as const,
        id: `in-${idx}`,
        title: entry.status === 'claimed' ? 'Received SOL' : entry.relicName || 'Incoming Relic',
        subtitle: entry.status === 'claimed' ? 'Settled' : 'Tap to open Relic',
        amount: formatAssetDisplay(BigInt(entry.payload.relic.amount), 'SOL'),
        time: entry.acceptedAt,
        status: entry.status,
        relicIdx: idx,
        txSignature: entry.claimTx,
      };
    }),
    ...sentList.map((entry, idx) => {
      return {
        kind: 'sent' as const,
        id: `out-${idx}`,
        title: entry.relicName || 'Sent Relic',
        subtitle: entry.receiverUsername
          ? `To @${entry.receiverUsername}`
          : `To ${shortAddr(entry.payload.relic.receiver)}`,
        amount: formatAssetDisplay(BigInt(entry.payload.relic.amount), 'SOL'),
        time: entry.createdAt,
        status: entry.status || 'pending',
        txSignature: entry.claimTx,
      };
    }),
    ...txHistory.map((entry) => {
      return {
        kind: entry.kind,
        id: entry.id,
        title: entry.title,
        subtitle: entry.subtitle,
        amount: entry.amount,
        time: entry.time,
        status: entry.status,
        txSignature: entry.txSignature,
      };
    }),
  ].sort((a, b) => b.time - a.time);

  return (
    <div
      className={
        isMobileView
          ? 'h-dvh overflow-hidden bg-[#faf8f5]'
          : 'min-h-dvh bg-[#efe8df] md:flex md:items-center md:justify-center md:p-6'
      }
    >
      {/* Desktop Mobile-Only Gate */}
      {!isMobileView && (
        <aside className="mx-auto w-full max-w-[440px] px-4">
          <div className="overflow-hidden rounded-[28px] border border-[#e6ded4] bg-white text-center">
            <div className="relative h-56 w-full overflow-hidden bg-[#efe8df]">
              <img
                src="/images/mobile-only-relic.jpg"
                alt="Relic mobile exclusive device preview"
                className="h-full w-full object-cover object-center"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-white via-transparent to-transparent" />
            </div>

            <div className="px-7 pb-7 pt-2">
              <div className="mx-auto mb-3 flex h-10 w-10 items-center justify-center">
                <RelicLogo className="h-9 w-9" />
              </div>
              <span className="inline-flex rounded-full border border-[#e6ded4] bg-[#faf8f5] px-3 py-1 text-[11px] font-semibold text-[#7a543e]">
                Mobile Access Only
              </span>
              <h1 className="mt-3.5 text-[1.5rem] font-semibold leading-tight tracking-[-0.03em] text-[#1c1714]">
                Restricted to mobile devices
              </h1>
              <p className="mt-2 text-[13.5px] leading-relaxed text-[#6b5e54]">
                The Relic Solana wallet is built exclusively for phones. Open this page on your mobile browser to send SOL Relics.
              </p>

              <div className="mt-5 flex flex-col gap-2.5 sm:flex-row">
                <button
                  type="button"
                  onClick={async () => {
                    const ok = await copyTextSafe(mobileUrl);
                    if (!ok) {
                      window.prompt('Copy mobile wallet URL:', mobileUrl);
                      return;
                    }
                    setCopiedUrl(true);
                    setTimeout(() => setCopiedUrl(false), 1400);
                  }}
                  className="flex-1 rounded-full border border-[#e6ded4] bg-[#faf8f5] py-2.5 text-[12.5px] font-semibold text-[#593a29] transition hover:bg-[#f3ede6]"
                >
                  {copiedUrl ? 'Link Copied' : 'Copy Link'}
                </button>
                <Link
                  href="/"
                  className={`flex-1 rounded-full py-2.5 text-center text-[12.5px] font-semibold ${ROCK_BTN}`}
                >
                  Back to Home
                </Link>
              </div>
            </div>
          </div>
        </aside>
      )}

      {/* ==================== MOBILE APP SHELL ==================== */}
      {isMobileView && (
        <>
          <TopErrorToast message={topError} onClose={() => setTopError(null)} />
          <SignTxModal
            preview={pendingSignature?.preview || null}
            solUsdPrice={solUsdPrice}
            busy={signConfirmBusy}
            onCancel={() => {
              if (signConfirmBusy) return;
              pendingSignature?.onCancelReset?.();
              setPendingSignature(null);
            }}
            onConfirm={async () => {
              if (!pendingSignature || signConfirmBusy) return;
              setSignConfirmBusy(true);
              try {
                const exec = pendingSignature.execute;
                setPendingSignature(null);
                await exec();
              } catch (err) {
                showError(err);
              } finally {
                setSignConfirmBusy(false);
              }
            }}
          />
          <CenterTxModal modal={txModal} solUsdPrice={solUsdPrice} onClose={() => setTxModal(null)} />

          <main
            className="relative flex h-dvh w-full flex-col overflow-hidden text-[#14100e]"
            style={{
              background:
                'radial-gradient(circle at 18% 10%, #dde6ec 0%, transparent 44%), radial-gradient(circle at 92% 48%, #ebd5b7 0%, transparent 50%), radial-gradient(circle at 10% 88%, #e4e8ea 0%, transparent 46%), #faf8f5',
            }}
          >
            {!unlocked ? (
              <WalletOnboardingWizard onWalletReady={handleWalletReady} onError={showError} />
            ) : !username ? (
              /* EXISTING-USER USERNAME GATE */
              <div className="flex flex-1 flex-col justify-between overflow-y-auto px-5 py-6">
                <div>
                  <header className="flex h-11 shrink-0 items-center justify-between">
                    <div className="flex h-9 w-9 items-center justify-start">
                      <RelicLogo className="h-8 w-8" />
                    </div>
                    <div className="text-[13.5px] font-semibold text-[#14100e]">Welcome</div>
                    <div className="h-9 w-9" />
                  </header>

                  <div className="mt-10 text-center">
                    <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-[20px] border border-white/85 bg-white/80">
                      <RelicCrystalNavIcon className="h-8 w-8" />
                    </div>
                    <h2 className="text-[1.45rem] font-bold tracking-[-0.03em] text-[#14100e]">
                      Choose your username
                    </h2>
                    <p className="mt-1.5 text-[13px] text-[#6b5e54]">
                      Set a unique handle before continuing so friends can send SOL Relics to you cleanly.
                    </p>
                  </div>

                  <div className="mt-6 rounded-[22px] border border-white/85 bg-white/80 p-4 backdrop-blur-md">
                    <div className="flex items-center rounded-[14px] border border-[#e6ded4] bg-white px-3.5">
                      <span className="font-mono-code text-[15px] font-bold text-[#7a543e]">@</span>
                      <input
                        id="input-gate-username"
                        type="text"
                        value={promptUsername}
                        onChange={(e) =>
                          setPromptUsername(e.target.value.replace(/[^a-zA-Z0-9_]/g, '').toLowerCase())
                        }
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') handleSaveMissingUsername();
                        }}
                        placeholder="yourname"
                        autoComplete="off"
                        className="w-full bg-transparent px-2 py-3 text-[15px] font-medium text-[#14100e] outline-none"
                      />
                      {promptUsername.length >= 3 && <UsernameVerifiedTick className="h-4.5 w-4.5" />}
                    </div>
                    <p className="mt-2 text-[11px] text-[#7c6a5e]">
                      3 to 18 characters using lowercase letters, numbers, or underscores.
                    </p>
                  </div>
                </div>

                <button
                  id="btn-save-gate-username"
                  type="button"
                  disabled={usernameBusy || promptUsername.length < 3}
                  onClick={handleSaveMissingUsername}
                  className={`w-full rounded-[18px] py-3.5 text-[14px] font-semibold disabled:opacity-40 ${ROCK_BTN}`}
                >
                  {usernameBusy ? 'Saving...' : 'Continue to Wallet'}
                </button>
              </div>
            ) : !biometricReady ? (
              /* EXISTING-USER FINGERPRINT SETUP GATE */
              <div
                id="fingerprint-setup-gate"
                className="flex flex-1 flex-col justify-between overflow-y-auto px-5 py-6"
              >
                <div>
                  <header className="flex h-11 shrink-0 items-center justify-between">
                    <div className="flex h-9 w-9 items-center justify-start">
                      <RelicLogo className="h-8 w-8" />
                    </div>
                    <div className="text-[13.5px] font-semibold text-[#14100e]">Security</div>
                    <div className="h-9 w-9" />
                  </header>

                  <div className="mt-12 text-center">
                    <div className="mx-auto mb-5 flex h-18 w-18 items-center justify-center rounded-[22px] border border-white/85 bg-white/85 text-[#593a29]">
                      <RelicFingerprintIcon className="h-9 w-9" />
                    </div>
                    <h2 className="text-[1.45rem] font-bold tracking-[-0.03em] text-[#14100e]">
                      Set up fingerprint
                    </h2>
                    <p className="mt-2 text-[13px] leading-relaxed text-[#6b5e54]">
                      Save your fingerprint to unlock your wallet and authorize transactions.
                    </p>
                  </div>
                </div>

                <button
                  id="btn-gate-enable-biometric"
                  type="button"
                  disabled={bioSetupBusy}
                  onClick={handleEnrollExistingBiometric}
                  className={`w-full rounded-[18px] py-3.5 text-[14px] font-semibold disabled:opacity-40 ${ROCK_BTN}`}
                >
                  {bioSetupBusy ? 'Verifying...' : 'Enable Fingerprint'}
                </button>
              </div>
            ) : (
              <>
                {/* ==================== SCREEN 1: HOME ==================== */}
                {screen === 'home' && (
                  <div className="flex-1 overflow-y-auto overscroll-contain px-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-4">
                    {/* Top Bar */}
                    <header className="flex h-11 shrink-0 items-center justify-between">
                      <Link
                        href="/"
                        aria-label="Relic home"
                        className="flex h-9 w-9 shrink-0 items-center justify-start"
                      >
                        <RelicLogo className="h-8 w-8" />
                      </Link>

                      <div className="min-w-0 flex-1 px-2 text-center">
                        <span className="block truncate text-[13.5px] font-medium text-[#6b5e54]">
                          Welcome{' '}
                          <span className="font-bold text-[#14100e]">{username}</span>
                        </span>
                      </div>

                      <div className="flex shrink-0 items-center gap-2">
                        <button
                          id="btn-open-settings"
                          type="button"
                          aria-label="Settings"
                          onClick={openSettingsSheet}
                          className="flex h-9 w-9 items-center justify-center rounded-full border border-white/80 bg-white/75 backdrop-blur-md transition active:scale-95"
                        >
                          <RelicGearIcon className="h-4.5 w-4.5" />
                        </button>

                        <button
                          id="btn-open-notifications"
                          type="button"
                          aria-label="Notifications"
                          onClick={openNotificationsSheet}
                          className="relative flex h-9 w-9 items-center justify-center rounded-full border border-white/80 bg-white/75 backdrop-blur-md transition active:scale-95"
                        >
                          <RelicBellSolidIcon className="h-4.5 w-4.5" />
                          {notifications.some((n) => !n.read) && (
                            <span className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-[#7a543e]" />
                          )}
                        </button>
                      </div>
                    </header>

                    {/* Frosted Balance Card (SOL) */}
                    <div
                      role="button"
                      tabIndex={0}
                      onClick={() => setScreen('balance')}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') setScreen('balance');
                      }}
                      className="mt-4 flex cursor-pointer items-center justify-between gap-3 rounded-[26px] border border-white/85 bg-white/75 px-5 py-5 backdrop-blur-xl transition active:scale-[0.99]"
                    >
                      <div className="min-w-0">
                        <div className="text-[12px] font-semibold text-[#7c6a5e]">Balance</div>

                        <div
                          id="home-total-balance"
                          className="mt-2 flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 leading-none tracking-[-0.04em] tabular-nums text-[#14100e]"
                        >
                          <SolSymbol className="h-6 w-6 shrink-0 self-center text-[#593a29]" />
                          <span className="text-[2.05rem] font-bold">{totalSolText}</span>
                          {totalUsdText && (
                            <span
                              id="home-total-usd"
                              className="text-[12.5px] font-medium tracking-normal text-[#7c6a5e]"
                            >
                              {totalUsdText}
                            </span>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={async (e) => {
                            e.stopPropagation();
                            if (!wallet) return;
                            const ok = await copyTextSafe(wallet.address);
                            if (!ok) {
                              window.prompt('Copy wallet address:', wallet.address);
                              return;
                            }
                            setCopiedAddr(true);
                            setTimeout(() => setCopiedAddr(false), 1200);
                          }}
                          className="mt-2.5 inline-flex items-center gap-1.5 rounded-full bg-white/90 px-2.5 py-1 font-mono-code text-[11px] font-medium text-[#6b5e54]"
                        >
                          <span id="wallet-address">{shortAddr(wallet?.address || '')}</span>
                          {copiedAddr ? (
                            <Check className="h-3 w-3 text-[#593a29]" />
                          ) : (
                            <Copy className="h-3 w-3 text-[#7a543e]" />
                          )}
                        </button>
                      </div>

                      <div className="flex shrink-0 flex-col items-end gap-2">
                        <svg className="h-12 w-28" viewBox="0 0 140 42" fill="none">
                          <path
                            d={homeTotalPath}
                            stroke="#593A29"
                            strokeWidth="1.9"
                            strokeLinecap="round"
                          />
                          <path
                            d={homeVaultPath}
                            stroke="#C49A6C"
                            strokeWidth="1.4"
                            strokeLinecap="round"
                          />
                        </svg>
                        <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-[#593a29]">
                          <span>View Details</span>
                          <ChevronRight className="h-3 w-3" />
                        </span>
                      </div>
                    </div>

                    {/* 4-Button Action Row */}
                    <div className="mt-4 grid grid-cols-4 items-center gap-2">
                      <button
                        id="btn-home-send"
                        type="button"
                        onClick={() => {
                          setAmountInput('0.000');
                          setAmountPristine(true);
                          setScreen('send');
                        }}
                        className="flex flex-col items-center justify-center gap-1.5 rounded-[20px] border border-white/85 bg-white/75 py-3 text-[12px] font-semibold text-[#14100e] backdrop-blur-md transition active:scale-[0.98]"
                      >
                        <RelicSendIcon className="h-5 w-5" />
                        <span>Send</span>
                      </button>

                      <button
                        id="btn-home-lock"
                        type="button"
                        onClick={() => {
                          setLockTab('lock');
                          setScreen('lock');
                        }}
                        className="flex flex-col items-center justify-center gap-1.5 rounded-[20px] border border-white/85 bg-white/75 py-3 text-[12px] font-semibold text-[#14100e] backdrop-blur-md transition active:scale-[0.98]"
                      >
                        <RelicLockIcon className="h-5 w-5" />
                        <span>Lock</span>
                      </button>

                      <button
                        id="btn-home-receive"
                        type="button"
                        onClick={() => setScreen('receive')}
                        className="flex flex-col items-center justify-center gap-1.5 rounded-[20px] border border-white/85 bg-white/75 py-3 text-[12px] font-semibold text-[#14100e] backdrop-blur-md transition active:scale-[0.98]"
                      >
                        <RelicReceiveIcon className="h-5 w-5" />
                        <span>Receive</span>
                      </button>

                      <button
                        id="btn-home-relics"
                        type="button"
                        onClick={() => {
                          setActiveRelicIndex(null);
                          setCrackStage(0);
                          setRevealedAmountText(null);
                          setScreen('relics');
                          void refreshLiveState();
                        }}
                        className="relative flex flex-col items-center justify-center gap-1.5 rounded-[20px] border border-white/85 bg-white/75 py-3 text-[12px] font-semibold text-[#14100e] backdrop-blur-md transition active:scale-[0.98]"
                      >
                        <RelicCrystalNavIcon className="h-5 w-5" />
                        <span>Relics</span>
                        {pendingRelics.length > 0 && (
                          <span className="absolute right-2 top-2 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#593a29] px-1 text-[9.5px] font-bold text-white">
                            {pendingRelics.length}
                          </span>
                        )}
                      </button>
                    </div>

                    {/* Centered Overview Pill */}
                    <div className="mt-5 flex justify-center">
                      <span className="rounded-full border border-white/80 bg-white/75 px-3.5 py-0.5 text-[10.5px] font-semibold text-[#7c6a5e]">
                        Recent Activity
                      </span>
                    </div>

                    {/* Frosted Activity List */}
                    <div className="mt-3 space-y-2.5">
                      {combinedHistory.length === 0 ? (
                        <div className="rounded-[22px] border border-white/80 bg-white/65 px-4 py-6 text-center backdrop-blur-md">
                          <p className="text-[12.5px] font-medium text-[#6b5e54]">
                            No activity yet. Tap <span className="font-semibold text-[#14100e]">Lock</span> to add SOL or{' '}
                            <span className="font-semibold text-[#14100e]">Send</span> to transfer.
                          </p>
                        </div>
                      ) : (
                        combinedHistory.slice(0, 8).map((item) => (
                          <div
                            key={item.id}
                            role={
                              (item.kind === 'received' && 'relicIdx' in item) || item.txSignature
                                ? 'button'
                                : undefined
                            }
                            tabIndex={
                              (item.kind === 'received' && 'relicIdx' in item) || item.txSignature
                                ? 0
                                : undefined
                            }
                            onClick={() => {
                              if (item.kind === 'received' && 'relicIdx' in item && typeof item.relicIdx === 'number') {
                                setActiveRelicIndex(item.relicIdx);
                                setCrackStage(0);
                                setRevealedAmountText(null);
                                setScreen('relics');
                              } else if (item.txSignature) {
                                window.open(getExplorerTxUrl(item.txSignature), '_blank', 'noopener,noreferrer');
                              }
                            }}
                            className={`flex items-center justify-between rounded-[20px] border border-white/85 bg-white/75 px-3.5 py-2.5 backdrop-blur-md ${
                              (item.kind === 'received' && 'relicIdx' in item) || item.txSignature
                                ? 'cursor-pointer'
                                : ''
                            }`}
                          >
                            <div className="flex min-w-0 items-center gap-3">
                              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[12px] border border-[#e6ded4] bg-[#f8f5f1]">
                                {item.kind === 'received' ? (
                                  <ActivityReceivedStoneIcon className="h-5 w-5" />
                                ) : item.kind === 'lock' || item.kind === 'unlock' ? (
                                  <ActivityVaultStoneIcon className="h-5 w-5" />
                                ) : (
                                  <ActivitySentStoneIcon className="h-5 w-5" />
                                )}
                              </div>
                              <div className="min-w-0">
                                <div className="truncate text-[13.5px] font-semibold text-[#14100e]">
                                  {item.title}
                                </div>
                                <div className="truncate text-[11px] text-[#7c6a5e]">
                                  {formatShortTime(item.time)} · {item.subtitle}
                                </div>
                              </div>
                            </div>

                            <div className="shrink-0 text-right">
                              <div className="inline-flex items-center gap-1 text-[13px] font-bold tabular-nums text-[#14100e]">
                                <span>
                                  {item.kind === 'received' || item.kind === 'unlock' ? '+' : '-'}
                                </span>
                                <span>{item.amount}</span>
                                <SolSymbol className="h-3 w-3 text-[#593a29]" />
                              </div>
                              <div className="text-[10.5px] font-semibold text-[#7a543e]">
                                {item.status === 'pending' ? 'Pending' : 'Done'}
                              </div>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                )}

                {/* ==================== SCREEN 2: BALANCE & ANALYTICS ==================== */}
                {screen === 'balance' && (
                  <div className="flex-1 overflow-y-auto overscroll-contain px-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-4">
                    <header className="flex h-11 shrink-0 items-center justify-between">
                      <button
                        type="button"
                        aria-label="Back"
                        onClick={() => setScreen('home')}
                        className="flex h-9 w-9 items-center justify-center rounded-full border border-white/80 bg-white/75 text-[#4a3022] backdrop-blur-md"
                      >
                        <ChevronLeft className="h-4 w-4" />
                      </button>
                      <span className="text-[14px] font-semibold text-[#14100e]">Balance</span>
                      <div className="flex h-9 w-9 items-center justify-end">
                        <RelicLogo className="h-8 w-8" />
                      </div>
                    </header>

                    <div className="mt-5 text-center">
                      <div className="inline-flex flex-wrap items-baseline justify-center gap-x-2 gap-y-0.5 leading-none tracking-[-0.04em] tabular-nums text-[#14100e]">
                        <SolSymbol className="h-7 w-7 self-center text-[#593a29]" />
                        <span className="text-[2.3rem] font-bold">{totalSolText}</span>
                        {totalUsdText && (
                          <span
                            id="balance-detail-usd"
                            className="text-[13.5px] font-medium tracking-normal text-[#7c6a5e]"
                          >
                            {totalUsdText}
                          </span>
                        )}
                      </div>
                      <div className="mt-2 flex justify-center">
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#eed8b8] px-3 py-0.5 text-[11px] font-semibold text-[#5c3d2c]">
                          <SolSymbol className="h-3 w-3" />
                          <span>{vaultSolText} locked offline</span>
                        </span>
                      </div>
                    </div>

                    <div
                      id="balance-graph-area"
                      className="relative mt-5 select-none"
                      onMouseLeave={() => setHoveredGraph(null)}
                      onTouchStart={(e) => {
                        const touch = e.touches[0];
                        if (!touch) return;
                        const rect = e.currentTarget.getBoundingClientRect();
                        const ratio = Math.max(0, Math.min(1, (touch.clientX - rect.left) / rect.width));
                        const relY = ((touch.clientY - rect.top) / 112) * 112;
                        const idx = Math.round(ratio * Math.max(0, totalCurve.points.length - 1));
                        const dTot = Math.abs((totalCurve.points[idx]?.y ?? 56) - relY);
                        const dVal = Math.abs((vaultCurve.points[idx]?.y ?? 56) - relY);
                        setHoveredGraph({ line: dVal < dTot ? 'vault' : 'total', idx });
                      }}
                      onTouchMove={(e) => {
                        const touch = e.touches[0];
                        if (!touch) return;
                        const rect = e.currentTarget.getBoundingClientRect();
                        const ratio = Math.max(0, Math.min(1, (touch.clientX - rect.left) / rect.width));
                        const relY = ((touch.clientY - rect.top) / 112) * 112;
                        const idx = Math.round(ratio * Math.max(0, totalCurve.points.length - 1));
                        const dTot = Math.abs((totalCurve.points[idx]?.y ?? 56) - relY);
                        const dVal = Math.abs((vaultCurve.points[idx]?.y ?? 56) - relY);
                        setHoveredGraph({ line: dVal < dTot ? 'vault' : 'total', idx });
                      }}
                      onTouchEnd={() => setHoveredGraph(null)}
                    >
                      <div className="flex h-28 items-end justify-between gap-1 px-1 opacity-45">
                        {liveBars.map((h, i) => (
                          <div
                            key={i}
                            className="w-1.5 rounded-t-full bg-white/90 transition-all duration-300"
                            style={{ height: `${h}%` }}
                          />
                        ))}
                      </div>

                      <svg
                        className="absolute inset-0 h-28 w-full"
                        viewBox="0 0 320 112"
                        fill="none"
                        preserveAspectRatio="none"
                      >
                        <path
                          d={analyticsTotalPath}
                          stroke="#593A29"
                          strokeWidth="1.8"
                          strokeOpacity="0.78"
                        />
                        <path
                          d={analyticsVaultPath}
                          stroke="#B88759"
                          strokeWidth="1.5"
                        />
                        <path
                          id="graph-hit-vault"
                          d={analyticsVaultPath}
                          stroke="transparent"
                          strokeWidth="18"
                          className="cursor-crosshair"
                          onMouseMove={(e) => {
                            const rect = e.currentTarget.ownerSVGElement?.getBoundingClientRect();
                            if (!rect) return;
                            const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                            const idx = Math.round(ratio * Math.max(0, vaultCurve.points.length - 1));
                            setHoveredGraph({ line: 'vault', idx });
                          }}
                          onMouseLeave={() => setHoveredGraph(null)}
                        />
                        <path
                          id="graph-hit-total"
                          d={analyticsTotalPath}
                          stroke="transparent"
                          strokeWidth="18"
                          className="cursor-crosshair"
                          onMouseMove={(e) => {
                            const rect = e.currentTarget.ownerSVGElement?.getBoundingClientRect();
                            if (!rect) return;
                            const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                            const idx = Math.round(ratio * Math.max(0, totalCurve.points.length - 1));
                            setHoveredGraph({ line: 'total', idx });
                          }}
                          onMouseLeave={() => setHoveredGraph(null)}
                        />
                        {hoveredPoint && (
                          <>
                            <line
                              x1={hoveredPoint.x}
                              y1="14"
                              x2={hoveredPoint.x}
                              y2="110"
                              stroke={hoveredGraph?.line === 'vault' ? '#B88759' : '#593A29'}
                              strokeWidth="1.4"
                            />
                            <circle
                              cx={hoveredPoint.x}
                              cy={hoveredPoint.y}
                              r="4.5"
                              fill="#ffffff"
                              stroke={hoveredGraph?.line === 'vault' ? '#B88759' : '#593A29'}
                              strokeWidth="2.5"
                            />
                          </>
                        )}
                      </svg>

                      {hoveredPoint && (
                        <span
                          id="balance-hover-pill"
                          className={`pointer-events-none absolute top-0 -translate-x-1/2 inline-flex items-center gap-1 rounded-lg px-2.5 py-0.5 font-mono-code text-[10px] font-semibold text-white ${
                            hoveredGraph?.line === 'vault' ? 'bg-[#9C7157]' : 'bg-[#593a29]'
                          }`}
                          style={{
                            left: `${Math.min(88, Math.max(12, (hoveredPoint.x / 320) * 100))}%`,
                          }}
                        >
                          <SolSymbol className="h-2.5 w-2.5" />
                          <span>{hoveredPoint.val.toFixed(3)}</span>
                        </span>
                      )}

                      <div className="mt-2 grid grid-cols-7 text-center text-[10px] text-[#7c6a5e]">
                        {liveWeekDays.map((d) => (
                          <div key={`${d.num}-${d.label}`} className={d.active ? 'font-bold text-[#14100e]' : ''}>
                            <div>{d.num}</div>
                            <div>{d.label}</div>
                          </div>
                        ))}
                      </div>

                      <div className="mt-2.5 flex justify-center">
                        <span className="rounded-full bg-white/90 px-3.5 py-0.5 text-[10.5px] font-semibold text-[#52463e]">
                          {isOnline ? 'Live Balance' : 'Offline Snapshot'}
                        </span>
                      </div>
                    </div>

                    <div className="mt-4 space-y-2.5">
                      <button
                        type="button"
                        onClick={() => {
                          setAmountInput('0.000');
                          setAmountPristine(true);
                          setScreen('send');
                        }}
                        className="flex w-full items-center justify-between rounded-[20px] border border-white/85 bg-white/75 px-4 py-3 text-left backdrop-blur-md"
                      >
                        <div className="flex items-center gap-3">
                          <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#f3ede6] text-[#593a29]">
                            <SolSymbol className="h-4.5 w-4.5" />
                          </div>
                          <div>
                            <div className="text-[13.5px] font-semibold">Spendable SOL</div>
                            <div className="text-[11px] text-[#8d7d71]">Ready to send or lock</div>
                          </div>
                        </div>
                        <div className="inline-flex items-baseline gap-1.5 text-[14px] font-bold tabular-nums">
                          <SolSymbol className="h-3.5 w-3.5 self-center text-[#593a29]" />
                          <span>{mainSolText}</span>
                          {mainUsdText && (
                            <span className="text-[11px] font-medium text-[#7c6a5e]">{mainUsdText}</span>
                          )}
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setLockTab('unlock');
                          setScreen('lock');
                        }}
                        className="flex w-full items-center justify-between rounded-[20px] border border-white/85 bg-white/75 px-4 py-3 text-left backdrop-blur-md"
                      >
                        <div className="flex items-center gap-3">
                          <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#7a543e]/15 p-2">
                            <RelicLogo className="h-full w-full" />
                          </div>
                          <div>
                            <div className="text-[13.5px] font-semibold">Offline Vault</div>
                            <div className="text-[11px] text-[#8d7d71]">Tap to lock or unlock</div>
                          </div>
                        </div>
                        <div className="inline-flex items-baseline gap-1.5 text-[14px] font-bold tabular-nums text-[#593a29]">
                          <SolSymbol className="h-3.5 w-3.5 self-center" />
                          <span>{vaultSolText}</span>
                          {vaultUsdText && (
                            <span className="text-[11px] font-medium text-[#7c6a5e]">{vaultUsdText}</span>
                          )}
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => setScreen('relics')}
                        className="flex w-full items-center justify-between rounded-[20px] border border-white/85 bg-white/75 px-4 py-3 text-left backdrop-blur-md"
                      >
                        <div className="flex items-center gap-3">
                          <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#f3ede6]">
                            <RelicPendingBadgeIcon className="h-4.5 w-4.5" />
                          </div>
                          <div>
                            <div className="text-[13.5px] font-semibold">Pending Relics</div>
                            <div className="text-[11px] text-[#8d7d71]">Ready to open &amp; claim</div>
                          </div>
                        </div>
                        <div className="inline-flex items-baseline gap-1.5 text-[14px] font-bold tabular-nums">
                          <span>+{pendingActiveText}</span>
                          <SolSymbol className="h-3.5 w-3.5 self-center text-[#593a29]" />
                          {pendingUsdText && pendingActiveUnits > 0n && (
                            <span className="text-[11px] font-medium text-[#7c6a5e]">{pendingUsdText}</span>
                          )}
                        </div>
                      </button>
                    </div>
                  </div>
                )}

                {/* ==================== SCREEN 3: SEND ==================== */}
                {screen === 'send' && (
                  <div className="flex flex-1 flex-col justify-between overflow-y-auto overscroll-contain px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-4">
                    <div>
                      <header className="flex h-11 shrink-0 items-center justify-between">
                        <button
                          type="button"
                          aria-label="Back"
                          onClick={() => setScreen('home')}
                          className="flex h-9 w-9 items-center justify-center rounded-full border border-white/80 bg-white/75 text-[#4a3022] backdrop-blur-md"
                        >
                          <ChevronLeft className="h-4 w-4" />
                        </button>
                        <span className="text-[14px] font-semibold text-[#14100e]">Send</span>
                        <div className="flex h-9 w-9 items-center justify-end">
                          <RelicLogo className="h-8 w-8" />
                        </div>
                      </header>

                      {/* Frosted Amount Card */}
                      <div className="mt-4 flex items-center justify-between gap-3 rounded-[24px] border border-white/85 bg-white/70 px-5 py-4 backdrop-blur-xl">
                        <div className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5">
                          <SolSymbol className="h-6 w-6 shrink-0 self-center text-[#593a29]" />
                          <span
                            id="keypad-amount-display"
                            className="truncate text-[2.1rem] font-bold leading-none tracking-[-0.04em] tabular-nums text-[#14100e]"
                          >
                            {amountInput}
                          </span>
                          {sendAmountUsd && (
                            <span
                              id="send-amount-usd"
                              className="shrink-0 text-[12.5px] font-medium tabular-nums text-[#7c6a5e]"
                            >
                              {sendAmountUsd}
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={handleMaxPress}
                          className="shrink-0 rounded-xl bg-white px-3 py-1.5 text-[11.5px] font-semibold text-[#4a3022]"
                        >
                          Max
                        </button>
                      </div>

                      {/* Transfer Capsule: Single Field + Invalid Address Check + Recent Recipients Dropdown */}
                      <div
                        ref={recipientCapsuleRef}
                        className="relative z-20 mt-3 rounded-[22px] border border-white/85 bg-white/75 p-3 backdrop-blur-md"
                      >
                        {(() => {
                          const invalidAddr = looksLikeInvalidSolanaAddress(recipientInput);
                          const q = recipientInput.trim().replace(/^@+/, '').toLowerCase();
                          const filteredRecents = recentRecipients.filter((r) => {
                            if (!q) return true;
                            return (
                              r.address.toLowerCase().includes(q) ||
                              (r.username && r.username.toLowerCase().includes(q))
                            );
                          });

                          return (
                            <>
                              <div
                                className={`flex items-center gap-2 rounded-[14px] border bg-white px-3 py-2.5 ${
                                  invalidAddr ? 'border-[#c44b3c]' : 'border-[#e6ded4]'
                                }`}
                              >
                                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#7c6a5e]">
                                  To
                                </span>
                                <input
                                  id="forge-to"
                                  type="text"
                                  value={recipientInput}
                                  onFocus={() => {
                                    if (recentRecipients.length > 0) {
                                      setShowRecipientDropdown(true);
                                    }
                                  }}
                                  onChange={(e) => {
                                    setRecipientInput(e.target.value);
                                    if (recentRecipients.length > 0) {
                                      setShowRecipientDropdown(true);
                                    }
                                  }}
                                  placeholder="@username or Solana address"
                                  autoComplete="off"
                                  className="min-w-0 flex-1 bg-transparent font-mono-code text-[12px] text-[#14100e] outline-none placeholder:text-[#9a887a]"
                                />
                                {resolvedRecipient.verified && !invalidAddr && (
                                  <span id="username-verified-tick" className="shrink-0">
                                    <UsernameVerifiedTick className="h-4.5 w-4.5" />
                                  </span>
                                )}
                                {recentRecipients.length > 0 && (
                                  <button
                                    id="btn-toggle-recent-recipients"
                                    type="button"
                                    aria-label="Recent recipients"
                                    onClick={() => setShowRecipientDropdown((v) => !v)}
                                    className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#faf8f5] text-[#6b5e54]"
                                  >
                                    <ChevronDown
                                      className={`h-3.5 w-3.5 transition-transform ${
                                        showRecipientDropdown ? 'rotate-180' : ''
                                      }`}
                                    />
                                  </button>
                                )}
                              </div>

                              {invalidAddr && (
                                <p
                                  id="invalid-address-alert"
                                  className="mt-1.5 px-1 text-[11px] font-semibold text-[#b33b2e]"
                                >
                                  Invalid Solana address
                                </p>
                              )}

                              {showRecipientDropdown && filteredRecents.length > 0 && (
                                <div
                                  id="recent-recipients-dropdown"
                                  className="mt-2 max-h-40 overflow-y-auto rounded-[14px] border border-[#e6ded4] bg-white/95 p-1 backdrop-blur-md"
                                >
                                  {filteredRecents.slice(0, 5).map((r) => (
                                    <button
                                      key={r.address}
                                      type="button"
                                      onClick={() => {
                                        if (r.username) {
                                          setRecipientInput(`@${r.username}`);
                                          setResolvedRecipient({
                                            username: r.username,
                                            address: r.address,
                                            verified: true,
                                          });
                                        } else {
                                          setRecipientInput(r.address);
                                          setResolvedRecipient({ verified: false });
                                        }
                                        setShowRecipientDropdown(false);
                                      }}
                                      className="flex w-full items-center justify-between rounded-[10px] px-2.5 py-2 text-left transition hover:bg-[#faf8f5]"
                                    >
                                      <div className="min-w-0">
                                        <div className="truncate text-[12px] font-semibold text-[#14100e]">
                                          {r.username ? `@${r.username}` : shortAddr(r.address)}
                                        </div>
                                        {r.username && (
                                          <div className="truncate font-mono-code text-[10px] text-[#8d7d71]">
                                            {shortAddr(r.address)}
                                          </div>
                                        )}
                                      </div>
                                      <span className="ml-2 shrink-0 text-[10.5px] font-medium text-[#7c6a5e]">
                                        {formatSentElapsed(r.lastSentAt)}
                                      </span>
                                    </button>
                                  ))}
                                </div>
                              )}
                            </>
                          );
                        })()}

                        <div className="mt-2.5 flex items-center justify-between gap-2 px-0.5 text-[11px]">
                          <span id="send-mode-indicator" className="font-medium text-[#7c6a5e]">
                            {!isOnline ? 'Sending as Relic' : 'Direct transfer'}
                          </span>
                          <span className="inline-flex items-center gap-1 font-semibold tabular-nums text-[#593a29]">
                            <span>Available:</span>
                            <SolSymbol className="h-3 w-3" />
                            <span>{!isOnline ? offlineVaultAvailText : mainSolText}</span>
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Frosted 3x4 Keypad + Swipe/Tap Bar */}
                    <div className="mt-3">
                      <div className="grid grid-cols-3 gap-2">
                        {['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', 'back'].map((k) => (
                          <button
                            key={k}
                            type="button"
                            onClick={() => handleKeypadPress(k)}
                            className="rounded-[16px] border border-white/85 bg-white/75 py-3 text-[19px] font-semibold tabular-nums text-[#14100e] backdrop-blur-md transition active:scale-95 active:bg-white"
                          >
                            {k === 'back' ? '⌫' : k}
                          </button>
                        ))}
                      </div>

                      <div
                        id="btn-send-submit"
                        role="button"
                        tabIndex={0}
                        onClick={() => {
                          if (!sendBusy) handleSendSubmit();
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') handleSendSubmit();
                        }}
                        onTouchStart={(e) => {
                          swipeStartX.current = e.touches[0].clientX;
                        }}
                        onTouchMove={(e) => {
                          if (swipeStartX.current === null) return;
                          const dx = Math.max(0, Math.min(180, e.touches[0].clientX - swipeStartX.current));
                          setSwipeProgress(dx);
                        }}
                        onTouchEnd={() => {
                          if (swipeProgress > 90 && !sendBusy) handleSendSubmit();
                          swipeStartX.current = null;
                          setSwipeProgress(0);
                        }}
                        className="relative mt-2.5 flex cursor-pointer items-center justify-between rounded-[20px] border border-white bg-white/85 p-1.5 backdrop-blur-md select-none"
                      >
                        <span
                          className={`flex h-10 w-10 items-center justify-center rounded-[14px] ${ROCK_BTN}`}
                          style={{ transform: `translateX(${swipeProgress}px)` }}
                        >
                          <Check className="h-4 w-4" />
                        </span>
                        <span className="text-[13px] font-semibold text-[#14100e]">
                          {sendBusy ? 'Sending...' : 'Swipe or Tap to Send'}
                        </span>
                        <span className="pr-3 text-[11px] font-semibold text-[#7c6a5e]">&gt;&gt;&gt;</span>
                      </div>
                    </div>
                  </div>
                )}

                {/* ==================== SCREEN 3B: LOCK / OFFLINE VAULT ==================== */}
                {screen === 'lock' && (
                  <div className="flex flex-1 flex-col justify-between overflow-y-auto overscroll-contain px-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-4">
                    <div>
                      <header className="flex h-11 shrink-0 items-center justify-between">
                        <button
                          id="btn-lock-back"
                          type="button"
                          aria-label="Back"
                          onClick={() => setScreen('home')}
                          className="flex h-9 w-9 items-center justify-center rounded-full border border-white/80 bg-white/75 text-[#4a3022] backdrop-blur-md"
                        >
                          <ChevronLeft className="h-4 w-4" />
                        </button>
                        <span className="text-[14px] font-semibold text-[#14100e]">Offline Vault</span>
                        <div className="flex h-9 w-9 items-center justify-end">
                          <RelicLogo className="h-8 w-8" />
                        </div>
                      </header>

                      <div className="mt-5 rounded-[26px] border border-white/85 bg-white/75 p-4 backdrop-blur-xl">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex-1 rounded-[18px] bg-[#faf8f5] p-3 text-center">
                            <div className="text-[10.5px] font-medium text-[#7c6a5e]">Main Wallet</div>
                            <div className="mt-1 inline-flex items-center justify-center gap-1 text-[15px] font-bold tabular-nums text-[#14100e]">
                              <SolSymbol className="h-3.5 w-3.5 text-[#593a29]" />
                              <span>{mainSolText}</span>
                            </div>
                          </div>

                          <svg
                            viewBox="0 0 56 32"
                            fill="none"
                            className={`h-8 w-12 shrink-0 transition-transform duration-300 ${
                              lockTab === 'unlock' ? 'rotate-180' : ''
                            }`}
                            aria-hidden="true"
                          >
                            <defs>
                              <linearGradient id="conduitGrad" x1="4" y1="16" x2="52" y2="16" gradientUnits="userSpaceOnUse">
                                <stop offset="0%" stopColor="#A67C60" />
                                <stop offset="100%" stopColor="#472D1F" />
                              </linearGradient>
                            </defs>
                            <rect x="4" y="13" width="38" height="6" rx="3" fill="url(#conduitGrad)" />
                            <path d="M36 6L50 16L36 26L39.5 16L36 6Z" fill="#593A29" />
                          </svg>

                          <div className="flex-1 rounded-[18px] border border-[#dfd2c3] bg-gradient-to-b from-[#f8f3ec] to-[#efe5d8] p-3 text-center">
                            <div className="text-[10.5px] font-medium text-[#6b5e54]">Offline Vault</div>
                            <div className="mt-1 inline-flex items-center justify-center gap-1 text-[15px] font-bold tabular-nums text-[#472d1f]">
                              <SolSymbol className="h-3.5 w-3.5" />
                              <span>{vaultSolText}</span>
                            </div>
                          </div>
                        </div>

                        <div className="mt-3 grid grid-cols-2 gap-1.5 rounded-[14px] bg-[#f4efe9] p-1">
                          <button
                            id="tab-lock-eth"
                            type="button"
                            onClick={() => setLockTab('lock')}
                            className={`rounded-[11px] py-2 text-[12px] font-semibold transition ${
                              lockTab === 'lock' ? ROCK_BTN : 'text-[#6b5e54]'
                            }`}
                          >
                            Lock Funds
                          </button>
                          <button
                            id="tab-unlock-eth"
                            type="button"
                            onClick={() => setLockTab('unlock')}
                            className={`rounded-[11px] py-2 text-[12px] font-semibold transition ${
                              lockTab === 'unlock' ? ROCK_BTN : 'text-[#6b5e54]'
                            }`}
                          >
                            Move to Main
                          </button>
                        </div>
                      </div>

                      {lockTab === 'lock' ? (
                        <form onSubmit={handleLockOrUnlockSubmit} className="mt-4 space-y-3">
                          <div className="rounded-[24px] border border-white/85 bg-white/75 p-4 backdrop-blur-xl">
                            <label className="block text-[11.5px] font-semibold text-[#6b5e54]">
                              Amount to Lock (SOL)
                              <div className="mt-2 flex items-center gap-2 rounded-[14px] border border-[#e6ded4] bg-white px-3 py-2.5">
                                <SolSymbol className="h-4.5 w-4.5 text-[#593a29]" />
                                <input
                                  id="input-lock-amount"
                                  type="number"
                                  step="any"
                                  min="0.000001"
                                  value={lockAmt}
                                  onChange={(e) => {
                                    usedMaxLockRef.current = false;
                                    setLockAmt(e.target.value);
                                  }}
                                  className="min-w-0 flex-1 bg-transparent text-[18px] font-bold tabular-nums text-[#14100e] outline-none"
                                />
                                {lockAmountUsd && (
                                  <span className="shrink-0 text-[11.5px] font-medium tabular-nums text-[#7c6a5e]">
                                    {lockAmountUsd}
                                  </span>
                                )}
                                <button
                                  type="button"
                                  onClick={() => {
                                    const reserve = hasDurableNonce
                                      ? getDeterministicTxFeeLamports(RELIC_COMPUTE_UNIT_LIMIT)
                                      : DEFAULT_NONCE_RENT_EXEMPT_LAMPORTS + 12_000n;
                                    if (mainSolLamports > reserve) {
                                      usedMaxLockRef.current = true;
                                      setLockAmt(formatAssetAmount(mainSolLamports - reserve, 'SOL'));
                                    } else {
                                      usedMaxLockRef.current = false;
                                      setLockAmt('0');
                                    }
                                  }}
                                  className="rounded-lg bg-[#f3ede6] px-2.5 py-1 text-[11px] font-semibold text-[#593a29]"
                                >
                                  Max
                                </button>
                              </div>
                            </label>
                            <p className="mt-2.5 text-[11.5px] text-[#7c6a5e]">
                              {vaultSolLamports === 0n
                                ? 'First lock requires at least 0.0004 SOL for Solana account rent.'
                                : noncePoolStats.total > 0
                                  ? `Offline Slots: ${noncePoolStats.ready} / ${noncePoolStats.total} ready for back-to-back Relics.`
                                  : 'Auto-provisions a Solana durable slot on first lock.'}
                            </p>
                            {isOnline && (
                              <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-[#efe7dd] pt-2.5">
                                <span className="text-[11px] font-medium text-[#6b5e54]">
                                  Offline Slots: {noncePoolStats.ready} ready
                                </span>
                                <div className="flex items-center gap-1.5">
                                  <button
                                    id="btn-add-slots-5"
                                    type="button"
                                    disabled={slotBatchBusy}
                                    onClick={() => handleCreateNonceSlots(5)}
                                    className="rounded-lg bg-[#f3ede6] px-2.5 py-1 text-[11px] font-semibold text-[#593a29] disabled:opacity-45"
                                  >
                                    +5 Slots
                                  </button>
                                  <button
                                    id="btn-add-slots-20"
                                    type="button"
                                    disabled={slotBatchBusy}
                                    onClick={() => handleCreateNonceSlots(20)}
                                    className="rounded-lg bg-[#f3ede6] px-2.5 py-1 text-[11px] font-semibold text-[#593a29] disabled:opacity-45"
                                  >
                                    +20 Slots
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>

                          <button
                            id="btn-lock-submit"
                            type="submit"
                            disabled={lockBusy || !isOnline}
                            className={`w-full rounded-[18px] py-3.5 text-[14px] font-semibold disabled:opacity-45 ${ROCK_BTN}`}
                          >
                            {lockBusy ? 'Locking...' : 'Lock SOL for Offline'}
                          </button>
                        </form>
                      ) : (
                        <form id="form-unlock-eth" onSubmit={handleLockOrUnlockSubmit} className="mt-4 space-y-3">
                          <div className="rounded-[24px] border border-white/85 bg-white/75 p-4 backdrop-blur-xl">
                            <label className="block text-[11.5px] font-semibold text-[#6b5e54]">
                              Amount to Return (SOL)
                              <div className="mt-2 flex items-center gap-2 rounded-[14px] border border-[#e6ded4] bg-white px-3 py-2.5">
                                <SolSymbol className="h-4.5 w-4.5 text-[#593a29]" />
                                <input
                                  type="number"
                                  step="any"
                                  min="0.000001"
                                  value={unlockAmt}
                                  onChange={(e) => {
                                    usedMaxLockRef.current = false;
                                    setUnlockAmt(e.target.value);
                                  }}
                                  className="min-w-0 flex-1 bg-transparent text-[18px] font-bold tabular-nums text-[#14100e] outline-none"
                                />
                                {lockAmountUsd && (
                                  <span className="shrink-0 text-[11.5px] font-medium tabular-nums text-[#7c6a5e]">
                                    {lockAmountUsd}
                                  </span>
                                )}
                                <button
                                  type="button"
                                  onClick={() => {
                                    usedMaxLockRef.current = true;
                                    setUnlockAmt(
                                      vaultSolLamports > 0n
                                        ? formatAssetAmount(vaultSolLamports, 'SOL')
                                        : '0'
                                    );
                                  }}
                                  className="rounded-lg bg-[#f3ede6] px-2.5 py-1 text-[11px] font-semibold text-[#593a29]"
                                >
                                  Max
                                </button>
                              </div>
                            </label>
                          </div>

                          <button
                            id="btn-lock-submit"
                            type="submit"
                            disabled={lockBusy || !isOnline}
                            className={`w-full rounded-[18px] py-3.5 text-[14px] font-semibold disabled:opacity-45 ${ROCK_BTN}`}
                          >
                            {lockBusy ? 'Moving...' : 'Move SOL to Main Wallet'}
                          </button>
                        </form>
                      )}
                    </div>

                    <div className="pt-3 text-center text-[11px] text-[#7c6a5e]">
                      {isOnline ? `Connected to ${NETWORK_LABEL}` : 'Go online to move funds'}
                    </div>
                  </div>
                )}

                {/* ==================== SCREEN 4: RECEIVE ==================== */}
                {screen === 'receive' && (
                  <div className="flex flex-1 flex-col justify-between overflow-y-auto overscroll-contain px-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-4">
                    <div>
                      <header className="flex h-11 shrink-0 items-center justify-between">
                        <button
                          id="btn-receive-back"
                          type="button"
                          aria-label="Back"
                          onClick={() => setScreen('home')}
                          className="flex h-9 w-9 items-center justify-center rounded-full border border-white/80 bg-white/75 text-[#4a3022] backdrop-blur-md"
                        >
                          <ChevronLeft className="h-4 w-4" />
                        </button>
                        <span className="text-[14px] font-semibold text-[#14100e]">Receive</span>
                        <div className="flex h-9 w-9 items-center justify-end">
                          <RelicLogo className="h-8 w-8" />
                        </div>
                      </header>

                      <div className="mt-6 overflow-hidden rounded-[28px] border border-white/85 bg-white/80 backdrop-blur-xl">
                        <div className="flex items-center justify-between border-b border-[#ede5dc] bg-gradient-to-r from-[#f7efe6] via-[#fbf7f2] to-[#eef2f5] px-5 py-4">
                          <div className="flex items-center gap-2.5">
                            <div className="flex h-9 w-9 items-center justify-center rounded-[12px] border border-white/90 bg-white/85 p-2 text-[#593a29]">
                              <SolSymbol className="h-full w-full" />
                            </div>
                            <div>
                              <div className="text-[13px] font-bold text-[#14100e]">@{username}</div>
                            </div>
                          </div>
                          <span className="rounded-full bg-[#eed8b8] px-2.5 py-0.5 text-[10px] font-semibold text-[#5c3d2c]">
                            Copy &amp; Share
                          </span>
                        </div>

                        <div className="p-5 text-center">
                          <p className="text-[12px] text-[#6b5e54]">
                            Share your username or Solana address to receive SOL Relics or transfers.
                          </p>

                          <div
                            id="receive-full-address"
                            className="mt-4 rounded-[18px] border border-[#e6ded4] bg-[#faf8f5] p-3.5 text-left"
                          >
                            <div className="text-[10.5px] font-semibold uppercase tracking-wider text-[#8d7d71]">
                              Solana Wallet Address
                            </div>
                            <div className="mt-1 break-all font-mono-code text-[12px] leading-relaxed text-[#14100e]">
                              {wallet?.address || ''}
                            </div>
                          </div>

                          <button
                            id="btn-receive-copy-addr"
                            type="button"
                            onClick={async () => {
                              const addr = wallet?.address || '';
                              const ok = await copyTextSafe(addr);
                              if (!ok) {
                                window.prompt('Copy Solana address:', addr);
                                return;
                              }
                              setCopiedAddr(true);
                              setTimeout(() => setCopiedAddr(false), 1400);
                            }}
                            className={`mt-4 inline-flex w-full items-center justify-center gap-2 rounded-[16px] py-3 text-[13px] font-semibold ${ROCK_BTN}`}
                          >
                            {copiedAddr ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                            <span>{copiedAddr ? 'Address Copied' : 'Copy Address'}</span>
                          </button>
                        </div>
                      </div>
                    </div>

                    <div className="pt-3 text-center text-[11px] text-[#7c6a5e]">
                      Supports SOL on {NETWORK_LABEL}
                    </div>
                  </div>
                )}

                {/* ==================== SCREEN 5: RELICS ==================== */}
                {screen === 'relics' && (
                  <div className="flex flex-1 flex-col justify-between overflow-y-auto overscroll-contain px-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-4">
                    <div>
                      <header className="flex h-11 shrink-0 items-center justify-between">
                        <button
                          id="btn-relics-back"
                          type="button"
                          aria-label="Back"
                          onClick={() => {
                            if (activeRelicIndex !== null) {
                              setActiveRelicIndex(null);
                              setCrackStage(0);
                              setRevealedAmountText(null);
                            } else {
                              setScreen('home');
                            }
                          }}
                          className="flex h-9 w-9 items-center justify-center rounded-full border border-white/80 bg-white/75 text-[#4a3022] backdrop-blur-md"
                        >
                          <ChevronLeft className="h-4 w-4" />
                        </button>
                        <span className="text-[14px] font-semibold text-[#14100e]">Relics</span>
                        <div className="flex h-9 w-9 items-center justify-end">
                          <RelicLogo className="h-8 w-8" />
                        </div>
                      </header>

                      {activeRelicIndex !== null && inbox[activeRelicIndex] ? (
                        <div className="mt-6 flex flex-col items-center rounded-[28px] border border-white/85 bg-white/75 px-5 py-8 text-center backdrop-blur-xl">
                          <span className="rounded-full bg-[#eed8b8] px-3.5 py-1 text-[11.5px] font-bold text-[#5c3d2c]">
                            {inbox[activeRelicIndex].relicName}
                          </span>

                          <button
                            id="btn-tap-crack-relic"
                            type="button"
                            disabled={claimingRelic || Boolean(revealedAmountText)}
                            onClick={() => handleTapPendingRelic(activeRelicIndex)}
                            className="my-6 flex flex-col items-center transition-transform active:scale-95 focus:outline-none"
                          >
                            <ObsidianRelicStone
                              amount={Number(
                                formatAssetAmount(
                                  BigInt(inbox[activeRelicIndex].payload.relic.amount),
                                  'SOL'
                                )
                              )}
                              asset="SOL"
                              crackStage={crackStage}
                              shaking={shakingRelic}
                              size="lg"
                            />
                          </button>

                          {!revealedAmountText && (
                            <div className="mb-3 flex w-36 items-center gap-1.5" aria-hidden="true">
                              {[1, 2, 3].map((step) => (
                                <span
                                  key={step}
                                  className={`h-1.5 flex-1 rounded-full transition-all duration-300 ${
                                    crackStage >= step ? 'bg-[#593a29]' : 'bg-[#e6ded4]'
                                  }`}
                                />
                              ))}
                            </div>
                          )}

                          {revealedAmountText ? (
                            <div className="mt-2">
                              <div className="text-[12px] font-medium text-[#7c6a5e]">
                                Amount Received
                              </div>
                              <div
                                id="relic-revealed-amount"
                                className="mt-1 inline-flex items-center gap-1.5 text-[2.2rem] font-bold tabular-nums text-[#14100e]"
                              >
                                <SolSymbol className="h-6 w-6 text-[#593a29]" />
                                <span>{revealedAmountText}</span>
                                <span className="text-[1rem] font-semibold text-[#7c6a5e]">SOL</span>
                              </div>
                            </div>
                          ) : (
                            <div>
                              <h3 className="text-[1rem] font-bold text-[#14100e]">
                                {claimingRelic
                                  ? 'Opening Relic...'
                                  : crackStage === 0
                                    ? 'Tap the Relic to crack it open'
                                    : crackStage === 1
                                      ? 'Keep tapping...'
                                      : 'One final tap to claim!'}
                              </h3>
                              <p className="mt-1 text-[12px] text-[#7c6a5e]">
                                Tap {3 - crackStage} more {3 - crackStage === 1 ? 'time' : 'times'}
                              </p>
                            </div>
                          )}
                        </div>
                      ) : pendingRelics.length === 0 ? (
                        <div className="mt-8 rounded-[26px] border border-white/85 bg-white/75 px-6 py-10 text-center backdrop-blur-xl">
                          <div className="mx-auto mb-3 flex justify-center opacity-75">
                            <ObsidianRelicStone amount={0} asset="SOL" size="md" />
                          </div>
                          <h3 className="text-[15px] font-bold text-[#14100e]">No pending Relics</h3>
                          <p className="mt-1.5 text-[12.5px] text-[#7c6a5e]">
                            When someone sends a SOL Relic to @{username}, it appears here ready to crack open.
                          </p>
                        </div>
                      ) : (
                        <div className="mt-5 space-y-2.5">
                          <p className="px-1 text-[12px] font-medium text-[#6b5e54]">
                            Tap any pending Relic below to crack it open and claim.
                          </p>
                          {inbox.map((entry, idx) => {
                            if (entry.status !== 'pending') return null;
                            const amtNum = Number(formatAssetAmount(BigInt(entry.payload.relic.amount), 'SOL'));
                            return (
                              <button
                                key={entry.id || idx}
                                type="button"
                                onClick={() => {
                                  setActiveRelicIndex(idx);
                                  setCrackStage(0);
                                  setRevealedAmountText(null);
                                }}
                                className="flex w-full items-center justify-between rounded-[22px] border border-white/85 bg-white/80 px-4 py-3 text-left backdrop-blur-md transition active:scale-[0.99]"
                              >
                                <div className="flex items-center gap-3">
                                  <ObsidianRelicStone amount={amtNum} asset="SOL" size="sm" />
                                  <div>
                                    <div className="text-[14px] font-bold text-[#14100e]">
                                      {entry.relicName}
                                    </div>
                                    <div className="text-[11px] text-[#7c6a5e]">
                                      {entry.nonceSpent ? 'Nonce spent · Unavailable' : 'Tap to crack & reveal'}
                                    </div>
                                  </div>
                                </div>
                                <span
                                  className={`rounded-full px-3 py-1 text-[11px] font-semibold ${
                                    entry.nonceSpent
                                      ? 'bg-[#f4e8e6] text-[#9b3d2e]'
                                      : 'bg-[#eed8b8] text-[#5c3d2c]'
                                  }`}
                                >
                                  {entry.nonceSpent ? 'Unavailable' : 'Open'}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* ==================== NOTIFICATIONS SHEET ==================== */}
                {showNotificationsSheet && (
                  <div className="absolute inset-0 z-30 flex items-end bg-[#14100e]/25 backdrop-blur-[6px]">
                    <div className="max-h-[82dvh] w-full overflow-y-auto rounded-t-[28px] border-t border-white/90 bg-white p-5 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <RelicBellSolidIcon className="h-4.5 w-4.5" />
                          <h3 className="text-[16px] font-bold">Notifications</h3>
                        </div>
                        <div className="flex items-center gap-2">
                          {notifications.length > 0 && (
                            <button
                              id="btn-clear-notifications"
                              type="button"
                              onClick={() => setNotifications(clearNotifications())}
                              className="inline-flex items-center gap-1 rounded-full bg-[#faf8f5] px-2.5 py-1 text-[11px] font-semibold text-[#7c6a5e]"
                            >
                              <Trash2 className="h-3 w-3" />
                              Clear
                            </button>
                          )}
                          <button
                            id="btn-close-notifications"
                            type="button"
                            onClick={() => setShowNotificationsSheet(false)}
                            className="flex h-8 w-8 items-center justify-center rounded-full bg-[#faf8f5]"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        </div>
                      </div>

                      <div className="mt-4 space-y-2">
                        {notifications.length === 0 ? (
                          <div className="rounded-[18px] border border-[#f0e9df] bg-[#faf8f5] p-6 text-center">
                            <div className="mx-auto mb-2.5 flex h-11 w-11 items-center justify-center rounded-[14px] border border-[#e6ded4] bg-[#f8f5f1]">
                              <RelicBellSolidIcon className="h-5 w-5" />
                            </div>
                            <p className="text-[12.5px] font-medium text-[#52463e]">
                              No activity alerts yet
                            </p>
                            <p className="mt-1 text-[11.5px] text-[#7c6a5e]">
                              Alerts for received SOL, Relics, and Vault moves appear here.
                            </p>
                          </div>
                        ) : (
                          notifications.map((item) => (
                            <div
                              key={item.id}
                              className="flex items-start gap-3 rounded-[16px] border border-[#efe9e2] bg-[#faf9f7] p-3"
                            >
                              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[12px] border border-[#e6ded4] bg-[#f8f5f1]">
                                {item.kind === 'received' ? (
                                  <ActivityReceivedStoneIcon className="h-5 w-5" />
                                ) : item.kind === 'sent' ? (
                                  <ActivitySentStoneIcon className="h-5 w-5" />
                                ) : (
                                  <ActivityVaultStoneIcon className="h-5 w-5" />
                                )}
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="truncate text-[13px] font-semibold text-[#14100e]">
                                    {item.title}
                                  </span>
                                  <span className="shrink-0 text-[10.5px] text-[#7c6a5e]">
                                    {formatShortTime(item.time)}
                                  </span>
                                </div>
                                <p className="mt-0.5 text-[11.5px] leading-snug text-[#6b5e54]">
                                  {item.detail}
                                </p>
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {/* ==================== SETTINGS SHEET ==================== */}
                {showSettingsSheet && wallet && (
                  <div className="absolute inset-0 z-30 flex items-end bg-[#14100e]/25 backdrop-blur-[6px]">
                    <div className="max-h-[88dvh] w-full overflow-y-auto rounded-t-[28px] border-t border-white/90 bg-white p-5 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          {settingsTab !== 'menu' ? (
                            <button
                              id="btn-settings-back"
                              type="button"
                              onClick={() => {
                                setSettingsTab('menu');
                                setSettingsBioBusy(false);
                                setSettingsSecretUnlocked(false);
                                setCopiedSecret(false);
                              }}
                              className="flex h-8 w-8 items-center justify-center rounded-full bg-[#faf8f5] text-[#4a3022]"
                            >
                              <ArrowLeft className="h-4 w-4" />
                            </button>
                          ) : (
                            <RelicGearIcon className="h-4.5 w-4.5" />
                          )}
                          <h3 className="text-[16px] font-bold">
                            {settingsTab === 'menu'
                              ? 'Settings'
                              : settingsTab === 'phrase'
                                ? 'Recovery Phrase'
                                : settingsTab === 'privateKey'
                                  ? 'Private Key'
                                  : 'Switch Wallet'}
                          </h3>
                        </div>

                        <button
                          id="btn-close-settings"
                          type="button"
                          onClick={() => {
                            setShowSettingsSheet(false);
                            resetSettingsModalState();
                          }}
                          className="flex h-8 w-8 items-center justify-center rounded-full bg-[#faf8f5]"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>

                      {settingsTab === 'menu' && (
                        <div className="mt-4 space-y-2">
                          <div className="flex items-center justify-between rounded-[16px] bg-[#faf8f5] px-3.5 py-3">
                            <div>
                              <div className="text-[12px] font-bold text-[#593a29]">@{username}</div>
                              <div className="mt-0.5 font-mono-code text-[12px] font-semibold text-[#14100e]">
                                {shortAddr(wallet.address)}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={async () => {
                                const ok = await copyTextSafe(wallet.address);
                                if (!ok) {
                                  window.prompt('Copy Solana address:', wallet.address);
                                  return;
                                }
                                setCopiedAddr(true);
                                setTimeout(() => setCopiedAddr(false), 1200);
                              }}
                              className="inline-flex items-center gap-1 rounded-full border border-[#e6ded4] bg-white px-3 py-1.5 text-[11px] font-semibold text-[#593a29]"
                            >
                              {copiedAddr ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                              {copiedAddr ? 'Copied' : 'Copy'}
                            </button>
                          </div>

                          <button
                            id="btn-settings-phrase"
                            type="button"
                            onClick={() => {
                              setSettingsBioBusy(false);
                              setSettingsSecretUnlocked(false);
                              setSettingsTab('phrase');
                            }}
                            className="flex w-full items-center justify-between rounded-[16px] border border-[#f0e9df] bg-[#faf8f5] px-3.5 py-3 text-left"
                          >
                            <div className="flex items-center gap-3">
                              <div className="flex h-9 w-9 items-center justify-center rounded-[12px] border border-[#e6ded4] bg-white">
                                <RelicShieldSolidIcon className="h-4.5 w-4.5" />
                              </div>
                              <div>
                                <div className="text-[13px] font-semibold text-[#14100e]">
                                  Show Recovery Phrase
                                </div>
                                <div className="text-[11px] text-[#7c6a5e]">
                                  View 12-word phrase with fingerprint
                                </div>
                              </div>
                            </div>
                            <ChevronRight className="h-4 w-4 text-[#9a887a]" />
                          </button>

                          <button
                            id="btn-settings-private-key"
                            type="button"
                            onClick={() => {
                              setSettingsBioBusy(false);
                              setSettingsSecretUnlocked(false);
                              setSettingsTab('privateKey');
                            }}
                            className="flex w-full items-center justify-between rounded-[16px] border border-[#f0e9df] bg-[#faf8f5] px-3.5 py-3 text-left"
                          >
                            <div className="flex items-center gap-3">
                              <div className="flex h-9 w-9 items-center justify-center rounded-[12px] border border-[#e6ded4] bg-white">
                                <RelicKeySolidIcon className="h-4.5 w-4.5" />
                              </div>
                              <div>
                                <div className="text-[13px] font-semibold text-[#14100e]">
                                  Export Private Key
                                </div>
                                <div className="text-[11px] text-[#7c6a5e]">
                                  Reveal Solana Base58 key with fingerprint
                                </div>
                              </div>
                            </div>
                            <ChevronRight className="h-4 w-4 text-[#9a887a]" />
                          </button>

                          <div className="flex w-full items-center justify-between rounded-[16px] border border-[#f0e9df] bg-[#faf8f5] px-3.5 py-3 text-left">
                            <div className="flex items-center gap-3">
                              <div className="flex h-9 w-9 items-center justify-center rounded-[12px] border border-[#e6ded4] bg-white text-[#593a29]">
                                <RelicFingerprintIcon className="h-4.5 w-4.5" />
                              </div>
                              <div>
                                <div className="text-[13px] font-semibold text-[#14100e]">
                                  Fingerprint Security
                                </div>
                                <div className="text-[11px] text-[#7c6a5e]">
                                  Required to unlock and sign transactions
                                </div>
                              </div>
                            </div>
                            <span className="rounded-full bg-[#eed8b8] px-2.5 py-0.5 text-[10.5px] font-semibold text-[#593a29]">
                              {biometricReady ? 'Active' : 'Setup'}
                            </span>
                          </div>

                          <div className="grid grid-cols-2 gap-2 pt-2">
                            <button
                              id="btn-settings-lock"
                              type="button"
                              onClick={handleLockWallet}
                              className={`rounded-[14px] py-2.5 text-[12.5px] font-semibold ${ROCK_BTN}`}
                            >
                              Lock Wallet
                            </button>
                            <button
                              id="btn-settings-reset"
                              type="button"
                              onClick={() => setSettingsTab('reset')}
                              className="rounded-[14px] border border-[#e6ded4] bg-white py-2.5 text-[12.5px] font-semibold text-[#a33b2e]"
                            >
                              Switch Wallet
                            </button>
                          </div>
                        </div>
                      )}

                      {(settingsTab === 'phrase' || settingsTab === 'privateKey') && (
                        <div className="mt-4">
                          {!settingsSecretUnlocked ? (
                            <div className="space-y-3 rounded-[18px] bg-[#faf8f5] p-4 text-center">
                              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-[16px] border border-[#e6ded4] bg-white text-[#593a29]">
                                <RelicFingerprintIcon className="h-6 w-6" />
                              </div>
                              <p className="text-[12.5px] text-[#6b5e54]">
                                Scan your fingerprint to view your{' '}
                                {settingsTab === 'phrase' ? '12-word recovery phrase' : 'Solana private key'}.
                              </p>
                              <button
                                id="btn-settings-confirm-bio"
                                type="button"
                                disabled={settingsBioBusy}
                                onClick={async () => {
                                  setSettingsBioBusy(true);
                                  try {
                                    const ok = await verifyWalletBiometric();
                                    if (ok) {
                                      setSettingsSecretUnlocked(true);
                                    } else {
                                      showError('Fingerprint did not match.');
                                    }
                                  } catch (err) {
                                    showError(err);
                                  } finally {
                                    setSettingsBioBusy(false);
                                  }
                                }}
                                className={`w-full rounded-[14px] py-2.5 text-[13px] font-semibold disabled:opacity-50 ${ROCK_BTN}`}
                              >
                                {settingsBioBusy ? 'Scanning...' : 'Verify Fingerprint'}
                              </button>
                            </div>
                          ) : settingsTab === 'phrase' ? (
                            <div className="space-y-3">
                              {wallet.mnemonic ? (
                                <>
                                  <div className="grid grid-cols-3 gap-1.5 rounded-[18px] bg-[#faf8f5] p-3">
                                    {wallet.mnemonic.split(' ').map((w, i) => (
                                      <div
                                        key={i}
                                        className="flex items-center gap-1 rounded-lg border border-[#e6ded4] bg-white px-2 py-1.5"
                                      >
                                        <span className="text-[10px] text-[#8d7d71]">{i + 1}.</span>
                                        <span className="font-mono-code text-[11px] font-semibold text-[#14100e]">
                                          {w}
                                        </span>
                                      </div>
                                    ))}
                                  </div>
                                  <button
                                    id="btn-settings-copy-phrase"
                                    type="button"
                                    onClick={async () => {
                                      const ok = await copyTextSafe(wallet.mnemonic || '');
                                      if (!ok) {
                                        window.prompt('Copy 12-word phrase:', wallet.mnemonic || '');
                                        return;
                                      }
                                      setCopiedSecret(true);
                                      setTimeout(() => setCopiedSecret(false), 1500);
                                    }}
                                    className="flex w-full items-center justify-center gap-2 rounded-[14px] border border-[#e6ded4] bg-[#faf8f5] py-2.5 text-[12.5px] font-semibold text-[#4a3022]"
                                  >
                                    <Copy className="h-3.5 w-3.5" />
                                    {copiedSecret ? 'Copied Phrase' : 'Copy 12-Word Phrase'}
                                  </button>
                                </>
                              ) : (
                                <p className="rounded-[16px] bg-[#faf8f5] p-4 text-[12.5px] text-[#6b5e54]">
                                  This wallet was imported using a single private key, so no 12-word phrase exists on this device. Export your private key instead.
                                </p>
                              )}
                            </div>
                          ) : (
                            <div className="space-y-3">
                              <div className="rounded-[16px] border border-[#e6ded4] bg-[#faf8f5] p-3.5">
                                <div className="text-[11px] font-semibold text-[#7c6a5e]">
                                  Solana Base58 Private Key (Main Wallet)
                                </div>
                                <div
                                  id="settings-revealed-pk"
                                  className="mt-1.5 break-all font-mono-code text-[11.5px] text-[#14100e]"
                                >
                                  {wallet.secretKeyBase58}
                                </div>
                              </div>
                              <button
                                id="btn-settings-copy-pk"
                                type="button"
                                onClick={async () => {
                                  const ok = await copyTextSafe(wallet.secretKeyBase58);
                                  if (!ok) {
                                    window.prompt('Copy Solana private key:', wallet.secretKeyBase58);
                                    return;
                                  }
                                  setCopiedSecret(true);
                                  setTimeout(() => setCopiedSecret(false), 1500);
                                }}
                                className="flex w-full items-center justify-center gap-2 rounded-[14px] border border-[#e6ded4] bg-[#faf8f5] py-2.5 text-[12.5px] font-semibold text-[#4a3022]"
                              >
                                <Copy className="h-3.5 w-3.5" />
                                {copiedSecret ? 'Copied Private Key' : 'Copy Private Key'}
                              </button>
                            </div>
                          )}
                        </div>
                      )}

                      {settingsTab === 'reset' && (
                        <div className="mt-4 space-y-3 rounded-[18px] bg-[#faf8f5] p-4">
                          <p className="text-[12.5px] leading-relaxed text-[#52463e]">
                            Make sure you have saved your 12-word phrase or Solana private key before switching wallets on this phone.
                          </p>
                          <div className="grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              onClick={() => setSettingsTab('menu')}
                              className="rounded-[14px] border border-[#e6ded4] bg-white py-2.5 text-[12.5px] font-semibold"
                            >
                              Cancel
                            </button>
                            <button
                              id="btn-confirm-reset-wallet"
                              type="button"
                              onClick={handleResetWalletConfirm}
                              className="rounded-[14px] bg-[#a33b2e] py-2.5 text-[12.5px] font-semibold text-white"
                            >
                              Confirm Switch
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </>
            )}
          </main>
        </>
      )}
    </div>
  );
}
