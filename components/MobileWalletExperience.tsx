'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUpRight,
  Bell,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  Globe,
  KeyRound,
  LockKeyhole,
  RefreshCw,
  Settings,
  Shield,
  Trash2,
  Unlock,
  X,
} from 'lucide-react';
import {
  createPublicClient,
  createWalletClient,
  formatEther,
  getAddress,
  http,
  isAddress,
  parseEther,
} from 'viem';
import {
  CHAIN_ID,
  EXPLORER_URL,
  FAUCET_URL,
  RELIC_VAULT_ABI,
  RPC_URL,
  encodeVoucherPayload,
  robinhoodTestnet,
  signVoucherOffline,
} from '@shared/voucher.mjs';
import {
  type InboxEntry,
  type SentEntry,
  type VoucherPayload,
  type WalletNotification,
  type WalletRecord,
  addNotification,
  clearNotifications,
  getCachedBalances,
  getInbox,
  getNotifications,
  getSavedWallet,
  getSentVouchers,
  getVaultAddress,
  hasWalletSetup,
  hydrateLocalDatabase,
  lockWalletSession,
  markAllNotificationsRead,
  resetAllWalletData,
  saveCachedBalances,
  saveInbox,
  saveSentVoucher,
  setWalletPassword,
  validatePassword,
  verifyWalletPassword,
} from '@/lib/wallet-storage';
import { copyTextSafe } from '@/lib/clipboard';
import { formatShortError } from '@/lib/error-toast';
import { RelicLogo } from './RelicLogo';
import {
  RelicBellCrestIcon,
  RelicReceivedIcon,
  RelicSecurityIcon,
  RelicSentIcon,
  RelicVaultMoveIcon,
} from './RelicNotificationIcons';
import { TopErrorToast } from './TopErrorToast';
import { WalletOnboardingWizard } from './WalletOnboardingWizard';

type WalletScreen = 'home' | 'balance' | 'send' | 'lock' | 'receive';
type SendMode = 'offline' | 'onchain';

const ROCK_BTN =
  'bg-gradient-to-b from-[#6e4b37] via-[#593a29] to-[#472d1f] text-[#faf8f5] border border-[#8a644d]/40 shadow-[inset_0_1px_0_rgba(255,244,232,0.22),0_10px_22px_rgba(71,45,31,0.24)] transition active:scale-[0.985]';

function EthSymbol({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12 2L5.5 12.2L12 16L18.5 12.2L12 2Z" opacity="0.92" />
      <path d="M12 17.3L5.5 13.5L12 22L18.5 13.5L12 17.3Z" opacity="0.62" />
    </svg>
  );
}

function PendingSealIcon({ className = 'h-4.5 w-4.5' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M12 3L19.5 7.3V16.7L12 21L4.5 16.7V7.3L12 3Z"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
        fill="currentColor"
        fillOpacity="0.12"
      />
      <path
        d="M12 8V12.2L14.8 13.8"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function shortAddr(addr: string) {
  return `${addr.slice(0, 6)}...${addr.slice(-4)}`;
}

function formatShortTime(ts: number) {
  return new Date(ts).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
  });
}

const CHART_BARS = [
  38, 44, 34, 52, 60, 48, 42, 56, 46, 36, 54, 42, 50, 62, 55, 68, 44, 38, 52, 66, 74, 58, 62, 70,
];

const WEEK_DAYS = [
  { num: '12', label: 'Mon' },
  { num: '13', label: 'Tue' },
  { num: '14', label: 'Wed' },
  { num: '15', label: 'Thu' },
  { num: '16', label: 'Fri' },
  { num: '17', label: 'Sat', active: true },
  { num: '18', label: 'Sun' },
];

export function MobileWalletExperience() {
  const [mounted, setMounted] = useState(false);
  const [isMobileView, setIsMobileView] = useState(false);
  const [unlocked, setUnlocked] = useState(false);
  const [wallet, setWallet] = useState<WalletRecord | null>(null);
  const [isOnline, setIsOnline] = useState(true);
  const [swStatus, setSwStatus] = useState('Offline Ready');
  const [screen, setScreen] = useState<WalletScreen>('home');

  // Top Pop-up Error Toast (max 5-8 words)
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

  // Sheets
  const [showFundSheet, setShowFundSheet] = useState(false);
  const [showNotificationsSheet, setShowNotificationsSheet] = useState(false);
  const [showSettingsSheet, setShowSettingsSheet] = useState(false);
  const [copiedAddr, setCopiedAddr] = useState(false);
  const [mobileUrl, setMobileUrl] = useState('');
  const [copiedUrl, setCopiedUrl] = useState(false);

  // Settings Sub-views & Password Gate
  const [settingsTab, setSettingsTab] = useState<
    'menu' | 'phrase' | 'privateKey' | 'password' | 'network' | 'reset'
  >('menu');
  const [settingsPw, setSettingsPw] = useState('');
  const [settingsPwShow, setSettingsPwShow] = useState(false);
  const [settingsSecretUnlocked, setSettingsSecretUnlocked] = useState(false);
  const [copiedSecret, setCopiedSecret] = useState<'phrase' | 'key' | null>(null);
  const [curPw, setCurPw] = useState('');
  const [nextPw, setNextPw] = useState('');
  const [nextPwConfirm, setNextPwConfirm] = useState('');
  const [pwChangeOk, setPwChangeOk] = useState(false);

  // Dedicated Minimal Vault / Lock Flow
  const [lockTab, setLockTab] = useState<'lock' | 'unlock'>('lock');
  const [lockAmt, setLockAmt] = useState('0.005');
  const [lockBusy, setLockBusy] = useState(false);
  const [lockSuccess, setLockSuccess] = useState<{ text: string; tx?: string } | null>(null);

  // Notifications
  const [notifications, setNotifications] = useState<WalletNotification[]>([]);

  // Send Screen
  const [sendMode, setSendMode] = useState<SendMode>('offline');
  const [amountInput, setAmountInput] = useState('0.0005');
  const [recipientInput, setRecipientInput] = useState('');
  const [forgedPayload, setForgedPayload] = useState<VoucherPayload | null>(null);
  const [copiedVoucher, setCopiedVoucher] = useState(false);
  const [sendBusy, setSendBusy] = useState(false);
  const [sendStatus, setSendStatus] = useState<{ ok: boolean; text: string; tx?: string } | null>(
    null
  );
  const [swipeProgress, setSwipeProgress] = useState(0);
  const swipeStartX = useRef<number | null>(null);

  // Data & Balances
  const [sentList, setSentList] = useState<SentEntry[]>([]);
  const [inbox, setInbox] = useState<InboxEntry[]>([]);
  const [claimingIndex, setClaimingIndex] = useState<number | null>(null);

  const [eoaWei, setEoaWei] = useState<bigint>(0n);
  const [vaultWei, setVaultWei] = useState<bigint>(0n);
  const [hasLoadedBalances, setHasLoadedBalances] = useState(false);
  const [pendingWithdrawText, setPendingWithdrawText] = useState('None');
  const [withdrawAmt, setWithdrawAmt] = useState('');
  const [dbEngine, setDbEngine] = useState<'IndexedDB' | 'Local Cache'>('IndexedDB');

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
          setSentList(getSentVouchers());
          setInbox(getInbox());
          setNotifications(getNotifications());
          const cachedBal = getCachedBalances();
          if (cachedBal) {
            setEoaWei(cachedBal.eoaWei);
            setVaultWei(cachedBal.vaultWei);
            setPendingWithdrawText(cachedBal.pendingText);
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

  const getOnlineClients = useCallback(() => {
    if (!wallet) throw new Error('Wallet not unlocked');
    const publicClient = createPublicClient({
      chain: robinhoodTestnet,
      transport: http(RPC_URL),
    });
    const walletClient = createWalletClient({
      account: wallet.account,
      chain: robinhoodTestnet,
      transport: http(RPC_URL),
    });
    return { publicClient, walletClient, activeAddress: wallet.account.address };
  }, [wallet]);

  const refreshBalances = useCallback(async () => {
    if (!wallet) return;
    const vaultAddress = getVaultAddress();
    if (!isAddress(vaultAddress)) return;
    try {
      const { publicClient, activeAddress } = getOnlineClients();
      const [eoa, locked, pending] = await Promise.all([
        publicClient.getBalance({ address: activeAddress }),
        publicClient.readContract({
          address: vaultAddress as `0x${string}`,
          abi: RELIC_VAULT_ABI,
          functionName: 'balances',
          args: [activeAddress],
        }) as Promise<bigint>,
        publicClient.readContract({
          address: vaultAddress as `0x${string}`,
          abi: RELIC_VAULT_ABI,
          functionName: 'pendingWithdrawals',
          args: [activeAddress],
        }) as Promise<[bigint, bigint]>,
      ]);

      const prevCached = getCachedBalances();
      const prevTotal = prevCached ? prevCached.eoaWei + prevCached.vaultWei : null;
      const nextTotal = eoa + locked;
      if (prevTotal !== null && nextTotal > prevTotal) {
        const inc = Number(formatEther(nextTotal - prevTotal)).toFixed(4);
        if (Number(inc) > 0) {
          setNotifications(
            addNotification({
              kind: 'received',
              title: `Received +${inc} ETH`,
              detail: 'Incoming ETH settled to your wallet balance.',
            })
          );
        }
      }

      setEoaWei(eoa);
      setVaultWei(locked);
      setHasLoadedBalances(true);

      const [pendingAmt, unlockTime] = pending;
      let nextPendingText = 'None';
      if (pendingAmt > 0n) {
        const now = BigInt(Math.floor(Date.now() / 1000));
        const left = unlockTime > now ? `${(unlockTime - now).toString()}s left` : 'Ready now';
        nextPendingText = `${formatEther(pendingAmt)} ETH (${left})`;
      }
      setPendingWithdrawText(nextPendingText);
      saveCachedBalances(eoa, locked, nextPendingText);
    } catch {
      // Silent when offline
    }
  }, [getOnlineClients, wallet]);

  useEffect(() => {
    if (unlocked && isOnline) {
      refreshBalances();
    }
  }, [unlocked, isOnline, screen, refreshBalances]);

  const handleWalletReady = (
    readyWallet: WalletRecord,
    _mode: 'created' | 'imported' | 'unlocked'
  ) => {
    setWallet(readyWallet);
    setUnlocked(true);
    setSentList(getSentVouchers());
    setInbox(getInbox());
    setNotifications(getNotifications());
    const cachedBal = getCachedBalances();
    if (cachedBal) {
      setEoaWei(cachedBal.eoaWei);
      setVaultWei(cachedBal.vaultWei);
      setPendingWithdrawText(cachedBal.pendingText);
      setHasLoadedBalances(true);
    }
    setScreen('home');
  };

  const resetSettingsModalState = () => {
    setSettingsTab('menu');
    setSettingsPw('');
    setSettingsPwShow(false);
    setSettingsSecretUnlocked(false);
    setCopiedSecret(null);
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
    setShowFundSheet(false);
    setShowNotificationsSheet(false);
    setShowSettingsSheet(false);
    resetSettingsModalState();
  };

  const handleResetWalletConfirm = () => {
    resetAllWalletData();
    setWallet(null);
    setSentList([]);
    setInbox([]);
    setNotifications([]);
    setUnlocked(false);
    setShowSettingsSheet(false);
    resetSettingsModalState();
  };

  const handleKeypadPress = (key: string) => {
    setSendStatus(null);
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
    const srcWei = sendMode === 'offline' ? vaultWei : eoaWei;
    if (srcWei > 0n) {
      setAmountInput(Number(formatEther(srcWei)).toFixed(4));
    } else {
      setAmountInput('0.0005');
    }
  };

  const handleSendSubmit = async () => {
    if (!wallet) return;
    setSendStatus(null);

    if (!isAddress(recipientInput.trim())) {
      showError('Enter a valid 0x wallet address.');
      return;
    }

    const parsedVal = parseEther(amountInput || '0');
    if (parsedVal <= 0n) {
      showError('Enter an amount greater than zero.');
      return;
    }

    if (sendMode === 'offline') {
      try {
        const expiry = BigInt(Math.floor(Date.now() / 1000) + 600);
        const payload = (await signVoucherOffline({
          privateKey: wallet.privateKey,
          vaultAddress: getVaultAddress(),
          chainId: CHAIN_ID,
          receiver: recipientInput.trim(),
          amountWei: parsedVal,
          nonce: BigInt(Date.now()),
          expiry,
        })) as VoucherPayload;

        saveSentVoucher(payload);
        setSentList(getSentVouchers());
        setNotifications(
          addNotification({
            kind: 'sent',
            title: `Offline payment signed (${amountInput} ETH)`,
            detail: `Signed for ${shortAddr(recipientInput.trim())}. Ready to share.`,
          })
        );
        setForgedPayload(payload);
      } catch (err) {
        showError(err);
      }
      return;
    }

    setSendBusy(true);
    try {
      const { publicClient, walletClient } = getOnlineClients();
      const hash = await walletClient.sendTransaction({
        to: getAddress(recipientInput.trim()),
        value: parsedVal,
      });
      await publicClient.waitForTransactionReceipt({ hash });
      setSendStatus({ ok: true, text: `Sent ${amountInput} ETH`, tx: hash });
      setNotifications(
        addNotification({
          kind: 'sent',
          title: `Sent ${amountInput} ETH`,
          detail: `Sent directly to ${shortAddr(recipientInput.trim())}.`,
        })
      );
      refreshBalances();
    } catch (err) {
      showError(err);
    } finally {
      setSendBusy(false);
    }
  };

  const handleLockEthSubmit = async () => {
    const valText = lockAmt.trim();
    let parsed = 0n;
    try {
      parsed = parseEther(valText || '0');
    } catch {
      showError('Enter an amount greater than zero.');
      return;
    }
    if (parsed <= 0n) {
      showError('Enter an amount greater than zero.');
      return;
    }
    setLockBusy(true);
    setLockSuccess(null);
    try {
      const { publicClient, walletClient } = getOnlineClients();
      const hash = await walletClient.writeContract({
        address: getVaultAddress() as `0x${string}`,
        abi: RELIC_VAULT_ABI,
        functionName: 'deposit',
        value: parsed,
      });
      await publicClient.waitForTransactionReceipt({ hash });
      setLockSuccess({ text: `Locked ${valText} ETH for offline use`, tx: hash });
      setNotifications(
        addNotification({
          kind: 'vault',
          title: `Locked ${valText} ETH in Vault`,
          detail: 'Available for offline payments.',
        })
      );
      refreshBalances();
    } catch (err) {
      showError(err);
    } finally {
      setLockBusy(false);
    }
  };

  const handleClaim = async (index: number) => {
    const entry = inbox[index];
    if (!entry) return;
    const p = entry.payload;
    setClaimingIndex(index);
    try {
      const { publicClient, walletClient } = getOnlineClients();
      const hash = await walletClient.writeContract({
        address: p.vault as `0x${string}`,
        abi: RELIC_VAULT_ABI,
        functionName: 'redeem',
        args: [
          {
            sender: p.voucher.sender,
            receiver: p.voucher.receiver,
            amount: BigInt(p.voucher.amount),
            nonce: BigInt(p.voucher.nonce),
            expiry: BigInt(p.voucher.expiry),
          },
          p.signature,
        ],
      });
      await publicClient.waitForTransactionReceipt({ hash });
      const updated = [...inbox];
      updated[index] = { ...entry, status: 'claimed', claimTx: hash };
      saveInbox(updated);
      setInbox(updated);
      setNotifications(
        addNotification({
          kind: 'received',
          title: `Claimed ${formatEther(BigInt(p.voucher.amount))} ETH`,
          detail: `Settled on-chain from ${shortAddr(p.voucher.sender)}.`,
        })
      );
      refreshBalances();
    } catch (err) {
      showError(err);
    } finally {
      setClaimingIndex(null);
    }
  };

  const handleRequestWithdraw = async (e: React.FormEvent) => {
    e.preventDefault();
    let parsed = 0n;
    try {
      parsed = parseEther(withdrawAmt.trim() || '0');
    } catch {
      showError('Enter an amount greater than zero.');
      return;
    }
    if (parsed <= 0n) {
      showError('Enter an amount greater than zero.');
      return;
    }
    setLockBusy(true);
    setLockSuccess(null);
    try {
      const { publicClient, walletClient } = getOnlineClients();
      const hash = await walletClient.writeContract({
        address: getVaultAddress() as `0x${string}`,
        abi: RELIC_VAULT_ABI,
        functionName: 'requestWithdraw',
        args: [parsed],
      });
      await publicClient.waitForTransactionReceipt({ hash });
      setLockSuccess({ text: `Unlock started for ${withdrawAmt.trim()} ETH (2m wait)`, tx: hash });
      setWithdrawAmt('');
      refreshBalances();
    } catch (err) {
      showError(err);
    } finally {
      setLockBusy(false);
    }
  };

  const handleExecuteWithdraw = async () => {
    setLockBusy(true);
    setLockSuccess(null);
    try {
      const { publicClient, walletClient } = getOnlineClients();
      const hash = await walletClient.writeContract({
        address: getVaultAddress() as `0x${string}`,
        abi: RELIC_VAULT_ABI,
        functionName: 'executeWithdraw',
      });
      await publicClient.waitForTransactionReceipt({ hash });
      setLockSuccess({ text: 'ETH moved back to your main wallet', tx: hash });
      setNotifications(
        addNotification({
          kind: 'vault',
          title: 'Vault ETH withdrawn',
          detail: 'Unlocked ETH returned to your main balance.',
        })
      );
      refreshBalances();
    } catch (err) {
      showError(err);
    } finally {
      setLockBusy(false);
    }
  };

  if (!mounted) {
    return <div className="min-h-screen bg-[#faf8f5]" />;
  }

  const totalEthText = hasLoadedBalances ? Number(formatEther(eoaWei + vaultWei)).toFixed(4) : '0.0000';
  const eoaText = hasLoadedBalances ? Number(formatEther(eoaWei)).toFixed(4) : '0.0000';
  const vaultText = hasLoadedBalances ? Number(formatEther(vaultWei)).toFixed(4) : '0.0000';
  const pendingInboxWei = inbox
    .filter((i) => i.status === 'pending')
    .reduce((acc, i) => acc + BigInt(i.payload.voucher.amount), 0n);
  const pendingEthText = Number(formatEther(pendingInboxWei)).toFixed(4);

  const combinedHistory = [
    ...inbox.map((entry, idx) => ({
      kind: 'received' as const,
      id: `in-${idx}`,
      title: entry.status === 'claimed' ? 'Claimed ETH' : 'Offline Payment',
      amount: formatEther(BigInt(entry.payload.voucher.amount)),
      time: entry.acceptedAt,
      status: entry.status,
      claimIdx: idx,
    })),
    ...sentList.map((entry, idx) => ({
      kind: 'sent' as const,
      id: `out-${idx}`,
      title: `To ${shortAddr(entry.payload.voucher.receiver)}`,
      amount: formatEther(BigInt(entry.payload.voucher.amount)),
      time: entry.createdAt,
      status: 'sent' as const,
      payload: entry.payload,
    })),
  ].sort((a, b) => b.time - a.time);

  return (
    <div
      className={
        isMobileView
          ? 'h-dvh overflow-hidden bg-[#faf8f5]'
          : 'min-h-dvh bg-[#efe8df] md:flex md:items-center md:justify-center md:p-6'
      }
    >
      {/* Desktop Mobile-Exclusive Handoff Card */}
      {!isMobileView && (
        <aside className="w-full max-w-[420px]">
          <Link
            href="/"
            className="mb-5 inline-flex items-center gap-2 text-[13.5px] font-semibold text-[#6b5e54] hover:text-[#1c1714]"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Relic Overview
          </Link>

          <div className="rounded-[24px] border border-[#e6ded4] bg-white p-7 shadow-[0_20px_48px_rgba(20,16,14,0.08)]">
            <span className="inline-flex rounded-full border border-[#e6ded4] bg-[#faf8f5] px-3 py-1 text-[11.5px] font-semibold text-[#7a543e]">
              Mobile App Experience
            </span>
            <h1 className="mt-4 text-[1.6rem] font-semibold leading-tight tracking-[-0.03em] text-[#1c1714]">
              Wallet creation &amp; opening is built for mobile
            </h1>
            <p className="mt-2.5 text-[13.5px] leading-relaxed text-[#6b5e54]">
              Open this link on your mobile browser to create or unlock your Relic wallet directly on your phone.
            </p>

            <div className="my-5 rounded-[16px] border border-[#e6ded4] bg-[#faf8f5] p-4 text-center">
              <div className="mx-auto mb-2.5 flex h-11 w-11 items-center justify-center rounded-[12px] bg-gradient-to-b from-[#6e4b37] to-[#472d1f] p-2 shadow-xs">
                <RelicLogo className="h-full w-full brightness-150" />
              </div>
              <div className="break-all font-mono-code text-[11.5px] text-[#52463e]">
                {mobileUrl}
              </div>
            </div>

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
              className={`w-full rounded-full py-2.5 text-[13px] font-semibold ${ROCK_BTN}`}
            >
              {copiedUrl ? 'Copied Mobile Link' : 'Copy Mobile Link'}
            </button>
          </div>
        </aside>
      )}

      {/* ==================== MOBILE APP SHELL (1:1 Frosted Aura Design) ==================== */}
      {isMobileView && (
        <>
          <TopErrorToast message={topError} onClose={() => setTopError(null)} />
          <div
            className="fixed inset-0 z-10 flex w-full flex-col overflow-hidden overscroll-none text-[#14100e]"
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
                  className="flex h-9 w-9 items-center justify-center rounded-full border border-white/80 bg-white/75 text-[#4a3022] shadow-xs backdrop-blur-md"
                >
                  <ChevronLeft className="h-4 w-4" />
                </Link>
                <span className="text-[13.5px] font-semibold text-[#52463e]">Relic Wallet</span>
                <div className="flex h-9 w-9 items-center justify-center rounded-[11px] bg-gradient-to-b from-[#6e4b37] to-[#472d1f] p-1.5 shadow-sm">
                  <RelicLogo className="h-full w-full brightness-150" />
                </div>
              </header>
              <WalletOnboardingWizard onWalletReady={handleWalletReady} onError={showError} />
            </>
          ) : (
            <>
              {/* ==================== SCREEN 1: HOME ==================== */}
              {screen === 'home' && (
                <div className="flex-1 overflow-y-auto overscroll-contain px-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-4">
                  {/* Top Bar: Greeting + Settings (left of Bell) + Bell + Relic Stone Logo */}
                  <header className="flex h-11 shrink-0 items-center justify-between">
                    <div>
                      <div className="text-[11.5px] font-medium text-[#7c6a5e]">
                        Hi there, Welcome to
                      </div>
                      <div className="text-[14.5px] font-bold tracking-tight text-[#14100e]">
                        Relic Wallet
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        id="btn-open-settings"
                        type="button"
                        aria-label="Settings"
                        onClick={openSettingsSheet}
                        className="flex h-9 w-9 items-center justify-center rounded-full border border-white/80 bg-white/75 text-[#4a3022] shadow-xs backdrop-blur-md transition active:scale-95"
                      >
                        <Settings className="h-4 w-4" />
                      </button>

                      <button
                        id="btn-open-notifications"
                        type="button"
                        aria-label="Notifications"
                        onClick={openNotificationsSheet}
                        className="relative flex h-9 w-9 items-center justify-center rounded-full border border-white/80 bg-white/75 text-[#4a3022] shadow-xs backdrop-blur-md transition active:scale-95"
                      >
                        <Bell className="h-4 w-4" />
                        {notifications.some((n) => !n.read) && (
                          <span className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-[#7a543e]" />
                        )}
                      </button>

                      <Link
                        href="/"
                        aria-label="Relic home"
                        className="flex h-9 w-9 items-center justify-center rounded-[11px] bg-gradient-to-b from-[#6e4b37] to-[#472d1f] p-1.5 shadow-sm"
                      >
                        <RelicLogo className="h-full w-full brightness-150" />
                      </Link>
                    </div>
                  </header>

                  {/* Unified Balance Card (with sparkline, real ETH diamond, copyable address, tap for Balance overview) */}
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => setScreen('balance')}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') setScreen('balance');
                    }}
                    className="mt-4 flex cursor-pointer items-center justify-between gap-3 rounded-[26px] border border-white/85 bg-white/75 px-5 py-5 shadow-[0_12px_32px_rgba(28,23,20,0.06)] backdrop-blur-xl transition active:scale-[0.99]"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-[12px] font-semibold text-[#7c6a5e]">Balance</span>
                        <span className="rounded-full bg-[#eed8b8] px-2.5 py-0.5 text-[10px] font-semibold text-[#5c3d2c]">
                          {isOnline ? 'Offline Ready' : 'Offline Mode'}
                        </span>
                      </div>

                      <div
                        id="home-total-balance"
                        className="mt-2 flex items-center gap-1.5 text-[2.05rem] font-bold leading-none tracking-[-0.04em] tabular-nums text-[#14100e]"
                      >
                        <EthSymbol className="h-6 w-6 shrink-0 text-[#6e4b37]" />
                        <span>{totalEthText}</span>
                      </div>

                      <button
                        type="button"
                        onClick={async (e) => {
                          e.stopPropagation();
                          if (!wallet) return;
                          const ok = await copyTextSafe(wallet.account.address);
                          if (!ok) {
                            window.prompt('Copy wallet address:', wallet.account.address);
                            return;
                          }
                          setCopiedAddr(true);
                          setTimeout(() => setCopiedAddr(false), 1200);
                        }}
                        className="mt-2.5 inline-flex items-center gap-1.5 rounded-full bg-white/90 px-2.5 py-1 font-mono-code text-[11px] font-medium text-[#6b5e54] shadow-xs"
                      >
                        <span id="wallet-address">
                          {wallet ? shortAddr(wallet.account.address) : ''}
                        </span>
                        {copiedAddr ? (
                          <Check className="h-3 w-3 text-[#2e6f40]" />
                        ) : (
                          <Copy className="h-3 w-3 text-[#7a543e]" />
                        )}
                      </button>
                    </div>

                    <div className="flex shrink-0 flex-col items-end gap-2">
                      <svg className="h-12 w-28" viewBox="0 0 140 42" fill="none">
                        <path
                          d="M2 30 C22 28, 36 16, 56 22 C76 28, 92 8, 114 14 C126 17, 134 10, 138 8"
                          stroke="#6E4B37"
                          strokeWidth="1.9"
                          strokeLinecap="round"
                        />
                        <path
                          d="M2 24 C24 34, 48 28, 72 20 C94 13, 116 26, 138 18"
                          stroke="#C49A6C"
                          strokeWidth="1.4"
                          strokeLinecap="round"
                        />
                      </svg>
                      <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-[#7a543e]">
                        <span>View Details</span>
                        <ChevronRight className="h-3 w-3" />
                      </span>
                    </div>
                  </div>

                  {/* 3-Button Action Row: Send | Lock | Receive */}
                  <div className="mt-4 grid grid-cols-3 items-center gap-2.5">
                    <button
                      id="btn-home-send"
                      type="button"
                      onClick={() => {
                        setSendMode('offline');
                        setSendStatus(null);
                        setScreen('send');
                      }}
                      className="flex flex-col items-center justify-center gap-1 rounded-[20px] border border-white/85 bg-white/75 py-3 text-[12.5px] font-semibold text-[#14100e] shadow-xs backdrop-blur-md transition active:scale-[0.98]"
                    >
                      <ArrowUpRight className="h-4 w-4 text-[#6e4b37]" />
                      <span>Send</span>
                    </button>

                    <button
                      id="btn-home-lock"
                      type="button"
                      onClick={() => {
                        setLockTab('lock');
                        setLockSuccess(null);
                        setScreen('lock');
                      }}
                      className="flex flex-col items-center justify-center gap-1 rounded-[20px] border border-white/85 bg-white/75 py-3 text-[12.5px] font-semibold text-[#14100e] shadow-xs backdrop-blur-md transition active:scale-[0.98]"
                    >
                      <LockKeyhole className="h-4 w-4 text-[#6e4b37]" />
                      <span>Lock</span>
                    </button>

                    <button
                      id="btn-home-receive"
                      type="button"
                      onClick={() => setScreen('receive')}
                      className="flex flex-col items-center justify-center gap-1 rounded-[20px] border border-white/85 bg-white/75 py-3 text-[12.5px] font-semibold text-[#14100e] shadow-xs backdrop-blur-md transition active:scale-[0.98]"
                    >
                      <ArrowDown className="h-4 w-4 text-[#6e4b37]" />
                      <span>Receive</span>
                    </button>
                  </div>

                  {/* Centered Overview Pill */}
                  <div className="mt-5 flex justify-center">
                    <span className="rounded-full border border-white/80 bg-white/75 px-3.5 py-0.5 text-[10.5px] font-semibold text-[#7c6a5e]">
                      Recent Activity
                    </span>
                  </div>

                  {/* Clean Recent History Rows */}
                  <div className="mt-3 space-y-2">
                    {combinedHistory.length === 0 ? (
                      <div className="rounded-[20px] border border-white/85 bg-white/75 px-4 py-4 text-center text-[12px] text-[#7c6a5e] backdrop-blur-md">
                        No payments yet. Tap <strong>Lock</strong> to add funds or <strong>Send</strong> to pay offline.
                      </div>
                    ) : (
                      combinedHistory.slice(0, 4).map((item) => (
                        <div
                          key={item.id}
                          onClick={() => {
                            if (item.kind === 'sent' && 'payload' in item && item.payload) {
                              setForgedPayload(item.payload);
                            } else if (item.kind === 'received' && item.status === 'pending') {
                              handleClaim(item.claimIdx);
                            }
                          }}
                          className="flex cursor-pointer items-center justify-between rounded-[20px] border border-white/85 bg-white/75 px-3.5 py-2.5 shadow-xs backdrop-blur-md"
                        >
                          <div className="flex items-center gap-3">
                            <div
                              className={`flex h-9 w-9 items-center justify-center rounded-full ${
                                item.kind === 'received'
                                  ? 'bg-[#e7efe7] text-[#2e6f40]'
                                  : 'bg-[#f4ebe3] text-[#7a543e]'
                              }`}
                            >
                              {item.kind === 'received' ? (
                                <RelicReceivedIcon className="h-4.5 w-4.5" />
                              ) : (
                                <RelicSentIcon className="h-4.5 w-4.5" />
                              )}
                            </div>
                            <div>
                              <div className="text-[13.5px] font-semibold text-[#14100e]">
                                {item.title}
                              </div>
                              <div className="text-[10.5px] text-[#8d7d71]">
                                {formatShortTime(item.time)}
                              </div>
                            </div>
                          </div>

                          <div className="text-right">
                            <div className="inline-flex items-center gap-1 text-[13.5px] font-bold tabular-nums text-[#14100e]">
                              <span>{item.kind === 'received' ? '+' : '-'}{item.amount}</span>
                              <EthSymbol className="h-3.5 w-3.5 text-[#6e4b37]" />
                            </div>
                            <div className="text-[10px] font-medium text-[#7a543e]">
                              {item.kind === 'received' && item.status === 'pending'
                                ? 'Tap to claim'
                                : 'Tap for voucher'}
                            </div>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}

              {/* ==================== SCREEN 2: BALANCE & ANALYTICS (1:1 Center Phone) ==================== */}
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
                    <div className="flex h-9 w-9 items-center justify-center rounded-[11px] bg-gradient-to-b from-[#6e4b37] to-[#472d1f] p-1.5 shadow-sm">
                      <RelicLogo className="h-full w-full brightness-150" />
                    </div>
                  </header>

                  <div className="mt-5 text-center">
                    <div className="inline-flex items-center justify-center gap-2 text-[2.3rem] font-bold leading-none tracking-[-0.04em] tabular-nums text-[#14100e]">
                      <EthSymbol className="h-7 w-7 text-[#6e4b37]" />
                      <span>{totalEthText}</span>
                    </div>
                    <div className="mt-2 flex justify-center">
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#eed8b8] px-3 py-0.5 text-[11px] font-semibold text-[#5c3d2c]">
                        <EthSymbol className="h-3 w-3" />
                        <span>{vaultText} locked offline</span>
                      </span>
                    </div>
                  </div>

                  {/* Vertical Bar Matrix + Dual Curve + Floating Needle (1:1 Center Phone) */}
                  <div className="relative mt-5">
                    <div className="flex h-28 items-end justify-between gap-1 px-1 opacity-45">
                      {CHART_BARS.map((h, i) => (
                        <div
                          key={i}
                          className="w-1.5 rounded-t-full bg-white/90"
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
                        d="M0 78 C46 72, 74 58, 114 70 C158 82, 198 86, 240 62 C272 44, 298 62, 320 48"
                        stroke="#593A29"
                        strokeWidth="1.6"
                        strokeOpacity="0.7"
                      />
                      <path
                        d="M0 64 C48 68, 86 84, 134 74 C180 64, 212 88, 256 76 C284 68, 304 54, 320 60"
                        stroke="#B88759"
                        strokeWidth="1.5"
                      />
                      <line x1="238" y1="24" x2="238" y2="110" stroke="#593A29" strokeWidth="1.6" />
                      <circle cx="238" cy="63" r="4.5" fill="#ffffff" stroke="#593A29" strokeWidth="2.5" />
                    </svg>

                    <span className="absolute right-[13%] top-1 inline-flex items-center gap-1 rounded-lg bg-[#593a29] px-2.5 py-0.5 font-mono-code text-[10px] font-semibold text-white">
                      <EthSymbol className="h-2.5 w-2.5" />
                      {vaultText}
                    </span>

                    <div className="mt-2 grid grid-cols-7 text-center text-[10px] text-[#7c6a5e]">
                      {WEEK_DAYS.map((d) => (
                        <div
                          key={d.num}
                          className={d.active ? 'font-bold text-[#14100e]' : ''}
                        >
                          <div>{d.num}</div>
                          <div>{d.label}</div>
                        </div>
                      ))}
                    </div>

                    <div className="mt-2.5 flex justify-center">
                      <span className="rounded-full bg-white/90 px-3.5 py-0.5 text-[10.5px] font-semibold text-[#52463e] shadow-xs">
                        This Week
                      </span>
                    </div>
                  </div>

                  {/* Frosted Asset Rows (1:1 Center Phone Bottom) */}
                  <div className="mt-4 space-y-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        setSendMode('onchain');
                        setScreen('send');
                      }}
                      className="flex w-full items-center justify-between rounded-[20px] border border-white/85 bg-white/75 px-4 py-3 text-left shadow-xs backdrop-blur-md"
                    >
                      <div className="flex items-center gap-3">
                        <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#f3ede6] text-[#6e4b37]">
                          <EthSymbol className="h-4.5 w-4.5" />
                        </div>
                        <div>
                          <div className="text-[13.5px] font-semibold">Spendable Balance</div>
                          <div className="text-[11px] text-[#8d7d71]">Ready to send or lock</div>
                        </div>
                      </div>
                      <div className="inline-flex items-center gap-1 text-[14px] font-bold tabular-nums">
                        <EthSymbol className="h-3.5 w-3.5 text-[#6e4b37]" />
                        <span>{eoaText}</span>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setLockTab('unlock');
                        setLockSuccess(null);
                        setScreen('lock');
                      }}
                      className="flex w-full items-center justify-between rounded-[20px] border border-white/85 bg-white/75 px-4 py-3 text-left shadow-xs backdrop-blur-md"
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
                      <div className="inline-flex items-center gap-1 text-[14px] font-bold tabular-nums text-[#7a543e]">
                        <EthSymbol className="h-3.5 w-3.5" />
                        <span>{vaultText}</span>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setScreen('receive')}
                      className="flex w-full items-center justify-between rounded-[20px] border border-white/85 bg-white/75 px-4 py-3 text-left shadow-xs backdrop-blur-md"
                    >
                      <div className="flex items-center gap-3">
                        <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#f3ede6] text-[#6e4b37]">
                          <PendingSealIcon className="h-4.5 w-4.5" />
                        </div>
                        <div>
                          <div className="text-[13.5px] font-semibold">Pending Payments</div>
                          <div className="text-[11px] text-[#8d7d71]">Ready to claim</div>
                        </div>
                      </div>
                      <div className="inline-flex items-center gap-1 text-[14px] font-bold tabular-nums">
                        <span>+{pendingEthText}</span>
                        <EthSymbol className="h-3.5 w-3.5 text-[#6e4b37]" />
                      </div>
                    </button>
                  </div>
                </div>
              )}

              {/* ==================== SCREEN 3: SEND (Simple & Custom) ==================== */}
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
                      <div className="flex h-9 w-9 items-center justify-center rounded-[11px] bg-gradient-to-b from-[#6e4b37] to-[#472d1f] p-1.5 shadow-sm">
                        <RelicLogo className="h-full w-full brightness-150" />
                      </div>
                    </header>

                    {/* Frosted Amount Card + Max Pill */}
                    <div className="mt-4 flex items-center justify-between rounded-[24px] border border-white/85 bg-white/70 px-5 py-5 shadow-xs backdrop-blur-xl">
                      <div className="flex items-center gap-1.5">
                        <EthSymbol className="h-6 w-6 text-[#6e4b37]" />
                        <span
                          id="keypad-amount-display"
                          className="text-[2.15rem] font-bold leading-none tracking-[-0.04em] tabular-nums text-[#14100e]"
                        >
                          {amountInput}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={handleMaxPress}
                        className="rounded-xl bg-white px-3 py-1 text-[11.5px] font-semibold text-[#4a3022] shadow-xs"
                      >
                        Max
                      </button>
                    </div>

                    {/* Custom Frosted Source + Receiver Transfer Card */}
                    <div className="mt-3 rounded-[22px] border border-white/85 bg-white/75 p-3 shadow-xs backdrop-blur-md">
                      {/* Source Switcher: Offline Vault | Main Wallet */}
                      <div className="grid grid-cols-2 gap-1.5 rounded-[14px] bg-[#f4efe9] p-1">
                        <button
                          id="btn-send-from-vault"
                          type="button"
                          onClick={() => setSendMode('offline')}
                          className={`rounded-[11px] py-1.5 text-[11.5px] font-semibold transition ${
                            sendMode === 'offline' ? ROCK_BTN : 'text-[#6b5e54]'
                          }`}
                        >
                          Offline Vault
                        </button>
                        <button
                          id="btn-send-from-wallet"
                          type="button"
                          onClick={() => setSendMode('onchain')}
                          className={`rounded-[11px] py-1.5 text-[11.5px] font-semibold transition ${
                            sendMode === 'onchain' ? ROCK_BTN : 'text-[#6b5e54]'
                          }`}
                        >
                          Main Wallet
                        </button>
                      </div>

                      {/* Receiver Address Input + Live Available */}
                      <div className="mt-2.5 flex items-center gap-2 rounded-[14px] border border-[#e6ded4] bg-white px-3 py-2.5">
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-[#7c6a5e]">
                          To
                        </span>
                        <input
                          id="forge-to"
                          type="text"
                          value={recipientInput}
                          onChange={(e) => setRecipientInput(e.target.value)}
                          placeholder="0x receiver address"
                          autoComplete="off"
                          className="min-w-0 flex-1 bg-transparent font-mono-code text-[12px] text-[#14100e] outline-none placeholder:text-[#9a887a]"
                        />
                      </div>

                      <div className="mt-2 flex items-center justify-between px-1 text-[11px] text-[#7c6a5e]">
                        <span>{sendMode === 'offline' ? 'Works offline' : 'Direct transfer'}</span>
                        <span className="inline-flex items-center gap-1 font-semibold tabular-nums text-[#593a29]">
                          <span>Available:</span>
                          <EthSymbol className="h-3 w-3" />
                          <span>{sendMode === 'offline' ? vaultText : eoaText}</span>
                        </span>
                      </div>
                    </div>

                    {sendStatus?.ok && (
                      <div className="mt-2.5 rounded-[14px] border border-[#2e6f40]/35 bg-[#e6f3e8] px-3 py-2 text-center text-[11.5px] text-[#214f2d]">
                        <div>{sendStatus.text}</div>
                        {sendStatus.tx && (
                          <a
                            href={`${EXPLORER_URL}/tx/${sendStatus.tx}`}
                            target="_blank"
                            rel="noreferrer"
                            className="font-semibold text-[#593a29] underline"
                          >
                            View Transaction
                          </a>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Frosted White 3x4 Keypad + Rock-Brown Bottom Swipe/Tap Bar */}
                  <div className="mt-3">
                    <div className="grid grid-cols-3 gap-2">
                      {['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', 'back'].map((k) => (
                        <button
                          key={k}
                          type="button"
                          onClick={() => handleKeypadPress(k)}
                          className="rounded-[16px] border border-white/85 bg-white/75 py-3 text-[19px] font-semibold tabular-nums text-[#14100e] shadow-xs backdrop-blur-md transition active:scale-95 active:bg-white"
                        >
                          {k === 'back' ? '⌫' : k}
                        </button>
                      ))}
                    </div>

                    {/* Swipe or Tap Action Pill */}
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
                      className="relative mt-2.5 flex cursor-pointer items-center justify-between rounded-[20px] border border-white bg-white/85 p-1.5 shadow-sm backdrop-blur-md select-none"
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
                      <span className="flex items-center pr-2 text-[#9b8d80]">
                        <ChevronRight className="h-3.5 w-3.5" />
                        <ChevronRight className="-ml-1.5 h-3.5 w-3.5 opacity-70" />
                        <ChevronRight className="-ml-1.5 h-3.5 w-3.5 opacity-40" />
                      </span>
                    </div>
                  </div>
                </div>
              )}

              {/* ==================== SCREEN 3B: DEDICATED MINIMAL LOCK ETH FLOW ==================== */}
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
                      <div className="flex h-9 w-9 items-center justify-center rounded-[11px] bg-gradient-to-b from-[#6e4b37] to-[#472d1f] p-1.5 shadow-sm">
                        <RelicLogo className="h-full w-full brightness-150" />
                      </div>
                    </header>

                    {/* Custom Relic Vault Conduit Graphic */}
                    <div className="mt-5 rounded-[26px] border border-white/85 bg-white/75 p-4 shadow-[0_12px_28px_rgba(71,45,31,0.06)] backdrop-blur-xl">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex-1 rounded-[18px] bg-[#faf8f5] p-3 text-center">
                          <div className="text-[10.5px] font-medium text-[#7c6a5e]">Main Wallet</div>
                          <div className="mt-1 inline-flex items-center justify-center gap-1 text-[15px] font-bold tabular-nums text-[#14100e]">
                            <EthSymbol className="h-3.5 w-3.5 text-[#6e4b37]" />
                            <span>{eoaText}</span>
                          </div>
                        </div>

                        {/* Custom Sculpted Relic Conduit Arrow */}
                        <div className="flex shrink-0 items-center justify-center px-1">
                          <svg width="56" height="32" viewBox="0 0 56 32" fill="none" aria-hidden="true">
                            <defs>
                              <linearGradient id="conduitGrad" x1="4" y1="16" x2="52" y2="16" gradientUnits="userSpaceOnUse">
                                <stop offset="0%" stopColor={lockTab === 'lock' ? '#D6B89C' : '#6E4B37'} />
                                <stop offset="50%" stopColor="#6E4B37" />
                                <stop offset="100%" stopColor={lockTab === 'lock' ? '#6E4B37' : '#D6B89C'} />
                              </linearGradient>
                            </defs>
                            <rect x="2" y="13.5" width="52" height="5" rx="2.5" fill="url(#conduitGrad)" opacity="0.35" />
                            <rect x="14" y="5" width="28" height="22" rx="11" fill="#FAF8F5" stroke="#DFD2C3" strokeWidth="1.2" />
                            <rect x="17" y="8" width="22" height="16" rx="8" fill="#593A29" />
                            {lockTab === 'lock' ? (
                              <>
                                <path d="M23.5 12L27.5 16L23.5 20" stroke="#FAF8F5" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" opacity="0.55" />
                                <path d="M29 12L33 16L29 20" stroke="#FAF8F5" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
                              </>
                            ) : (
                              <>
                                <path d="M32.5 12L28.5 16L32.5 20" stroke="#FAF8F5" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" opacity="0.55" />
                                <path d="M27 12L23 16L27 20" stroke="#FAF8F5" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
                              </>
                            )}
                          </svg>
                        </div>

                        <div className="flex-1 rounded-[18px] bg-[#f4ebe2] p-3 text-center">
                          <div className="text-[10.5px] font-medium text-[#6b442b]">Offline Vault</div>
                          <div className="mt-1 inline-flex items-center justify-center gap-1 text-[15px] font-bold tabular-nums text-[#593a29]">
                            <EthSymbol className="h-3.5 w-3.5" />
                            <span>{vaultText}</span>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Clean 2-Tab Selector: Lock ETH | Unlock ETH */}
                    <div className="mt-4 grid grid-cols-2 gap-1.5 rounded-[18px] border border-white/85 bg-white/65 p-1.5 backdrop-blur-md">
                      <button
                        id="tab-lock-eth"
                        type="button"
                        onClick={() => {
                          setLockTab('lock');
                          setLockSuccess(null);
                        }}
                        className={`flex items-center justify-center gap-1.5 rounded-[14px] py-2.5 text-[12.5px] font-semibold transition ${
                          lockTab === 'lock' ? ROCK_BTN : 'text-[#6b5e54]'
                        }`}
                      >
                        <LockKeyhole className="h-3.5 w-3.5" />
                        Lock ETH
                      </button>
                      <button
                        id="tab-unlock-eth"
                        type="button"
                        onClick={() => {
                          setLockTab('unlock');
                          setLockSuccess(null);
                        }}
                        className={`flex items-center justify-center gap-1.5 rounded-[14px] py-2.5 text-[12.5px] font-semibold transition ${
                          lockTab === 'unlock' ? ROCK_BTN : 'text-[#6b5e54]'
                        }`}
                      >
                        <Unlock className="h-3.5 w-3.5" />
                        Unlock ETH
                      </button>
                    </div>

                    {lockTab === 'lock' ? (
                      <div className="mt-4 rounded-[24px] border border-white/85 bg-white/75 p-4 shadow-xs backdrop-blur-xl">
                        <div className="flex items-center justify-between">
                          <span className="text-[12px] font-semibold text-[#52463e]">
                            Amount to lock offline
                          </span>
                          <span className="text-[11px] text-[#7c6a5e]">Instant deposit</span>
                        </div>

                        <div className="mt-3 flex items-center justify-between rounded-[18px] border border-[#e6ded4] bg-white px-4 py-3.5">
                          <input
                            id="input-lock-amount"
                            type="number"
                            step="any"
                            min="0.000001"
                            value={lockAmt}
                            onChange={(e) => {
                              setLockAmt(e.target.value);
                              setLockSuccess(null);
                            }}
                            placeholder="0.005"
                            className="w-full bg-transparent text-[1.75rem] font-bold tracking-[-0.03em] tabular-nums text-[#14100e] outline-none"
                          />
                          <EthSymbol className="ml-2 h-5 w-5 shrink-0 text-[#7a543e]" />
                        </div>

                        <div className="mt-3 grid grid-cols-4 gap-2">
                          {['0.001', '0.005', '0.01', 'Max'].map((preset) => (
                            <button
                              key={preset}
                              type="button"
                              onClick={() => {
                                if (preset === 'Max') {
                                  setLockAmt(eoaWei > 0n ? Number(formatEther(eoaWei)).toFixed(4) : '0.005');
                                } else {
                                  setLockAmt(preset);
                                }
                              }}
                              className="rounded-[12px] border border-[#e6ded4] bg-[#faf8f5] py-1.5 text-[11.5px] font-semibold text-[#593a29] transition active:scale-95"
                            >
                              {preset}
                            </button>
                          ))}
                        </div>

                        {eoaWei === 0n && (
                          <div className="mt-3 flex items-center justify-between rounded-[14px] bg-[#f4ebe2] px-3 py-2 text-[11.5px] text-[#5c3d2c]">
                            <span>Wallet balance is 0 ETH</span>
                            <button
                              type="button"
                              onClick={() => setShowFundSheet(true)}
                              className="rounded-full bg-[#7a543e] px-2.5 py-1 text-[10.5px] font-semibold text-white"
                            >
                              Get Free ETH
                            </button>
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="mt-4 rounded-[24px] border border-white/85 bg-white/75 p-4 shadow-xs backdrop-blur-xl">
                        <div className="flex items-center justify-between rounded-[14px] bg-[#faf8f5] px-3.5 py-2.5">
                          <span className="text-[11.5px] text-[#7c6a5e]">Unlock Status</span>
                          <span className="text-[12px] font-semibold text-[#4a3022]">
                            {pendingWithdrawText}
                          </span>
                        </div>

                        <form id="form-unlock-eth" onSubmit={handleRequestWithdraw} className="mt-3 space-y-3">
                          <div className="flex items-center justify-between rounded-[18px] border border-[#e6ded4] bg-white px-4 py-3">
                            <input
                              type="number"
                              step="any"
                              min="0.000001"
                              value={withdrawAmt}
                              onChange={(e) => {
                                setWithdrawAmt(e.target.value);
                                setLockSuccess(null);
                              }}
                              placeholder="Amount to unlock"
                              className="w-full bg-transparent text-[1.45rem] font-bold tracking-[-0.03em] tabular-nums text-[#14100e] outline-none"
                            />
                            <EthSymbol className="ml-2 h-4.5 w-4.5 shrink-0 text-[#7a543e]" />
                          </div>

                          <div className="grid grid-cols-2 gap-2">
                            <button
                              type="submit"
                              disabled={lockBusy}
                              className={`rounded-[16px] py-3 text-[12.5px] font-semibold disabled:opacity-50 ${ROCK_BTN}`}
                            >
                              Start 2m Unlock
                            </button>
                            <button
                              type="button"
                              disabled={lockBusy}
                              onClick={handleExecuteWithdraw}
                              className="rounded-[16px] border border-[#7a543e]/35 bg-white py-3 text-[12.5px] font-semibold text-[#593a29] disabled:opacity-50"
                            >
                              Withdraw Now
                            </button>
                          </div>
                        </form>
                      </div>
                    )}

                    {lockSuccess && (
                      <div className="mt-3 rounded-[16px] border border-[#2e6f40]/35 bg-[#e6f3e8] px-3.5 py-2.5 text-center text-[12px] font-medium text-[#214f2d]">
                        <div>{lockSuccess.text}</div>
                        {lockSuccess.tx && (
                          <a
                            href={`${EXPLORER_URL}/tx/${lockSuccess.tx}`}
                            target="_blank"
                            rel="noreferrer"
                            className="font-semibold text-[#593a29] underline"
                          >
                            View Transaction
                          </a>
                        )}
                      </div>
                    )}
                  </div>

                  {lockTab === 'lock' && (
                    <div className="mt-4 pt-2">
                      <button
                        id="btn-lock-submit"
                        type="button"
                        disabled={lockBusy}
                        onClick={handleLockEthSubmit}
                        className={`w-full rounded-[18px] py-3.5 text-[14px] font-semibold disabled:opacity-50 ${ROCK_BTN}`}
                      >
                        {lockBusy ? 'Locking ETH...' : 'Lock ETH for Offline'}
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* ==================== SCREEN 4: RECEIVE (Address Only, Simple Custom Design) ==================== */}
              {screen === 'receive' && wallet && (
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
                      <div className="flex h-9 w-9 items-center justify-center rounded-[11px] bg-gradient-to-b from-[#6e4b37] to-[#472d1f] p-1.5 shadow-sm">
                        <RelicLogo className="h-full w-full brightness-150" />
                      </div>
                    </header>

                    {/* Custom Frosted Relic Address Card */}
                    <div className="mt-6 overflow-hidden rounded-[28px] border border-white/85 bg-white/80 shadow-[0_16px_38px_rgba(71,45,31,0.08)] backdrop-blur-xl">
                      <div className="flex items-center justify-between border-b border-[#ede5dc] bg-gradient-to-r from-[#f7efe6] via-[#fbf7f2] to-[#eef2f5] px-5 py-4">
                        <div className="flex items-center gap-2.5">
                          <div className="flex h-9 w-9 items-center justify-center rounded-[12px] bg-gradient-to-b from-[#6e4b37] to-[#472d1f] p-2 text-white shadow-xs">
                            <EthSymbol className="h-full w-full" />
                          </div>
                          <div>
                            <div className="text-[13px] font-bold text-[#14100e]">Wallet Address</div>
                            <div className="text-[11px] text-[#7c6a5e]">Robinhood Testnet</div>
                          </div>
                        </div>
                        <span className="rounded-full bg-[#eed8b8] px-2.5 py-0.5 text-[10px] font-semibold text-[#5c3d2c]">
                          Copy &amp; Share
                        </span>
                      </div>

                      <div className="p-5 text-center">
                        <p className="text-[12px] text-[#6b5e54]">
                          Share this address to receive ETH cleanly to your wallet.
                        </p>

                        <div
                          id="receive-full-address"
                          className="mt-4 break-all rounded-[18px] border border-[#e6ded4] bg-[#faf8f5] px-4 py-4 font-mono-code text-[13px] font-medium leading-relaxed tracking-wide text-[#14100e] select-all"
                        >
                          {wallet.account.address}
                        </div>

                        <button
                          id="btn-receive-copy-addr"
                          type="button"
                          onClick={async () => {
                            const ok = await copyTextSafe(wallet.account.address);
                            if (!ok) {
                              window.prompt('Copy wallet address:', wallet.account.address);
                              return;
                            }
                            setCopiedAddr(true);
                            setTimeout(() => setCopiedAddr(false), 1400);
                          }}
                          className={`mt-4 inline-flex w-full items-center justify-center gap-2 rounded-[18px] py-3.5 text-[14px] font-semibold ${ROCK_BTN}`}
                        >
                          {copiedAddr ? (
                            <Check className="h-4 w-4 text-[#b7e4c7]" />
                          ) : (
                            <Copy className="h-4 w-4" />
                          )}
                          <span>{copiedAddr ? 'Address Copied' : 'Copy Address'}</span>
                        </button>
                      </div>
                    </div>

                    {inbox.length > 0 && (
                      <div className="mt-5">
                        <div className="mb-2 px-1 text-[12px] font-semibold text-[#7c6a5e]">
                          Pending Claims
                        </div>
                        <div className="space-y-2">
                          {inbox.map((entry, idx) => {
                            const expired =
                              BigInt(entry.payload.voucher.expiry) <=
                              BigInt(Math.floor(Date.now() / 1000));
                            const status =
                              entry.status === 'claimed'
                                ? 'Claimed'
                                : expired
                                  ? 'Expired'
                                  : 'Ready';
                            return (
                              <div
                                key={`${entry.payload.fingerprint}-${idx}`}
                                className="flex items-center justify-between rounded-[18px] border border-white/85 bg-white/80 p-3 backdrop-blur-md"
                              >
                                <div>
                                  <div className="inline-flex items-center gap-1 text-[13px] font-bold tabular-nums">
                                    <EthSymbol className="h-3.5 w-3.5 text-[#6e4b37]" />
                                    <span>{formatEther(BigInt(entry.payload.voucher.amount))}</span>
                                  </div>
                                  <div className="text-[11px] text-[#7c6a5e]">
                                    From {shortAddr(entry.payload.voucher.sender)} · {status}
                                  </div>
                                </div>
                                {entry.status !== 'claimed' && !expired && (
                                  <button
                                    type="button"
                                    disabled={claimingIndex === idx}
                                    onClick={() => handleClaim(idx)}
                                    className="rounded-full bg-[#7a543e] px-3 py-1 text-[11px] font-semibold text-white"
                                  >
                                    {claimingIndex === idx ? '...' : 'Claim'}
                                  </button>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>

                  <a
                    href={FAUCET_URL}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-4 flex w-full items-center justify-center gap-1.5 rounded-[16px] border border-white/85 bg-white/75 py-3 text-[12.5px] font-semibold text-[#593a29] backdrop-blur-md"
                  >
                    <span>Need testnet funds? Get free ETH</span>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </div>
              )}

              {/* ==================== SHEETS ==================== */}
              {/* SIGNED OFFLINE PAYMENT SHEET */}
              {forgedPayload && (
                <div
                  id="forge-result"
                  className="absolute inset-0 z-30 flex items-end bg-[#14100e]/55 backdrop-blur-[2px]"
                >
                  <div className="w-full rounded-t-[28px] bg-white p-5 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="text-[11px] font-semibold uppercase tracking-wider text-[#7c6a5e]">
                          Signed Offline Payment
                        </div>
                        <div
                          id="forge-fingerprint"
                          className="font-mono-code text-[15px] font-bold text-[#7a543e]"
                        >
                          {forgedPayload.fingerprint}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setForgedPayload(null)}
                        className="flex h-8 w-8 items-center justify-center rounded-full bg-[#faf8f5]"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="my-4 rounded-[18px] bg-[#faf8f5] p-4 text-center">
                      <div className="inline-flex items-center justify-center gap-1.5 text-[1.4rem] font-bold tabular-nums text-[#14100e]">
                        <EthSymbol className="h-5 w-5 text-[#6e4b37]" />
                        <span>{formatEther(BigInt(forgedPayload.voucher.amount))}</span>
                      </div>
                      <div className="mt-1 text-[12px] text-[#6b5e54]">
                        For <span className="font-mono-code font-semibold text-[#14100e]">{shortAddr(forgedPayload.voucher.receiver)}</span>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={async () => {
                          const raw = encodeVoucherPayload(forgedPayload);
                          const ok = await copyTextSafe(raw);
                          if (!ok) {
                            window.prompt('Copy signed payment code:', raw);
                            return;
                          }
                          setCopiedVoucher(true);
                          setTimeout(() => setCopiedVoucher(false), 1200);
                        }}
                        className={`inline-flex items-center justify-center gap-1.5 rounded-[14px] py-2.5 text-[12.5px] font-semibold ${ROCK_BTN}`}
                      >
                        <Copy className="h-3.5 w-3.5" />
                        {copiedVoucher ? 'Copied Code' : 'Copy Code'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const blob = new Blob([encodeVoucherPayload(forgedPayload)], {
                            type: 'application/json',
                          });
                          const url = URL.createObjectURL(blob);
                          const a = document.createElement('a');
                          a.href = url;
                          a.download = `${forgedPayload.fingerprint}.relic.json`;
                          a.click();
                          URL.revokeObjectURL(url);
                        }}
                        className="inline-flex items-center justify-center gap-1.5 rounded-[14px] border border-[#e6ded4] bg-[#faf8f5] py-2.5 text-[12.5px] font-semibold text-[#593a29]"
                      >
                        <span>Save Voucher</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* FUND WALLET SHEET */}
              {showFundSheet && wallet && (
                <div className="absolute inset-0 z-30 flex items-end bg-[#14100e]/55 backdrop-blur-[2px]">
                  <div className="w-full rounded-t-[28px] bg-white p-5 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
                    <div className="flex items-center justify-between">
                      <h3 className="text-[16px] font-bold">Fund Your Wallet</h3>
                      <button
                        type="button"
                        onClick={() => setShowFundSheet(false)}
                        className="flex h-8 w-8 items-center justify-center rounded-full bg-[#faf8f5]"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                    <p className="mt-1 text-[12px] text-[#6b5e54]">
                      Send Robinhood Testnet ETH to your address or claim 0.01 ETH free from the faucet.
                    </p>

                    <div className="my-4 rounded-[16px] bg-[#faf8f5] p-3.5 text-center">
                      <div className="break-all font-mono-code text-[12px] font-medium text-[#14100e]">
                        {wallet.account.address}
                      </div>
                    </div>

                    <div className="space-y-2">
                      <button
                        type="button"
                        onClick={async () => {
                          const ok = await copyTextSafe(wallet.account.address);
                          if (!ok) {
                            window.prompt('Copy wallet address:', wallet.account.address);
                            return;
                          }
                          setCopiedAddr(true);
                          setTimeout(() => setCopiedAddr(false), 1200);
                        }}
                        className={`w-full rounded-[14px] py-2.5 text-[13px] font-semibold ${ROCK_BTN}`}
                      >
                        {copiedAddr ? 'Address Copied' : 'Copy Address'}
                      </button>
                      <a
                        href={FAUCET_URL}
                        target="_blank"
                        rel="noreferrer"
                        className="flex w-full items-center justify-center gap-1.5 rounded-[14px] border border-[#e6ded4] bg-[#faf8f5] py-2.5 text-[13px] font-semibold text-[#593a29]"
                      >
                        <span>Open Testnet Faucet</span>
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    </div>
                  </div>
                </div>
              )}

              {/* NOTIFICATIONS SHEET */}
              {showNotificationsSheet && (
                <div className="absolute inset-0 z-30 flex items-end bg-[#14100e]/55 backdrop-blur-[2px]">
                  <div className="max-h-[82dvh] w-full overflow-y-auto rounded-t-[28px] bg-white p-5">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <RelicBellCrestIcon className="h-4.5 w-4.5 text-[#7a543e]" />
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
                        <div className="rounded-[18px] bg-[#faf8f5] p-6 text-center">
                          <div className="mx-auto mb-2.5 flex h-11 w-11 items-center justify-center rounded-full bg-[#efe6dc] text-[#7a543e]">
                            <RelicBellCrestIcon className="h-5 w-5" />
                          </div>
                          <p className="text-[12.5px] font-medium text-[#52463e]">
                            No activity alerts yet
                          </p>
                          <p className="mt-1 text-[11.5px] text-[#7c6a5e]">
                            Alerts for ETH received, offline payments sent, and vault moves appear here.
                          </p>
                        </div>
                      ) : (
                        notifications.map((item) => {
                          const Icon =
                            item.kind === 'received'
                              ? RelicReceivedIcon
                              : item.kind === 'sent'
                                ? RelicSentIcon
                                : item.kind === 'vault'
                                  ? RelicVaultMoveIcon
                                  : RelicSecurityIcon;
                          const iconTint =
                            item.kind === 'received'
                              ? 'bg-[#e8f2ea] text-[#2e6f40]'
                              : item.kind === 'sent'
                                ? 'bg-[#f4ebe2] text-[#6e4b37]'
                                : 'bg-[#efe6dc] text-[#593a29]';
                          return (
                            <div
                              key={item.id}
                              className="flex items-start gap-3 rounded-[16px] border border-[#f0e9df] bg-[#faf8f5] p-3"
                            >
                              <div
                                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${iconTint}`}
                              >
                                <Icon className="h-4.5 w-4.5" />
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
                          );
                        })
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* SETTINGS SHEET (Recovery Phrase, Private Key behind Password + Options) */}
              {showSettingsSheet && wallet && (
                <div className="absolute inset-0 z-30 flex items-end bg-[#14100e]/55 backdrop-blur-[2px]">
                  <div className="max-h-[88dvh] w-full overflow-y-auto rounded-t-[28px] bg-white p-5">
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
                              setPwChangeOk(false);
                            }}
                            className="flex h-8 w-8 items-center justify-center rounded-full bg-[#faf8f5]"
                          >
                            <ArrowLeft className="h-4 w-4" />
                          </button>
                        ) : (
                          <Settings className="h-4 w-4 text-[#7a543e]" />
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
                            <div className="text-[10.5px] font-semibold uppercase tracking-wider text-[#7c6a5e]">
                              Active Account
                            </div>
                            <div className="mt-0.5 font-mono-code text-[12.5px] font-semibold text-[#14100e]">
                              {shortAddr(wallet.account.address)}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={async () => {
                              const ok = await copyTextSafe(wallet.account.address);
                              if (!ok) {
                                window.prompt('Copy wallet address:', wallet.account.address);
                                return;
                              }
                              setCopiedAddr(true);
                              setTimeout(() => setCopiedAddr(false), 1200);
                            }}
                            className="inline-flex items-center gap-1 rounded-full bg-white px-3 py-1.5 text-[11px] font-semibold text-[#7a543e] shadow-xs"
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
                            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-white text-[#7a543e]">
                              <Shield className="h-4 w-4" />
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
                            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-white text-[#7a543e]">
                              <KeyRound className="h-4 w-4" />
                            </div>
                            <div>
                              <div className="text-[13px] font-semibold text-[#14100e]">
                                Export Private Key
                              </div>
                              <div className="text-[11px] text-[#7c6a5e]">
                                Reveal wallet key after confirming password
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
                            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-white text-[#593a29]">
                              <LockKeyhole className="h-4 w-4" />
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
                            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-white text-[#2e6f40]">
                              <Globe className="h-4 w-4" />
                            </div>
                            <div>
                              <div className="text-[13px] font-semibold text-[#14100e]">
                                Network &amp; Safety
                              </div>
                              <div className="text-[11px] text-[#7c6a5e]">
                                Robinhood Testnet · {swStatus}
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
                            <p className="text-[12.5px] leading-relaxed text-[#52463e]">
                              Confirm your wallet password to view your{' '}
                              {settingsTab === 'phrase' ? '12-word recovery phrase' : 'private key'}.
                            </p>
                            <div className="relative">
                              <input
                                id="input-settings-confirm-pw"
                                type={settingsPwShow ? 'text' : 'password'}
                                value={settingsPw}
                                onChange={(e) => setSettingsPw(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    if (verifyWalletPassword(settingsPw)) {
                                      setSettingsSecretUnlocked(true);
                                      setSettingsPw('');
                                    } else {
                                      showError('Incorrect password. Please try again.');
                                    }
                                  }
                                }}
                                placeholder="Enter your password"
                                autoComplete="current-password"
                                className="w-full rounded-[12px] border border-[#e6ded4] bg-white py-2.5 pl-3 pr-9 text-[13.5px] text-[#14100e] outline-none focus:border-[#7a543e]"
                              />
                              <button
                                type="button"
                                onClick={() => setSettingsPwShow((v) => !v)}
                                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#7c6a5e]"
                              >
                                {settingsPwShow ? (
                                  <EyeOff className="h-4 w-4" />
                                ) : (
                                  <Eye className="h-4 w-4" />
                                )}
                              </button>
                            </div>
                            <button
                              id="btn-settings-confirm-pw"
                              type="button"
                              onClick={() => {
                                if (verifyWalletPassword(settingsPw)) {
                                  setSettingsSecretUnlocked(true);
                                  setSettingsPw('');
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
                                <div className="grid grid-cols-3 gap-2 rounded-[18px] bg-[#faf8f5] p-3">
                                  {wallet.mnemonic.split(' ').map((word, idx) => (
                                    <div
                                      key={`${idx}-${word}`}
                                      className="flex items-center gap-1.5 rounded-[10px] border border-[#ede5dc] bg-white px-2 py-1.5"
                                    >
                                      <span className="text-[10px] font-semibold text-[#9a887a]">
                                        {idx + 1}.
                                      </span>
                                      <span className="font-mono-code text-[11.5px] font-medium text-[#14100e]">
                                        {word}
                                      </span>
                                    </div>
                                  ))}
                                </div>
                                <button
                                  id="btn-settings-copy-phrase"
                                  type="button"
                                  onClick={async () => {
                                    if (!wallet.mnemonic) return;
                                    const ok = await copyTextSafe(wallet.mnemonic);
                                    if (!ok) {
                                      window.prompt('Copy your 12-word phrase:', wallet.mnemonic);
                                      return;
                                    }
                                    setCopiedSecret('phrase');
                                    setTimeout(() => setCopiedSecret(null), 1500);
                                  }}
                                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-[14px] bg-[#7a543e] py-2.5 text-[13px] font-semibold text-white"
                                >
                                  {copiedSecret === 'phrase' ? (
                                    <Check className="h-4 w-4" />
                                  ) : (
                                    <Copy className="h-4 w-4" />
                                  )}
                                  {copiedSecret === 'phrase'
                                    ? 'Copied 12-Word Phrase'
                                    : 'Copy 12-Word Phrase'}
                                </button>
                              </>
                            ) : (
                              <div className="rounded-[16px] bg-[#faf8f5] p-4 text-[12.5px] text-[#52463e]">
                                This wallet was opened using a private key, so no 12-word recovery phrase is stored on this device.
                              </div>
                            )}
                          </div>
                        ) : (
                          <div className="space-y-3">
                            <div className="rounded-[18px] bg-[#faf8f5] p-3.5">
                              <div className="text-[10.5px] font-semibold uppercase tracking-wider text-[#7c6a5e]">
                                Wallet Private Key
                              </div>
                              <div
                                id="settings-revealed-pk"
                                className="mt-1.5 break-all font-mono-code text-[11.5px] text-[#14100e]"
                              >
                                {wallet.privateKey}
                              </div>
                            </div>
                            <button
                              id="btn-settings-copy-pk"
                              type="button"
                              onClick={async () => {
                                const ok = await copyTextSafe(wallet.privateKey);
                                if (!ok) {
                                  window.prompt('Copy your private key:', wallet.privateKey);
                                  return;
                                }
                                setCopiedSecret('key');
                                setTimeout(() => setCopiedSecret(null), 1500);
                              }}
                              className="inline-flex w-full items-center justify-center gap-1.5 rounded-[14px] bg-[#7a543e] py-2.5 text-[13px] font-semibold text-white"
                            >
                              {copiedSecret === 'key' ? (
                                <Check className="h-4 w-4" />
                              ) : (
                                <Copy className="h-4 w-4" />
                              )}
                              {copiedSecret === 'key' ? 'Copied Private Key' : 'Copy Private Key'}
                            </button>
                          </div>
                        )}
                      </div>
                    )}

                    {settingsTab === 'password' && (
                      <div className="mt-4 space-y-2.5 rounded-[18px] bg-[#faf8f5] p-4">
                        <input
                          id="input-change-cur-pw"
                          type="password"
                          value={curPw}
                          onChange={(e) => {
                            setCurPw(e.target.value);
                            setPwChangeOk(false);
                          }}
                          placeholder="Current password"
                          autoComplete="current-password"
                          className="w-full rounded-[12px] border border-[#e6ded4] bg-white px-3 py-2.5 text-[13px] outline-none"
                        />
                        <input
                          id="input-change-new-pw"
                          type="password"
                          value={nextPw}
                          onChange={(e) => {
                            setNextPw(e.target.value);
                            setPwChangeOk(false);
                          }}
                          placeholder="New password (at least 8 characters)"
                          autoComplete="new-password"
                          className="w-full rounded-[12px] border border-[#e6ded4] bg-white px-3 py-2.5 text-[13px] outline-none"
                        />
                        <input
                          id="input-change-confirm-pw"
                          type="password"
                          value={nextPwConfirm}
                          onChange={(e) => {
                            setNextPwConfirm(e.target.value);
                            setPwChangeOk(false);
                          }}
                          placeholder="Confirm new password"
                          autoComplete="new-password"
                          className="w-full rounded-[12px] border border-[#e6ded4] bg-white px-3 py-2.5 text-[13px] outline-none"
                        />
                        {pwChangeOk && (
                          <p className="text-[12px] font-medium text-[#2e6f40]">
                            Password updated cleanly.
                          </p>
                        )}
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
                            Robinhood Testnet ({CHAIN_ID})
                          </span>
                        </div>
                        <div className="flex items-center justify-between rounded-[14px] bg-[#faf8f5] px-3.5 py-2.5 text-[12.5px]">
                          <span className="text-[#7c6a5e]">Local Database</span>
                          <span className="font-semibold text-[#593a29]">{dbEngine}</span>
                        </div>
                        <div className="flex items-center justify-between rounded-[14px] bg-[#faf8f5] px-3.5 py-2.5 text-[12.5px]">
                          <span className="text-[#7c6a5e]">Offline Support</span>
                          <span className="font-semibold text-[#2e6f40]">{swStatus}</span>
                        </div>
                        <div className="flex items-center justify-between rounded-[14px] bg-[#faf8f5] px-3.5 py-2.5 text-[12.5px]">
                          <span className="text-[#7c6a5e]">Vault Safety Wait</span>
                          <span className="font-semibold text-[#14100e]">2 minutes</span>
                        </div>
                        <div className="rounded-[14px] bg-[#faf8f5] px-3.5 py-2.5 text-[12px]">
                          <div className="text-[#7c6a5e]">Vault Contract</div>
                          <div className="mt-0.5 break-all font-mono-code text-[11px] text-[#14100e]">
                            {getVaultAddress()}
                          </div>
                        </div>
                      </div>
                    )}

                    {settingsTab === 'reset' && (
                      <div className="mt-4 space-y-3 rounded-[18px] bg-[#faf8f5] p-4">
                        <p className="text-[12.5px] leading-relaxed text-[#52463e]">
                          Make sure you have saved your 12-word phrase or private key before switching wallets on this phone.
                        </p>
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() => setSettingsTab('menu')}
                            className="rounded-[12px] border border-[#e6ded4] bg-white py-2.5 text-[12.5px] font-semibold"
                          >
                            Cancel
                          </button>
                          <button
                            id="btn-confirm-reset-wallet"
                            type="button"
                            onClick={handleResetWalletConfirm}
                            className="rounded-[12px] bg-[#a33b2e] py-2.5 text-[12.5px] font-semibold text-white"
                          >
                            Remove &amp; Switch
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
        </>
      )}
    </div>
  );
}
