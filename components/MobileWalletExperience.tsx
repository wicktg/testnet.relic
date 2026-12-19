'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Eye,
  EyeOff,
  Trash2,
  X,
} from 'lucide-react';
import {
  ASSOCIATED_TOKEN_PROGRAM_ID,
  TOKEN_PROGRAM_ID,
  createAssociatedTokenAccountIdempotentInstruction,
  createTransferCheckedInstruction,
  getAssociatedTokenAddressSync,
} from '@solana/spl-token';
import {
  LAMPORTS_PER_SOL,
  PublicKey,
  SystemProgram,
  Transaction,
} from '@solana/web3.js';
import {
  type RelicAsset,
  SOLANA_CLUSTER,
  SOLANA_RPC_URL,
  USDC_MINT_DEVNET,
  createVaultDurableNonceAccount,
  fetchDurableNonceState,
  fetchSolanaWalletBalances,
  formatAssetAmount,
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
  type SentEntry,
  type SolanaRelicPayload,
  type WalletNotification,
  type WalletRecord,
  addNotification,
  clearNotifications,
  flushRelicOutbox,
  getBalanceHistory,
  getCachedBalances,
  getInbox,
  getNotifications,
  getSavedUsername,
  getSavedWallet,
  getSentRelics,
  getVaultNonceCache,
  hasWalletSetup,
  hydrateLocalDatabase,
  lockWalletSession,
  lookupRecipientUsername,
  markAllNotificationsRead,
  markServerRelicClaimed,
  normalizeUsername,
  recordBalancePoint,
  resetAllWalletData,
  saveAndRegisterUsername,
  saveCachedBalances,
  saveInbox,
  saveSentRelic,
  saveVaultNonceCache,
  setWalletPassword,
  syncIncomingRelicsFromServer,
  syncRelicSendAndOutbox,
  validatePassword,
  verifyWalletPassword,
} from '@/lib/wallet-storage';
import { copyTextSafe } from '@/lib/clipboard';
import { formatShortError } from '@/lib/error-toast';
import { type CenterModalState, CenterTxModal } from './CenterTxModal';
import { ObsidianRelicStone } from './ObsidianRelicStone';
import {
  ActivityReceivedStoneIcon,
  ActivitySentStoneIcon,
  ActivityVaultStoneIcon,
  AssetSymbol,
  RelicBellSolidIcon,
  RelicCrystalNavIcon,
  RelicGearIcon,
  RelicKeySolidIcon,
  RelicLockIcon,
  RelicNetworkStoneIcon,
  RelicPasscodeSolidIcon,
  RelicPendingBadgeIcon,
  RelicReceiveIcon,
  RelicSendIcon,
  RelicShieldSolidIcon,
  RelicUnlockIcon,
  UsernameVerifiedTick,
} from './RelicBrandIcons';
import { RelicLogo } from './RelicLogo';
import { TopErrorToast } from './TopErrorToast';
import { WalletOnboardingWizard } from './WalletOnboardingWizard';

type WalletScreen = 'home' | 'balance' | 'send' | 'lock' | 'receive' | 'relics';

const ROCK_BTN =
  'bg-gradient-to-b from-[#6e4b37] via-[#593a29] to-[#472d1f] text-[#faf8f5] border border-[#8a644d]/40 transition active:scale-[0.985]';

function buildCurvePath(values: number[], width: number, height: number, padY = 12): string {
  const safe = values.length >= 2 ? values : [0, ...values, values[0] ?? 0];
  const minVal = Math.min(...safe);
  const maxVal = Math.max(...safe);
  const span = maxVal - minVal;
  const usableH = Math.max(8, height - padY * 2);

  const pts = safe.map((val, i) => {
    const x = (i / Math.max(1, safe.length - 1)) * width;
    const norm = span > 1e-9 ? (val - minVal) / span : 0.5;
    const y = height - padY - norm * usableH;
    return { x, y };
  });

  let d = `M${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
  for (let i = 1; i < pts.length; i++) {
    const prev = pts[i - 1];
    const curr = pts[i];
    const cx = ((prev.x + curr.x) / 2).toFixed(1);
    d += ` C${cx} ${prev.y.toFixed(1)}, ${cx} ${curr.y.toFixed(1)}, ${curr.x.toFixed(1)} ${curr.y.toFixed(1)}`;
  }
  return d;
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

function formatAssetDisplay(baseUnits: bigint, asset: RelicAsset): string {
  if (baseUnits <= 0n) return asset === 'USDC' ? '0.00' : '0.000';
  const num = Number(formatAssetAmount(baseUnits, asset));
  if (asset === 'USDC') {
    return num.toFixed(2);
  }
  if (num < 0.0001) return '<0.0001';
  const fixed4 = num.toFixed(4);
  return fixed4.endsWith('0') ? num.toFixed(3) : fixed4;
}

export function MobileWalletExperience() {
  const [mounted, setMounted] = useState(false);
  const [isMobileView, setIsMobileView] = useState(false);
  const [unlocked, setUnlocked] = useState(false);
  const [wallet, setWallet] = useState<WalletRecord | null>(null);
  const [username, setUsername] = useState<string | null>(null);
  const [promptUsername, setPromptUsername] = useState('');
  const [usernameBusy, setUsernameBusy] = useState(false);

  const [isOnline, setIsOnline] = useState(true);
  const [swStatus, setSwStatus] = useState('Offline Ready');
  const [screen, setScreen] = useState<WalletScreen>('home');
  const [activeAsset, setActiveAsset] = useState<RelicAsset>('SOL');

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

  // Center Rabby-Style Modal
  const [txModal, setTxModal] = useState<CenterModalState | null>(null);

  // Sheets
  const [showNotificationsSheet, setShowNotificationsSheet] = useState(false);
  const [showSettingsSheet, setShowSettingsSheet] = useState(false);
  const [copiedAddr, setCopiedAddr] = useState(false);
  const [mobileUrl, setMobileUrl] = useState('');
  const [copiedUrl, setCopiedUrl] = useState(false);

  // Settings Modal Sub-views
  const [settingsTab, setSettingsTab] = useState<
    'menu' | 'phrase' | 'privateKey' | 'password' | 'network' | 'reset'
  >('menu');
  const [settingsPw, setSettingsPw] = useState('');
  const [settingsSecretUnlocked, setSettingsSecretUnlocked] = useState(false);
  const [copiedSecret, setCopiedSecret] = useState(false);
  const [curPw, setCurPw] = useState('');
  const [nextPw, setNextPw] = useState('');
  const [nextPwConfirm, setNextPwConfirm] = useState('');
  const [showChangePw, setShowChangePw] = useState(false);
  const [pwChangeOk, setPwChangeOk] = useState(false);
  const [airdropBusy, setAirdropBusy] = useState(false);

  // Lock / Vault Flows
  const [lockTab, setLockTab] = useState<'lock' | 'unlock'>('lock');
  const [lockAsset, setLockAsset] = useState<RelicAsset>('SOL');
  const [lockAmt, setLockAmt] = useState('0.05');
  const [unlockAmt, setUnlockAmt] = useState('0.05');
  const [lockBusy, setLockBusy] = useState(false);

  // Notifications
  const [notifications, setNotifications] = useState<WalletNotification[]>([]);

  // Send Screen
  const [sendAsset, setSendAsset] = useState<RelicAsset>('SOL');
  const [amountInput, setAmountInput] = useState('0.000');
  const [amountPristine, setAmountPristine] = useState(true);
  const [recipientInput, setRecipientInput] = useState('');
  const [resolvedRecipient, setResolvedRecipient] = useState<{
    username?: string;
    address?: string;
    verified: boolean;
  }>({ verified: false });
  const [sendBusy, setSendBusy] = useState(false);
  const [swipeProgress, setSwipeProgress] = useState(0);
  const swipeStartX = useRef<number | null>(null);

  // Relics Interactive Claim Screen
  const [activeRelicIndex, setActiveRelicIndex] = useState<number | null>(null);
  const [crackStage, setCrackStage] = useState<0 | 1 | 2 | 3>(0);
  const [shakingRelic, setShakingRelic] = useState(false);
  const [revealedAmountText, setRevealedAmountText] = useState<string | null>(null);
  const [revealedAsset, setRevealedAsset] = useState<RelicAsset>('SOL');
  const [claimingRelic, setClaimingRelic] = useState(false);

  // Data & Balances
  const [sentList, setSentList] = useState<SentEntry[]>([]);
  const [inbox, setInbox] = useState<InboxEntry[]>([]);
  const [balanceHistory, setBalanceHistory] = useState<BalanceHistoryPoint[]>([]);

  const [mainSolLamports, setMainSolLamports] = useState<bigint>(0n);
  const [mainUsdcUnits, setMainUsdcUnits] = useState<bigint>(0n);
  const [vaultSolLamports, setVaultSolLamports] = useState<bigint>(0n);
  const [vaultUsdcUnits, setVaultUsdcUnits] = useState<bigint>(0n);
  const [hasLoadedBalances, setHasLoadedBalances] = useState(false);
  const [hasDurableNonce, setHasDurableNonce] = useState(false);
  const [dbEngine, setDbEngine] = useState<'IndexedDB' | 'Local Cache'>('IndexedDB');
  const [cloudMode, setCloudMode] = useState<'redis' | 'local-file' | 'ephemeral' | null>(null);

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

    const loadCachedState = () => {
      if (hasWalletSetup()) {
        const saved = getSavedWallet();
        if (saved) {
          setWallet(saved);
          setUnlocked(true);
          setUsername(getSavedUsername());
          setSentList(getSentRelics());
          setInbox(getInbox());
          setNotifications(getNotifications());
          setBalanceHistory(getBalanceHistory());
          setHasDurableNonce(Boolean(getVaultNonceCache()?.durableNonceValue));
          const cachedBal = getCachedBalances();
          if (cachedBal) {
            setMainSolLamports(cachedBal.mainSolLamports);
            setMainUsdcUnits(cachedBal.mainUsdcUnits);
            setVaultSolLamports(cachedBal.vaultSolLamports);
            setVaultUsdcUnits(cachedBal.vaultUsdcUnits);
            setHasLoadedBalances(true);
          }
        }
      }
    };

    loadCachedState();
    hydrateLocalDatabase().then((dbInfo) => {
      setDbEngine(dbInfo.engine);
      loadCachedState();
    });

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.getRegistration().then((reg) => {
        if (reg) setSwStatus('Offline Ready');
      });
    }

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
    syncIncomingRelicsFromServer(wallet.address).then(
      ({ inbox: updatedInbox, newlyArrived, storageMode }) => {
        setInbox(updatedInbox);
        if (storageMode) setCloudMode(storageMode);
        for (const item of newlyArrived) {
          const amtText = formatAssetDisplay(BigInt(item.payload.relic.amount), item.asset);
          setNotifications(
            addNotification({
              kind: 'received',
              title: 'New Relic waiting',
              detail: `${amtText} ${item.asset} ready to open.`,
            })
          );
        }
      }
    );

    try {
      const conn = getSolanaConnection(SOLANA_RPC_URL);
      const [mainBal, vaultBal] = await Promise.all([
        fetchSolanaWalletBalances(conn, wallet.address),
        fetchSolanaWalletBalances(conn, wallet.vaultAddress),
      ]);

      const nonceCache = getVaultNonceCache();
      if (nonceCache?.nonceAccountAddress) {
        const latestNonce = await fetchDurableNonceState(conn, nonceCache.nonceAccountAddress);
        if (latestNonce?.nonce) {
          saveVaultNonceCache({
            nonceAccountAddress: nonceCache.nonceAccountAddress,
            durableNonceValue: latestNonce.nonce,
            updatedAt: Date.now(),
          });
          setHasDurableNonce(true);
        }
      }

      const prevCached = getCachedBalances();
      if (prevCached) {
        const incSol =
          mainBal.solLamports +
          vaultBal.solLamports -
          (prevCached.mainSolLamports + prevCached.vaultSolLamports);
        const incUsdc =
          mainBal.usdcBaseUnits +
          vaultBal.usdcBaseUnits -
          (prevCached.mainUsdcUnits + prevCached.vaultUsdcUnits);

        if (incSol > 10_000n) {
          setNotifications(
            addNotification({
              kind: 'received',
              title: `Received +${formatAssetDisplay(incSol, 'SOL')} SOL`,
              detail: 'Funds arrived on Solana Devnet.',
            })
          );
        }
        if (incUsdc > 1_000n) {
          setNotifications(
            addNotification({
              kind: 'received',
              title: `Received +${formatAssetDisplay(incUsdc, 'USDC')} USDC`,
              detail: 'USDC arrived on Solana Devnet.',
            })
          );
        }
      }

      setMainSolLamports(mainBal.solLamports);
      setMainUsdcUnits(mainBal.usdcBaseUnits);
      setVaultSolLamports(vaultBal.solLamports);
      setVaultUsdcUnits(vaultBal.usdcBaseUnits);
      setHasLoadedBalances(true);

      saveCachedBalances({
        mainSolLamports: mainBal.solLamports,
        mainUsdcUnits: mainBal.usdcBaseUnits,
        vaultSolLamports: vaultBal.solLamports,
        vaultUsdcUnits: vaultBal.usdcBaseUnits,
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
    }, 6000);
    return () => clearInterval(timer);
  }, [unlocked, screen, isOnline, refreshLiveState]);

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
    setUsername(getSavedUsername());
    setSentList(getSentRelics());
    setInbox(getInbox());
    setBalanceHistory(getBalanceHistory());
    setHasDurableNonce(Boolean(getVaultNonceCache()?.durableNonceValue));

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

  const resetSettingsModalState = () => {
    setSettingsTab('menu');
    setSettingsPw('');
    setSettingsSecretUnlocked(false);
    setCopiedSecret(false);
    setCurPw('');
    setNextPw('');
    setNextPwConfirm('');
    setPwChangeOk(false);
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
    setInbox([]);
    setNotifications([]);
    setUnlocked(false);
    setShowSettingsSheet(false);
    resetSettingsModalState();
  };

  const handleKeypadPress = (key: string) => {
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
    const srcUnits = !isOnline
      ? sendAsset === 'USDC'
        ? vaultUsdcUnits
        : vaultSolLamports
      : sendAsset === 'USDC'
        ? mainUsdcUnits
        : mainSolLamports;
    if (srcUnits > 0n) {
      setAmountInput(formatAssetAmount(srcUnits, sendAsset));
    } else {
      setAmountInput(sendAsset === 'USDC' ? '0.00' : '0.000');
    }
  };

  const handleSendSubmit = async () => {
    if (!wallet || sendBusy) return;

    const rawDest = recipientInput.trim();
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
      parsedUnits = parseAssetAmount(amountInput || '0', sendAsset);
    } catch (err) {
      showError(err);
      return;
    }
    if (parsedUnits <= 0n) {
      showError('Enter an amount greater than zero.');
      return;
    }

    const numAmount = Number(formatAssetAmount(parsedUnits, sendAsset));
    const autoOfflineRelic = !isOnline;

    if (autoOfflineRelic) {
      setSendBusy(true);
      try {
        const expiry = BigInt(Math.floor(Date.now() / 1000) + 86400);
        const nonceCache = getVaultNonceCache();
        const payload = (await signRelicOffline({
          mainAddress: wallet.address,
          vaultSecretKeyBase58: wallet.vaultSecretKeyBase58,
          receiver: targetAddr,
          asset: sendAsset,
          amountBaseUnits: parsedUnits,
          nonce: BigInt(Date.now()),
          expiry,
          durableNonceAccount: nonceCache?.nonceAccountAddress || null,
          durableNonceValue: nonceCache?.durableNonceValue || null,
        })) as SolanaRelicPayload;

        const saved = saveSentRelic(payload, {
          receiverUsername: resolvedRecipient.username,
        });
        setSentList(getSentRelics());
        void syncRelicSendAndOutbox(saved);

        const curTotSol = Number(mainSolLamports + vaultSolLamports) / 1e9;
        const curValSol = Number(vaultSolLamports) / 1e9;
        const curTotUsdc = Number(mainUsdcUnits + vaultUsdcUnits) / 1e6;
        const curValUsdc = Number(vaultUsdcUnits) / 1e6;
        setBalanceHistory(
          recordBalancePoint(
            sendAsset === 'SOL' ? Math.max(0, curTotSol - numAmount) : curTotSol,
            sendAsset === 'SOL' ? Math.max(0, curValSol - numAmount) : curValSol,
            sendAsset === 'USDC' ? Math.max(0, curTotUsdc - numAmount) : curTotUsdc,
            sendAsset === 'USDC' ? Math.max(0, curValUsdc - numAmount) : curValUsdc
          )
        );

        setNotifications(
          addNotification({
            kind: 'sent',
            title: `${saved.relicName} sent`,
            detail: `${amountInput} ${sendAsset} sent to ${targetLabel}.`,
          })
        );

        setTxModal({
          status: 'success',
          kind: 'relic',
          title: 'Relic Sent',
          asset: sendAsset,
          relicName: saved.relicName,
          amountText: amountInput,
          amountNum: numAmount,
          recipientLabel: targetLabel,
          subtitle: 'Saved offline and will sync online.',
        });
      } catch (err) {
        showError(err);
      } finally {
        setSendBusy(false);
      }
      return;
    }

    setSendBusy(true);
    setTxModal({
      status: 'pending',
      kind: 'send',
      title: `Sending ${sendAsset}`,
      asset: sendAsset,
      amountText: amountInput,
      recipientLabel: targetLabel,
      subtitle: 'Confirming on Solana Devnet...',
    });

    try {
      const conn = getSolanaConnection(SOLANA_RPC_URL);
      const destPub = new PublicKey(targetAddr);
      const tx = new Transaction();

      if (sendAsset === 'SOL') {
        tx.add(
          SystemProgram.transfer({
            fromPubkey: wallet.mainKeypair.publicKey,
            toPubkey: destPub,
            lamports: Number(parsedUnits),
          })
        );
      } else {
        const mint = new PublicKey(USDC_MINT_DEVNET);
        const srcAta = getAssociatedTokenAddressSync(
          mint,
          wallet.mainKeypair.publicKey,
          false,
          TOKEN_PROGRAM_ID,
          ASSOCIATED_TOKEN_PROGRAM_ID
        );
        const dstAta = getAssociatedTokenAddressSync(
          mint,
          destPub,
          false,
          TOKEN_PROGRAM_ID,
          ASSOCIATED_TOKEN_PROGRAM_ID
        );
        tx.add(
          createAssociatedTokenAccountIdempotentInstruction(
            wallet.mainKeypair.publicKey,
            dstAta,
            destPub,
            mint,
            TOKEN_PROGRAM_ID,
            ASSOCIATED_TOKEN_PROGRAM_ID
          ),
          createTransferCheckedInstruction(
            srcAta,
            mint,
            dstAta,
            wallet.mainKeypair.publicKey,
            parsedUnits,
            6,
            [],
            TOKEN_PROGRAM_ID
          )
        );
      }

      const latest = await conn.getLatestBlockhash('confirmed');
      tx.recentBlockhash = latest.blockhash;
      tx.feePayer = wallet.mainKeypair.publicKey;
      tx.sign(wallet.mainKeypair);
      const sig = await conn.sendRawTransaction(tx.serialize());
      await conn.confirmTransaction(
        { signature: sig, blockhash: latest.blockhash, lastValidBlockHeight: latest.lastValidBlockHeight },
        'confirmed'
      );

      setNotifications(
        addNotification({
          kind: 'sent',
          title: `Sent ${amountInput} ${sendAsset}`,
          detail: `To ${targetLabel}`,
        })
      );
      setTxModal({
        status: 'success',
        kind: 'send',
        title: `${sendAsset} Sent`,
        asset: sendAsset,
        amountText: amountInput,
        recipientLabel: targetLabel,
        subtitle: 'Confirmed on Solana Devnet.',
      });
      refreshLiveState();
    } catch (err) {
      setTxModal(null);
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
      parsedUnits = parseAssetAmount(rawAmt || '0', lockAsset);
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
    setTxModal({
      status: 'pending',
      kind: lockTab,
      title: lockTab === 'lock' ? 'Locking in Offline Vault' : 'Moving to Main Wallet',
      asset: lockAsset,
      amountText: rawAmt,
      subtitle: 'Confirming on Solana Devnet...',
    });

    try {
      const conn = getSolanaConnection(SOLANA_RPC_URL);
      const tx = new Transaction();

      if (lockAsset === 'SOL') {
        tx.add(
          SystemProgram.transfer({
            fromPubkey: fromKeypair.publicKey,
            toPubkey,
            lamports: Number(parsedUnits),
          })
        );
      } else {
        const mint = new PublicKey(USDC_MINT_DEVNET);
        const srcAta = getAssociatedTokenAddressSync(
          mint,
          fromKeypair.publicKey,
          false,
          TOKEN_PROGRAM_ID,
          ASSOCIATED_TOKEN_PROGRAM_ID
        );
        const dstAta = getAssociatedTokenAddressSync(
          mint,
          toPubkey,
          false,
          TOKEN_PROGRAM_ID,
          ASSOCIATED_TOKEN_PROGRAM_ID
        );
        tx.add(
          createAssociatedTokenAccountIdempotentInstruction(
            wallet.mainKeypair.publicKey,
            dstAta,
            toPubkey,
            mint,
            TOKEN_PROGRAM_ID,
            ASSOCIATED_TOKEN_PROGRAM_ID
          ),
          createTransferCheckedInstruction(
            srcAta,
            mint,
            dstAta,
            fromKeypair.publicKey,
            parsedUnits,
            6,
            [],
            TOKEN_PROGRAM_ID
          )
        );
      }

      const latest = await conn.getLatestBlockhash('confirmed');
      tx.recentBlockhash = latest.blockhash;
      tx.feePayer = wallet.mainKeypair.publicKey;
      const signers =
        fromKeypair.publicKey.toBase58() === wallet.mainKeypair.publicKey.toBase58()
          ? [wallet.mainKeypair]
          : [wallet.mainKeypair, wallet.vaultKeypair];
      tx.sign(...signers);
      const sig = await conn.sendRawTransaction(tx.serialize());
      await conn.confirmTransaction(
        { signature: sig, blockhash: latest.blockhash, lastValidBlockHeight: latest.lastValidBlockHeight },
        'confirmed'
      );

      // Provision a Durable Nonce account on Lock if none exists yet so offline Relics carry atomic txs
      if (lockTab === 'lock' && !getVaultNonceCache()?.nonceAccountAddress) {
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
          setHasDurableNonce(true);
        } catch {
          // Non-fatal: vault balance locked even if rent reserve skipped
        }
      }

      setNotifications(
        addNotification({
          kind: 'vault',
          title:
            lockTab === 'lock'
              ? `Locked ${rawAmt} ${lockAsset}`
              : `Unlocked ${rawAmt} ${lockAsset}`,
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
        asset: lockAsset,
        amountText: rawAmt,
        subtitle:
          lockTab === 'lock'
            ? 'Ready to send Relics offline.'
            : 'Available in your Main Wallet.',
      });
      refreshLiveState();
    } catch (err) {
      setTxModal(null);
      showError(err);
    } finally {
      setLockBusy(false);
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
    const asset: RelicAsset = entry.asset || p.asset || 'SOL';
    const amtText = formatAssetDisplay(BigInt(p.relic.amount), asset);
    setClaimingRelic(true);

    try {
      const check = await verifyRelicOffline(p, {
        expectedReceiver: wallet?.address || null,
      });
      if (!check.valid) {
        throw new Error(check.reason || 'Invalid Relic');
      }

      if (!p.durableTxBase64) {
        throw new Error('Waiting for sender nonce slot to settle on Solana Devnet.');
      }

      const conn = getSolanaConnection(SOLANA_RPC_URL);
      const txBytes = Uint8Array.from(atob(p.durableTxBase64), (c) => c.charCodeAt(0));
      const sig = await conn.sendRawTransaction(txBytes);
      await conn.confirmTransaction(sig, 'confirmed');

      const updated = [...inbox];
      updated[idx] = { ...entry, status: 'claimed', claimTx: sig };
      saveInbox(updated);
      setInbox(updated);
      void markServerRelicClaimed(entry.id, sig);

      setRevealedAsset(asset);
      setRevealedAmountText(amtText);
      setNotifications(
        addNotification({
          kind: 'received',
          title: `Received +${amtText} ${asset}`,
          detail: 'Claimed into your Solana wallet.',
        })
      );
      setTxModal({
        status: 'success',
        kind: 'claim',
        title: 'Relic Claimed',
        asset,
        amountText: amtText,
        subtitle: 'Added directly to your balance.',
      });
      refreshLiveState();
    } catch (err) {
      setCrackStage(2);
      showError(err);
    } finally {
      setClaimingRelic(false);
    }
  };

  const handleRequestAirdrop = async () => {
    if (!wallet || airdropBusy) return;
    setAirdropBusy(true);
    try {
      const conn = getSolanaConnection(SOLANA_RPC_URL);
      const sig = await conn.requestAirdrop(wallet.mainKeypair.publicKey, LAMPORTS_PER_SOL);
      await conn.confirmTransaction(sig, 'confirmed');
      setNotifications(
        addNotification({
          kind: 'received',
          title: 'Received +1.000 SOL',
          detail: 'Devnet airdrop confirmed.',
        })
      );
      refreshLiveState();
    } catch (err) {
      showError(err);
    } finally {
      setAirdropBusy(false);
    }
  };

  if (!mounted) {
    return <div className="min-h-screen bg-[#faf8f5]" />;
  }

  const mainSolText = hasLoadedBalances ? formatAssetDisplay(mainSolLamports, 'SOL') : '0.000';
  const vaultSolText = hasLoadedBalances ? formatAssetDisplay(vaultSolLamports, 'SOL') : '0.000';
  const totalSolText = hasLoadedBalances
    ? formatAssetDisplay(mainSolLamports + vaultSolLamports, 'SOL')
    : '0.000';

  const mainUsdcText = hasLoadedBalances ? formatAssetDisplay(mainUsdcUnits, 'USDC') : '0.00';
  const vaultUsdcText = hasLoadedBalances ? formatAssetDisplay(vaultUsdcUnits, 'USDC') : '0.00';
  const totalUsdcText = hasLoadedBalances
    ? formatAssetDisplay(mainUsdcUnits + vaultUsdcUnits, 'USDC')
    : '0.00';

  const activeTotalText = activeAsset === 'USDC' ? totalUsdcText : totalSolText;
  const activeMainText = activeAsset === 'USDC' ? mainUsdcText : mainSolText;
  const activeVaultText = activeAsset === 'USDC' ? vaultUsdcText : vaultSolText;

  const pendingRelics = inbox.filter((i) => i.status === 'pending');
  const pendingActiveUnits = pendingRelics
    .filter((i) => (i.asset || i.payload.asset || 'SOL') === activeAsset)
    .reduce((acc, i) => acc + BigInt(i.payload.relic.amount), 0n);
  const pendingActiveText = formatAssetDisplay(pendingActiveUnits, activeAsset);

  const liveTotalNum =
    activeAsset === 'USDC'
      ? Number(mainUsdcUnits + vaultUsdcUnits) / 1e6
      : Number(mainSolLamports + vaultSolLamports) / 1e9;
  const liveVaultNum =
    activeAsset === 'USDC' ? Number(vaultUsdcUnits) / 1e6 : Number(vaultSolLamports) / 1e9;

  const effectiveSeries =
    balanceHistory.length >= 2
      ? balanceHistory
      : [
          {
            time: Date.now() - 3600_000,
            totalSol: Number(mainSolLamports + vaultSolLamports) / 1e9,
            vaultSol: Number(vaultSolLamports) / 1e9,
            totalUsdc: Number(mainUsdcUnits + vaultUsdcUnits) / 1e6,
            vaultUsdc: Number(vaultUsdcUnits) / 1e6,
          },
          {
            time: Date.now(),
            totalSol: Number(mainSolLamports + vaultSolLamports) / 1e9,
            vaultSol: Number(vaultSolLamports) / 1e9,
            totalUsdc: Number(mainUsdcUnits + vaultUsdcUnits) / 1e6,
            vaultUsdc: Number(vaultUsdcUnits) / 1e6,
          },
        ];

  const totalSeries = effectiveSeries.map((p) =>
    activeAsset === 'USDC' ? p.totalUsdc : p.totalSol
  );
  const vaultSeries = effectiveSeries.map((p) =>
    activeAsset === 'USDC' ? p.vaultUsdc : p.vaultSol
  );
  const homeTotalPath = buildCurvePath(totalSeries, 140, 42, 7);
  const homeVaultPath = buildCurvePath(vaultSeries, 140, 42, 9);
  const analyticsTotalPath = buildCurvePath(totalSeries, 320, 112, 18);
  const analyticsVaultPath = buildCurvePath(vaultSeries, 320, 112, 22);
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
  const activePointNorm =
    totalSeries.length > 0 && maxSeriesPeak > 0
      ? Math.max(
          0,
          Math.min(
            1,
            (totalSeries[totalSeries.length - 1] - Math.min(...totalSeries)) /
              Math.max(1e-9, Math.max(...totalSeries) - Math.min(...totalSeries))
          )
        )
      : 0.5;
  const activeMarkerY = Math.round(112 - 18 - activePointNorm * (112 - 36));

  const combinedHistory = [
    ...inbox.map((entry, idx) => {
      const a: RelicAsset = entry.asset || entry.payload.asset || 'SOL';
      return {
        kind: 'received' as const,
        id: `in-${idx}`,
        asset: a,
        title: entry.status === 'claimed' ? `Received ${a}` : entry.relicName || 'Incoming Relic',
        subtitle: entry.status === 'claimed' ? 'Settled' : 'Tap to open Relic',
        amount: formatAssetDisplay(BigInt(entry.payload.relic.amount), a),
        time: entry.acceptedAt,
        status: entry.status,
        relicIdx: idx,
      };
    }),
    ...sentList.map((entry, idx) => {
      const a: RelicAsset = entry.asset || entry.payload.asset || 'SOL';
      return {
        kind: 'sent' as const,
        id: `out-${idx}`,
        asset: a,
        title: entry.relicName || 'Sent Relic',
        subtitle: entry.receiverUsername
          ? `To @${entry.receiverUsername}`
          : `To ${shortAddr(entry.payload.relic.receiver)}`,
        amount: formatAssetDisplay(BigInt(entry.payload.relic.amount), a),
        time: entry.createdAt,
        status: entry.status || 'pending',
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
                The Relic Solana wallet is built exclusively for phones. Open this page on your mobile browser to send SOL and USDC Relics.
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
          <CenterTxModal modal={txModal} onClose={() => setTxModal(null)} />

          <main
            className="relative flex h-dvh w-full flex-col overflow-hidden text-[#14100e]"
            style={{
              background:
                'radial-gradient(circle at 18% 10%, #dde6ec 0%, transparent 44%), radial-gradient(circle at 92% 48%, #ebd5b7 0%, transparent 50%), radial-gradient(circle at 10% 88%, #e4e8ea 0%, transparent 46%), #faf8f5',
            }}
          >
            {!unlocked ? (
              <>
                <header className="flex h-11 shrink-0 items-center justify-between px-4 pt-4">
                  <Link
                    href="/"
                    aria-label="Back to overview"
                    className="flex h-9 w-9 items-center justify-center rounded-full border border-white/80 bg-white/75 text-[#4a3022] backdrop-blur-md"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </Link>
                  <span className="text-[13.5px] font-semibold text-[#52463e]">Welcome</span>
                  <div className="flex h-9 w-9 items-center justify-center">
                    <RelicLogo className="h-8 w-8" />
                  </div>
                </header>
                <WalletOnboardingWizard onWalletReady={handleWalletReady} onError={showError} />
              </>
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
                      Set a unique handle before continuing so friends can send SOL &amp; USDC Relics to you cleanly.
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

                    {/* Frosted Balance Card (SOL + USDC) */}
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
                        <div className="flex items-center gap-2">
                          <span className="text-[12px] font-semibold text-[#7c6a5e]">Balance</span>
                          <div
                            className="inline-flex rounded-full border border-[#e6ded4] bg-white/80 p-0.5"
                            onClick={(e) => e.stopPropagation()}
                          >
                            {(['SOL', 'USDC'] as RelicAsset[]).map((a) => (
                              <button
                                key={a}
                                id={`btn-home-asset-${a.toLowerCase()}`}
                                type="button"
                                onClick={() => setActiveAsset(a)}
                                className={`rounded-full px-2 py-0.5 text-[10px] font-bold transition ${
                                  activeAsset === a
                                    ? 'bg-[#593a29] text-white'
                                    : 'text-[#7c6a5e]'
                                }`}
                              >
                                {a}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div
                          id="home-total-balance"
                          className="mt-2 flex items-center gap-1.5 text-[2.05rem] font-bold leading-none tracking-[-0.04em] tabular-nums text-[#14100e]"
                        >
                          <AssetSymbol asset={activeAsset} className="h-6 w-6 shrink-0 text-[#593a29]" />
                          <span>{activeTotalText}</span>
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
                          setSendAsset(activeAsset);
                          setAmountInput(activeAsset === 'USDC' ? '0.00' : '0.000');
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
                          setLockAsset(activeAsset);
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
                            No activity yet. Tap <span className="font-semibold text-[#14100e]">Lock</span> to add SOL or USDC or{' '}
                            <span className="font-semibold text-[#14100e]">Send</span> to transfer.
                          </p>
                        </div>
                      ) : (
                        combinedHistory.slice(0, 8).map((item) => (
                          <div
                            key={item.id}
                            role={item.kind === 'received' && item.status === 'pending' ? 'button' : undefined}
                            tabIndex={item.kind === 'received' && item.status === 'pending' ? 0 : undefined}
                            onClick={() => {
                              if (item.kind === 'received' && typeof item.relicIdx === 'number') {
                                setActiveRelicIndex(item.relicIdx);
                                setCrackStage(0);
                                setRevealedAmountText(null);
                                setScreen('relics');
                              }
                            }}
                            className="flex cursor-pointer items-center justify-between rounded-[20px] border border-white/85 bg-white/75 px-3.5 py-2.5 backdrop-blur-md"
                          >
                            <div className="flex min-w-0 items-center gap-3">
                              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[12px] border border-[#e6ded4] bg-[#f8f5f1]">
                                {item.kind === 'received' ? (
                                  <ActivityReceivedStoneIcon className="h-5 w-5" />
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
                                <span>{item.kind === 'received' ? '+' : '-'}</span>
                                <span>{item.amount}</span>
                                <AssetSymbol asset={item.asset} className="h-3 w-3 text-[#593a29]" />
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

                    {/* Asset Selector */}
                    <div className="mt-4 flex justify-center">
                      <div className="inline-flex rounded-full border border-[#e6ded4] bg-white/80 p-1">
                        {(['SOL', 'USDC'] as RelicAsset[]).map((a) => (
                          <button
                            key={a}
                            type="button"
                            onClick={() => setActiveAsset(a)}
                            className={`rounded-full px-4 py-1 text-[11.5px] font-bold transition ${
                              activeAsset === a ? ROCK_BTN : 'text-[#6b5e54]'
                            }`}
                          >
                            {a}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="mt-4 text-center">
                      <div className="inline-flex items-center justify-center gap-2 text-[2.3rem] font-bold leading-none tracking-[-0.04em] tabular-nums text-[#14100e]">
                        <AssetSymbol asset={activeAsset} className="h-7 w-7 text-[#593a29]" />
                        <span>{activeTotalText}</span>
                      </div>
                      <div className="mt-2 flex justify-center">
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#eed8b8] px-3 py-0.5 text-[11px] font-semibold text-[#5c3d2c]">
                          <AssetSymbol asset={activeAsset} className="h-3 w-3" />
                          <span>{activeVaultText} locked offline</span>
                        </span>
                      </div>
                    </div>

                    <div className="relative mt-5">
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
                        className="pointer-events-none absolute inset-0 h-28 w-full"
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
                        <line x1="296" y1="18" x2="296" y2="110" stroke="#593A29" strokeWidth="1.5" />
                        <circle cx="296" cy={activeMarkerY} r="4.5" fill="#ffffff" stroke="#593A29" strokeWidth="2.5" />
                      </svg>

                      <span className="absolute right-3 top-1 inline-flex items-center gap-1 rounded-lg bg-[#593a29] px-2.5 py-0.5 font-mono-code text-[10px] font-semibold text-white">
                        <AssetSymbol asset={activeAsset} className="h-2.5 w-2.5" />
                        {activeTotalText}
                      </span>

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
                          setSendAsset(activeAsset);
                          setAmountInput(activeAsset === 'USDC' ? '0.00' : '0.000');
                          setAmountPristine(true);
                          setScreen('send');
                        }}
                        className="flex w-full items-center justify-between rounded-[20px] border border-white/85 bg-white/75 px-4 py-3 text-left backdrop-blur-md"
                      >
                        <div className="flex items-center gap-3">
                          <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#f3ede6] text-[#593a29]">
                            <AssetSymbol asset={activeAsset} className="h-4.5 w-4.5" />
                          </div>
                          <div>
                            <div className="text-[13.5px] font-semibold">Spendable {activeAsset}</div>
                            <div className="text-[11px] text-[#8d7d71]">Ready to send or lock</div>
                          </div>
                        </div>
                        <div className="inline-flex items-center gap-1 text-[14px] font-bold tabular-nums">
                          <AssetSymbol asset={activeAsset} className="h-3.5 w-3.5 text-[#593a29]" />
                          <span>{activeMainText}</span>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setLockAsset(activeAsset);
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
                        <div className="inline-flex items-center gap-1 text-[14px] font-bold tabular-nums text-[#593a29]">
                          <AssetSymbol asset={activeAsset} className="h-3.5 w-3.5" />
                          <span>{activeVaultText}</span>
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
                        <div className="inline-flex items-center gap-1 text-[14px] font-bold tabular-nums">
                          <span>+{pendingActiveText}</span>
                          <AssetSymbol asset={activeAsset} className="h-3.5 w-3.5 text-[#593a29]" />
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

                      {/* Frosted Amount Card with SOL / USDC Asset Selector */}
                      <div className="mt-4 rounded-[24px] border border-white/85 bg-white/70 px-5 py-4 backdrop-blur-xl">
                        <div className="mb-2.5 flex items-center justify-between">
                          <div className="inline-flex rounded-full border border-[#e6ded4] bg-white/85 p-0.5">
                            {(['SOL', 'USDC'] as RelicAsset[]).map((a) => (
                              <button
                                key={a}
                                id={`btn-send-asset-${a.toLowerCase()}`}
                                type="button"
                                onClick={() => {
                                  setSendAsset(a);
                                  if (amountPristine) {
                                    setAmountInput(a === 'USDC' ? '0.00' : '0.000');
                                  }
                                }}
                                className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-bold transition ${
                                  sendAsset === a ? ROCK_BTN : 'text-[#6b5e54]'
                                }`}
                              >
                                <AssetSymbol asset={a} className="h-3 w-3" />
                                <span>{a}</span>
                              </button>
                            ))}
                          </div>
                          <button
                            type="button"
                            onClick={handleMaxPress}
                            className="rounded-xl bg-white px-3 py-1 text-[11.5px] font-semibold text-[#4a3022]"
                          >
                            Max
                          </button>
                        </div>

                        <div className="flex items-center gap-2">
                          <AssetSymbol asset={sendAsset} className="h-6 w-6 text-[#593a29]" />
                          <span
                            id="keypad-amount-display"
                            className="text-[2.1rem] font-bold leading-none tracking-[-0.04em] tabular-nums text-[#14100e]"
                          >
                            {amountInput}
                          </span>
                        </div>
                      </div>

                      {/* Transfer Capsule: Single Field + Smart Detection */}
                      <div className="mt-3 rounded-[22px] border border-white/85 bg-white/75 p-3 backdrop-blur-md">
                        <div className="flex items-center gap-2 rounded-[14px] border border-[#e6ded4] bg-white px-3 py-2.5">
                          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#7c6a5e]">
                            To
                          </span>
                          <input
                            id="forge-to"
                            type="text"
                            value={recipientInput}
                            onChange={(e) => setRecipientInput(e.target.value)}
                            placeholder="@username or Solana address"
                            autoComplete="off"
                            className="min-w-0 flex-1 bg-transparent font-mono-code text-[12px] text-[#14100e] outline-none placeholder:text-[#9a887a]"
                          />
                          {resolvedRecipient.verified && (
                            <span id="username-verified-tick" className="shrink-0">
                              <UsernameVerifiedTick className="h-4.5 w-4.5" />
                            </span>
                          )}
                        </div>

                        <div className="mt-2.5 flex items-center justify-between gap-2 px-0.5 text-[11px]">
                          {!isOnline ? (
                            <span
                              id="send-mode-indicator"
                              className="inline-flex items-center gap-1.5 rounded-full border border-[#e2d4c5] bg-[#f4ece3] px-2.5 py-0.5 text-[10.5px] font-semibold text-[#593a29]"
                            >
                              <svg viewBox="0 0 12 12" fill="none" className="h-2.5 w-2.5 shrink-0" aria-hidden="true">
                                <path d="M6 1L10.5 3.6L11 8L6 11L1.5 8L2 3.6L6 1Z" fill="#593a29" />
                                <path d="M6 1L10.5 3.6L6 5.6L2 3.6L6 1Z" fill="#9a6e54" />
                              </svg>
                              <span>Sending as Relic</span>
                            </span>
                          ) : (
                            <span id="send-mode-indicator" className="font-medium text-[#7c6a5e]">
                              Direct transfer
                            </span>
                          )}
                          <span className="inline-flex items-center gap-1 font-semibold tabular-nums text-[#593a29]">
                            <span>Available:</span>
                            <AssetSymbol asset={sendAsset} className="h-3 w-3" />
                            <span>
                              {!isOnline
                                ? sendAsset === 'USDC'
                                  ? vaultUsdcText
                                  : vaultSolText
                                : sendAsset === 'USDC'
                                  ? mainUsdcText
                                  : mainSolText}
                            </span>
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

                      {/* SOL / USDC Asset Switcher */}
                      <div className="mt-4 flex justify-center">
                        <div className="inline-flex rounded-full border border-[#e6ded4] bg-white/80 p-1">
                          {(['SOL', 'USDC'] as RelicAsset[]).map((a) => (
                            <button
                              key={a}
                              type="button"
                              onClick={() => {
                                setLockAsset(a);
                                setLockAmt(a === 'USDC' ? '5' : '0.05');
                                setUnlockAmt(a === 'USDC' ? '5' : '0.05');
                              }}
                              className={`rounded-full px-4 py-1 text-[11.5px] font-bold transition ${
                                lockAsset === a ? ROCK_BTN : 'text-[#6b5e54]'
                              }`}
                            >
                              {a}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="mt-4 rounded-[26px] border border-white/85 bg-white/75 p-4 backdrop-blur-xl">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex-1 rounded-[18px] bg-[#faf8f5] p-3 text-center">
                            <div className="text-[10.5px] font-medium text-[#7c6a5e]">Main Wallet</div>
                            <div className="mt-1 inline-flex items-center justify-center gap-1 text-[15px] font-bold tabular-nums text-[#14100e]">
                              <AssetSymbol asset={lockAsset} className="h-3.5 w-3.5 text-[#593a29]" />
                              <span>{lockAsset === 'USDC' ? mainUsdcText : mainSolText}</span>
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
                              <AssetSymbol asset={lockAsset} className="h-3.5 w-3.5" />
                              <span>{lockAsset === 'USDC' ? vaultUsdcText : vaultSolText}</span>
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
                              Amount to Lock ({lockAsset})
                              <div className="mt-2 flex items-center gap-2 rounded-[14px] border border-[#e6ded4] bg-white px-3 py-2.5">
                                <AssetSymbol asset={lockAsset} className="h-4.5 w-4.5 text-[#593a29]" />
                                <input
                                  id="input-lock-amount"
                                  type="number"
                                  step="any"
                                  min="0.000001"
                                  value={lockAmt}
                                  onChange={(e) => setLockAmt(e.target.value)}
                                  className="w-full bg-transparent text-[18px] font-bold tabular-nums text-[#14100e] outline-none"
                                />
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (lockAsset === 'USDC') {
                                      setLockAmt(mainUsdcUnits > 0n ? formatAssetAmount(mainUsdcUnits, 'USDC') : '5');
                                    } else {
                                      setLockAmt(mainSolLamports > 5_000_000n ? formatAssetAmount(mainSolLamports - 5_000_000n, 'SOL') : '0.05');
                                    }
                                  }}
                                  className="rounded-lg bg-[#f3ede6] px-2.5 py-1 text-[11px] font-semibold text-[#593a29]"
                                >
                                  Max
                                </button>
                              </div>
                            </label>
                            <p className="mt-2.5 text-[11.5px] text-[#7c6a5e]">
                              {hasDurableNonce
                                ? 'Vault durable nonce active for offline SOL & USDC Relics.'
                                : 'Auto-provisions a Solana durable nonce account on first lock.'}
                            </p>
                          </div>

                          <button
                            id="btn-lock-submit"
                            type="submit"
                            disabled={lockBusy || !isOnline}
                            className={`w-full rounded-[18px] py-3.5 text-[14px] font-semibold disabled:opacity-45 ${ROCK_BTN}`}
                          >
                            {lockBusy ? 'Locking...' : `Lock ${lockAsset} for Offline`}
                          </button>
                        </form>
                      ) : (
                        <form id="form-unlock-eth" onSubmit={handleLockOrUnlockSubmit} className="mt-4 space-y-3">
                          <div className="rounded-[24px] border border-white/85 bg-white/75 p-4 backdrop-blur-xl">
                            <label className="block text-[11.5px] font-semibold text-[#6b5e54]">
                              Amount to Return ({lockAsset})
                              <div className="mt-2 flex items-center gap-2 rounded-[14px] border border-[#e6ded4] bg-white px-3 py-2.5">
                                <AssetSymbol asset={lockAsset} className="h-4.5 w-4.5 text-[#593a29]" />
                                <input
                                  type="number"
                                  step="any"
                                  min="0.000001"
                                  value={unlockAmt}
                                  onChange={(e) => setUnlockAmt(e.target.value)}
                                  className="w-full bg-transparent text-[18px] font-bold tabular-nums text-[#14100e] outline-none"
                                />
                              </div>
                            </label>
                          </div>

                          <button
                            id="btn-lock-submit"
                            type="submit"
                            disabled={lockBusy || !isOnline}
                            className={`w-full rounded-[18px] py-3.5 text-[14px] font-semibold disabled:opacity-45 ${ROCK_BTN}`}
                          >
                            {lockBusy ? 'Moving...' : `Move ${lockAsset} to Main Wallet`}
                          </button>
                        </form>
                      )}
                    </div>

                    <div className="pt-3 text-center text-[11px] text-[#7c6a5e]">
                      {isOnline ? 'Connected to Solana Devnet' : 'Go online to move funds'}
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
                              <AssetSymbol asset="SOL" className="h-full w-full" />
                            </div>
                            <div>
                              <div className="text-[13px] font-bold text-[#14100e]">@{username}</div>
                              <div className="text-[11px] text-[#7c6a5e]">Solana Devnet · SOL &amp; USDC</div>
                            </div>
                          </div>
                          <span className="rounded-full bg-[#eed8b8] px-2.5 py-0.5 text-[10px] font-semibold text-[#5c3d2c]">
                            Copy &amp; Share
                          </span>
                        </div>

                        <div className="p-5 text-center">
                          <p className="text-[12px] text-[#6b5e54]">
                            Share your username or Solana address to receive SOL and USDC Relics or transfers.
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
                      Supports SOL and USDC on Solana Devnet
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
                                  inbox[activeRelicIndex].asset || inbox[activeRelicIndex].payload.asset || 'SOL'
                                )
                              )}
                              asset={inbox[activeRelicIndex].asset || inbox[activeRelicIndex].payload.asset || 'SOL'}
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
                                <AssetSymbol asset={revealedAsset} className="h-6 w-6 text-[#593a29]" />
                                <span>{revealedAmountText}</span>
                                <span className="text-[1rem] font-semibold text-[#7c6a5e]">{revealedAsset}</span>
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
                            When someone sends a SOL or USDC Relic to @{username}, it appears here ready to crack open.
                          </p>
                        </div>
                      ) : (
                        <div className="mt-5 space-y-2.5">
                          <p className="px-1 text-[12px] font-medium text-[#6b5e54]">
                            Tap any pending Relic below to crack it open and claim.
                          </p>
                          {inbox.map((entry, idx) => {
                            if (entry.status !== 'pending') return null;
                            const asset: RelicAsset = entry.asset || entry.payload.asset || 'SOL';
                            const amtNum = Number(formatAssetAmount(BigInt(entry.payload.relic.amount), asset));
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
                                  <ObsidianRelicStone amount={amtNum} asset={asset} size="sm" />
                                  <div>
                                    <div className="text-[14px] font-bold text-[#14100e]">
                                      {entry.relicName}
                                    </div>
                                    <div className="text-[11px] text-[#7c6a5e]">
                                      Tap to crack &amp; reveal
                                    </div>
                                  </div>
                                </div>
                                <span className="rounded-full bg-[#eed8b8] px-3 py-1 text-[11px] font-semibold text-[#5c3d2c]">
                                  Open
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
                              Alerts for received SOL, USDC, Relics, and Vault moves appear here.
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
                                setSettingsPw('');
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
                                  : settingsTab === 'password'
                                    ? 'Change Password'
                                    : settingsTab === 'network'
                                      ? 'Network & Safety'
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
                              setSettingsPw('');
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
                                  View 12-word phrase after confirming password
                                </div>
                              </div>
                            </div>
                            <ChevronRight className="h-4 w-4 text-[#9a887a]" />
                          </button>

                          <button
                            id="btn-settings-private-key"
                            type="button"
                            onClick={() => {
                              setSettingsPw('');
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
                                  Reveal Solana Base58 key after confirming password
                                </div>
                              </div>
                            </div>
                            <ChevronRight className="h-4 w-4 text-[#9a887a]" />
                          </button>

                          <button
                            id="btn-settings-password"
                            type="button"
                            onClick={() => {
                              setCurPw('');
                              setNextPw('');
                              setNextPwConfirm('');
                              setPwChangeOk(false);
                              setSettingsTab('password');
                            }}
                            className="flex w-full items-center justify-between rounded-[16px] border border-[#f0e9df] bg-[#faf8f5] px-3.5 py-3 text-left"
                          >
                            <div className="flex items-center gap-3">
                              <div className="flex h-9 w-9 items-center justify-center rounded-[12px] border border-[#e6ded4] bg-white">
                                <RelicPasscodeSolidIcon className="h-4.5 w-4.5" />
                              </div>
                              <div>
                                <div className="text-[13px] font-semibold text-[#14100e]">
                                  Change Password
                                </div>
                                <div className="text-[11px] text-[#7c6a5e]">
                                  Update your 8-character unlock password
                                </div>
                              </div>
                            </div>
                            <ChevronRight className="h-4 w-4 text-[#9a887a]" />
                          </button>

                          <button
                            id="btn-settings-network"
                            type="button"
                            onClick={() => setSettingsTab('network')}
                            className="flex w-full items-center justify-between rounded-[16px] border border-[#f0e9df] bg-[#faf8f5] px-3.5 py-3 text-left"
                          >
                            <div className="flex items-center gap-3">
                              <div className="flex h-9 w-9 items-center justify-center rounded-[12px] border border-[#e6ded4] bg-white">
                                <RelicNetworkStoneIcon className="h-4.5 w-4.5" />
                              </div>
                              <div>
                                <div className="text-[13px] font-semibold text-[#14100e]">
                                  Network &amp; Safety
                                </div>
                                <div className="text-[11px] text-[#7c6a5e]">
                                  Solana Devnet · SOL &amp; USDC
                                </div>
                              </div>
                            </div>
                            <ChevronRight className="h-4 w-4 text-[#9a887a]" />
                          </button>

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
                            <div className="space-y-3 rounded-[18px] bg-[#faf8f5] p-4">
                              <p className="text-[12.5px] text-[#6b5e54]">
                                Confirm your wallet password to view your{' '}
                                {settingsTab === 'phrase' ? '12-word recovery phrase' : 'Solana private key'}.
                              </p>
                              <input
                                id="input-settings-confirm-pw"
                                type="password"
                                value={settingsPw}
                                onChange={(e) => setSettingsPw(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    if (verifyWalletPassword(settingsPw)) {
                                      setSettingsSecretUnlocked(true);
                                    } else {
                                      showError('Incorrect password. Please try again.');
                                    }
                                  }
                                }}
                                placeholder="Enter password"
                                autoComplete="current-password"
                                className="w-full rounded-[12px] border border-[#e6ded4] bg-white px-3 py-2.5 text-[13.5px] outline-none focus:border-[#7a543e]"
                              />
                              <button
                                id="btn-settings-confirm-pw"
                                type="button"
                                onClick={() => {
                                  if (verifyWalletPassword(settingsPw)) {
                                    setSettingsSecretUnlocked(true);
                                  } else {
                                    showError('Incorrect password. Please try again.');
                                  }
                                }}
                                className={`w-full rounded-[14px] py-2.5 text-[13px] font-semibold ${ROCK_BTN}`}
                              >
                                Confirm Password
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

                      {settingsTab === 'password' && (
                        <div className="mt-4 space-y-3 rounded-[18px] bg-[#faf8f5] p-4">
                          {pwChangeOk && (
                            <div className="rounded-xl bg-[#f3ede6] px-3 py-2 text-[12px] font-semibold text-[#593a29]">
                              Password updated successfully.
                            </div>
                          )}
                          <input
                            id="input-change-cur-pw"
                            type={showChangePw ? 'text' : 'password'}
                            value={curPw}
                            onChange={(e) => setCurPw(e.target.value)}
                            placeholder="Current password"
                            autoComplete="current-password"
                            className="w-full rounded-[12px] border border-[#e6ded4] bg-white px-3 py-2.5 text-[13px] outline-none"
                          />
                          <div className="relative">
                            <input
                              id="input-change-new-pw"
                              type={showChangePw ? 'text' : 'password'}
                              value={nextPw}
                              onChange={(e) => setNextPw(e.target.value)}
                              placeholder="New password (8+ characters)"
                              autoComplete="new-password"
                              className="w-full rounded-[12px] border border-[#e6ded4] bg-white py-2.5 pl-3 pr-9 text-[13px] outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => setShowChangePw((v) => !v)}
                              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#7c6a5e]"
                            >
                              {showChangePw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                            </button>
                          </div>
                          <input
                            id="input-change-confirm-pw"
                            type={showChangePw ? 'text' : 'password'}
                            value={nextPwConfirm}
                            onChange={(e) => setNextPwConfirm(e.target.value)}
                            placeholder="Confirm new password"
                            autoComplete="new-password"
                            className="w-full rounded-[12px] border border-[#e6ded4] bg-white px-3 py-2.5 text-[13px] outline-none"
                          />
                          <button
                            id="btn-save-new-password"
                            type="button"
                            onClick={() => {
                              if (!verifyWalletPassword(curPw)) {
                                showError('Current password is incorrect.');
                                return;
                              }
                              const check = validatePassword(nextPw);
                              if (check) {
                                showError(check);
                                return;
                              }
                              if (nextPw !== nextPwConfirm) {
                                showError('Entered passwords do not match.');
                                return;
                              }
                              setWalletPassword(nextPw);
                              setCurPw('');
                              setNextPw('');
                              setNextPwConfirm('');
                              setPwChangeOk(true);
                            }}
                            className={`w-full rounded-[14px] py-2.5 text-[13px] font-semibold ${ROCK_BTN}`}
                          >
                            Save New Password
                          </button>
                        </div>
                      )}

                      {settingsTab === 'network' && (
                        <div className="mt-4 space-y-2.5">
                          <div className="flex items-center justify-between rounded-[14px] bg-[#faf8f5] px-3.5 py-2.5 text-[12.5px]">
                            <span className="text-[#7c6a5e]">Network</span>
                            <span className="font-semibold text-[#14100e]">
                              Solana ({SOLANA_CLUSTER})
                            </span>
                          </div>
                          <div className="flex items-center justify-between rounded-[14px] bg-[#faf8f5] px-3.5 py-2.5 text-[12.5px]">
                            <span className="text-[#7c6a5e]">Supported Coins</span>
                            <span className="font-semibold text-[#593a29]">SOL &amp; USDC</span>
                          </div>
                          <div className="flex items-center justify-between rounded-[14px] bg-[#faf8f5] px-3.5 py-2.5 text-[12.5px]">
                            <span className="text-[#7c6a5e]">Local Database</span>
                            <span className="font-semibold text-[#593a29]">{dbEngine}</span>
                          </div>
                          <div className="flex items-center justify-between rounded-[14px] bg-[#faf8f5] px-3.5 py-2.5 text-[12.5px]">
                            <span className="text-[#7c6a5e]">Cloud Directory</span>
                            <span className="font-semibold text-[#593a29]">
                              {cloudMode === 'redis'
                                ? 'Cloud Persistent'
                                : cloudMode === 'local-file'
                                  ? 'Local Disk'
                                  : cloudMode === 'ephemeral'
                                    ? 'Session Memory'
                                    : 'Checking...'}
                            </span>
                          </div>
                          <div className="flex items-center justify-between rounded-[14px] bg-[#faf8f5] px-3.5 py-2.5 text-[12.5px]">
                            <span className="text-[#7c6a5e]">Offline Support</span>
                            <span className="font-semibold text-[#593a29]">{swStatus}</span>
                          </div>
                          <div className="rounded-[14px] bg-[#faf8f5] px-3.5 py-2.5 text-[12px]">
                            <div className="text-[#7c6a5e]">Offline Vault Address</div>
                            <div className="mt-0.5 break-all font-mono-code text-[11px] text-[#14100e]">
                              {wallet.vaultAddress}
                            </div>
                          </div>
                          <button
                            id="btn-request-devnet-sol"
                            type="button"
                            disabled={airdropBusy || !isOnline}
                            onClick={handleRequestAirdrop}
                            className={`w-full rounded-[14px] py-2.5 text-[12.5px] font-semibold disabled:opacity-45 ${ROCK_BTN}`}
                          >
                            {airdropBusy ? 'Requesting SOL...' : 'Request 1 Devnet SOL'}
                          </button>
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
