'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  Trash2,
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
  robinhoodTestnet,
  signVoucherOffline,
} from '@shared/voucher.mjs';
import {
  type BalanceHistoryPoint,
  type InboxEntry,
  type SentEntry,
  type VoucherPayload,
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
  getSentVouchers,
  getVaultAddress,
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
  saveSentVoucher,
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
  EthSymbol,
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
  'bg-gradient-to-b from-[#6e4b37] via-[#593a29] to-[#472d1f] text-[#faf8f5] border border-[#8a644d]/40 shadow-[inset_0_1px_0_rgba(255,244,232,0.22),0_10px_22px_rgba(71,45,31,0.24)] transition active:scale-[0.985]';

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
  return `${addr.slice(0, 6)}...${addr.slice(-4)}`;
}

function formatShortTime(ts: number) {
  return new Date(ts).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
  });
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

  // Center Rabby-Style Transaction Modal
  const [txModal, setTxModal] = useState<CenterModalState | null>(null);

  // Sheets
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

  // Dedicated Vault / Lock Flow
  const [lockTab, setLockTab] = useState<'lock' | 'unlock'>('lock');
  const [lockAmt, setLockAmt] = useState('0.005');
  const [lockBusy, setLockBusy] = useState(false);

  // Notifications
  const [notifications, setNotifications] = useState<WalletNotification[]>([]);

  // Send Screen
  const [amountInput, setAmountInput] = useState('0.000');
  const [amountPristine, setAmountPristine] = useState(true);
  const [recipientInput, setRecipientInput] = useState('');
  const [resolvedRecipient, setResolvedRecipient] = useState<{
    username?: string;
    address?: `0x${string}`;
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
  const [claimingRelic, setClaimingRelic] = useState(false);

  // Data & Balances
  const [sentList, setSentList] = useState<SentEntry[]>([]);
  const [inbox, setInbox] = useState<InboxEntry[]>([]);
  const [balanceHistory, setBalanceHistory] = useState<BalanceHistoryPoint[]>([]);

  const [eoaWei, setEoaWei] = useState<bigint>(0n);
  const [vaultWei, setVaultWei] = useState<bigint>(0n);
  const [hasLoadedBalances, setHasLoadedBalances] = useState(false);
  const [pendingWithdrawText, setPendingWithdrawText] = useState('None');
  const [withdrawAmt, setWithdrawAmt] = useState('');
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
          setSentList(getSentVouchers());
          setInbox(getInbox());
          setNotifications(getNotifications());
          setBalanceHistory(getBalanceHistory());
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

  const refreshLiveState = useCallback(async () => {
    if (!wallet) return;

    // 1. Always keep local DB snapshots up to date even offline
    if (!isOnline) {
      setSentList(getSentVouchers());
      setInbox(getInbox());
      return;
    }

    const activeUsername = getSavedUsername();
    if (activeUsername) {
      void saveAndRegisterUsername(activeUsername, wallet.account.address);
    }

    // 2. Flush any Relics created while offline & pull incoming Relics
    void flushRelicOutbox();
    syncIncomingRelicsFromServer(wallet.account.address).then(
      ({ inbox: updatedInbox, newlyArrived, storageMode }) => {
        setInbox(updatedInbox);
        if (storageMode) setCloudMode(storageMode);
        for (const item of newlyArrived) {
        const amtText = Number(formatEther(BigInt(item.payload.voucher.amount))).toFixed(4);
        setNotifications(
          addNotification({
            kind: 'received',
            title: `New Relic waiting`,
            detail: `${amtText} ETH ready to open.`,
          })
        );
      }
    });

    // 3. Live on-chain contract status & balances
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
              detail: 'Funds arrived in your wallet.',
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
      setBalanceHistory(getBalanceHistory());
    } catch {
      // Offline resilient: retain last cached state
    }
  }, [getOnlineClients, isOnline, wallet]);

  // Live polling across all screens (online + offline refresh)
  useEffect(() => {
    if (!unlocked) return;
    refreshLiveState();
    const timer = setInterval(() => {
      refreshLiveState();
    }, 6000);
    return () => clearInterval(timer);
  }, [unlocked, screen, isOnline, refreshLiveState]);

  // Live username / address lookup while typing recipient in Send
  useEffect(() => {
    const raw = recipientInput.trim();
    if (!raw) {
      setResolvedRecipient({ verified: false });
      return;
    }
    if (isAddress(raw)) {
      setResolvedRecipient({ address: getAddress(raw), verified: false });
      return;
    }
    const clean = normalizeUsername(raw);
    if (clean.length < 3) {
      setResolvedRecipient({ verified: false });
      return;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      const hit = await lookupRecipientUsername(clean);
      if (cancelled) return;
      if (hit.found && hit.address) {
        setResolvedRecipient({
          username: hit.username,
          address: hit.address,
          verified: true,
        });
      } else {
        setResolvedRecipient({ verified: false });
      }
    }, 180);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [recipientInput]);

  const handleWalletReady = (
    readyWallet: WalletRecord,
    _mode: 'created' | 'imported' | 'unlocked'
  ) => {
    setWallet(readyWallet);
    setUnlocked(true);
    setUsername(getSavedUsername());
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

  const handleSaveMissingUsername = async () => {
    if (!wallet || usernameBusy) return;
    setUsernameBusy(true);
    try {
      const res = await saveAndRegisterUsername(promptUsername, wallet.account.address);
      if (!res.ok) {
        showError(res.error || 'Enter a valid username.');
        return;
      }
      setUsername(res.username);
      setPromptUsername('');
    } finally {
      setUsernameBusy(false);
    }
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
    const srcWei = !isOnline ? vaultWei : eoaWei;
    if (srcWei > 0n) {
      const exact = formatEther(srcWei);
      const parts = exact.split('.');
      setAmountInput(parts[1] ? `${parts[0]}.${parts[1].slice(0, 6)}` : parts[0]);
    } else {
      setAmountInput('0.000');
    }
  };

  const handleSendSubmit = async () => {
    if (!wallet || sendBusy) return;

    const rawDest = recipientInput.trim();
    let targetAddr: `0x${string}` | null = null;
    let targetLabel = '';

    if (isAddress(rawDest)) {
      targetAddr = getAddress(rawDest);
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
      showError('Enter a valid username or address.');
      return;
    }

    let parsedVal = 0n;
    try {
      parsedVal = parseEther(amountInput || '0');
    } catch {
      showError('Enter an amount greater than zero.');
      return;
    }
    if (parsedVal <= 0n) {
      showError('Enter an amount greater than zero.');
      return;
    }

    const numEth = Number(formatEther(parsedVal));
    const autoOfflineRelic = !isOnline;

    if (autoOfflineRelic) {
      setSendBusy(true);
      try {
        const expiry = BigInt(Math.floor(Date.now() / 1000) + 600);
        const payload = (await signVoucherOffline({
          privateKey: wallet.privateKey,
          vaultAddress: getVaultAddress(),
          chainId: CHAIN_ID,
          receiver: targetAddr,
          amountWei: parsedVal,
          nonce: BigInt(Date.now()),
          expiry,
        })) as VoucherPayload;

        const saved = saveSentVoucher(payload, {
          receiverUsername: resolvedRecipient.username,
        });
        setSentList(getSentVouchers());
        void syncRelicSendAndOutbox(saved);

        const curEoaNum = Number(formatEther(eoaWei));
        const curVaultNum = Number(formatEther(vaultWei));
        const adjVaultNum = Math.max(0, curVaultNum - numEth);
        setBalanceHistory(recordBalancePoint(curEoaNum + adjVaultNum, adjVaultNum));

        setNotifications(
          addNotification({
            kind: 'sent',
            title: `${saved.relicName} sent`,
            detail: `${amountInput} ETH sent to ${targetLabel}.`,
          })
        );

        setTxModal({
          status: 'success',
          kind: 'relic',
          title: 'Relic Sent',
          relicName: saved.relicName,
          amountText: amountInput,
          amountEth: numEth,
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
      title: 'Sending ETH',
      amountText: amountInput,
      recipientLabel: targetLabel,
      subtitle: 'Waiting for confirmation...',
    });
    try {
      const { publicClient, walletClient } = getOnlineClients();
      const hash = await walletClient.sendTransaction({
        to: targetAddr,
        value: parsedVal,
      });
      await publicClient.waitForTransactionReceipt({ hash });
      setNotifications(
        addNotification({
          kind: 'sent',
          title: `Sent ${amountInput} ETH`,
          detail: `Delivered to ${targetLabel}.`,
        })
      );
      setTxModal({
        status: 'success',
        kind: 'send',
        title: 'Transfer Confirmed',
        amountText: amountInput,
        recipientLabel: targetLabel,
        subtitle: 'Settled on Robinhood Testnet.',
      });
      refreshLiveState();
    } catch (err) {
      setTxModal(null);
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
    setTxModal({
      status: 'pending',
      kind: 'lock',
      title: 'Locking ETH',
      amountText: valText,
      subtitle: 'Securing funds in Offline Vault...',
    });
    try {
      const { publicClient, walletClient } = getOnlineClients();
      const hash = await walletClient.writeContract({
        address: getVaultAddress() as `0x${string}`,
        abi: RELIC_VAULT_ABI,
        functionName: 'deposit',
        value: parsed,
      });
      await publicClient.waitForTransactionReceipt({ hash });
      setNotifications(
        addNotification({
          kind: 'vault',
          title: `Locked ${valText} ETH`,
          detail: 'Ready for offline Relic transfers.',
        })
      );
      setTxModal({
        status: 'success',
        kind: 'lock',
        title: 'Balance Locked',
        amountText: valText,
        subtitle: 'Ready to send Relics offline.',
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

    // Crack Stage 2 -> 3: Shatter open and claim!
    setCrackStage(3);
    const p = entry.payload;
    const amtText = Number(formatEther(BigInt(p.voucher.amount))).toFixed(4);
    setClaimingRelic(true);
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
      updated[idx] = { ...entry, status: 'claimed', claimTx: hash };
      saveInbox(updated);
      setInbox(updated);
      void markServerRelicClaimed(entry.id, hash);

      setRevealedAmountText(amtText);
      setNotifications(
        addNotification({
          kind: 'received',
          title: `Received +${amtText} ETH`,
          detail: 'Claimed into your wallet.',
        })
      );
      setTxModal({
        status: 'success',
        kind: 'claim',
        title: 'Relic Claimed',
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
    const amtLabel = withdrawAmt.trim();
    setLockBusy(true);
    setTxModal({
      status: 'pending',
      kind: 'unlock',
      title: 'Starting Unlock',
      amountText: amtLabel,
      subtitle: 'Preparing 2-minute safety exit...',
    });
    try {
      const { publicClient, walletClient } = getOnlineClients();
      const hash = await walletClient.writeContract({
        address: getVaultAddress() as `0x${string}`,
        abi: RELIC_VAULT_ABI,
        functionName: 'requestWithdraw',
        args: [parsed],
      });
      await publicClient.waitForTransactionReceipt({ hash });
      setWithdrawAmt('');
      setTxModal({
        status: 'success',
        kind: 'unlock',
        title: 'Unlock Started',
        amountText: amtLabel,
        subtitle: 'Withdraw after the 2-minute safety wait.',
      });
      refreshLiveState();
    } catch (err) {
      setTxModal(null);
      showError(err);
    } finally {
      setLockBusy(false);
    }
  };

  const handleExecuteWithdraw = async () => {
    setLockBusy(true);
    setTxModal({
      status: 'pending',
      kind: 'withdraw',
      title: 'Withdrawing ETH',
      subtitle: 'Moving unlocked funds to Main Wallet...',
    });
    try {
      const { publicClient, walletClient } = getOnlineClients();
      const hash = await walletClient.writeContract({
        address: getVaultAddress() as `0x${string}`,
        abi: RELIC_VAULT_ABI,
        functionName: 'executeWithdraw',
      });
      await publicClient.waitForTransactionReceipt({ hash });
      setNotifications(
        addNotification({
          kind: 'vault',
          title: 'Vault ETH withdrawn',
          detail: 'Unlocked ETH returned to Main Wallet.',
        })
      );
      setTxModal({
        status: 'success',
        kind: 'withdraw',
        title: 'Withdrawal Complete',
        subtitle: 'ETH moved back to your Main Wallet.',
      });
      refreshLiveState();
    } catch (err) {
      setTxModal(null);
      showError(err);
    } finally {
      setLockBusy(false);
    }
  };

  if (!mounted) {
    return <div className="min-h-screen bg-[#faf8f5]" />;
  }

  const formatEthBalance = (wei: bigint): string => {
    if (wei <= 0n) return '0.000';
    const num = Number(formatEther(wei));
    if (num < 0.0001) return '<0.0001';
    const fixed4 = num.toFixed(4);
    return fixed4.endsWith('0') ? num.toFixed(3) : fixed4;
  };

  const totalEthText = hasLoadedBalances ? formatEthBalance(eoaWei + vaultWei) : '0.000';
  const eoaText = hasLoadedBalances ? formatEthBalance(eoaWei) : '0.000';
  const vaultText = hasLoadedBalances ? formatEthBalance(vaultWei) : '0.000';
  const pendingRelics = inbox.filter((i) => i.status === 'pending');
  const pendingInboxWei = pendingRelics.reduce(
    (acc, i) => acc + BigInt(i.payload.voucher.amount),
    0n
  );
  const pendingEthText = formatEthBalance(pendingInboxWei);

  // Live Balance Graph data (updated both online & offline via IndexedDB snapshots + pending activity)
  const liveTotalNum = Number(formatEther(eoaWei + vaultWei));
  const liveVaultNum = Number(formatEther(vaultWei));
  const effectiveSeries =
    balanceHistory.length >= 2
      ? balanceHistory
      : [
          { time: Date.now() - 3600_000, totalEth: liveTotalNum, vaultEth: liveVaultNum },
          { time: Date.now(), totalEth: liveTotalNum, vaultEth: liveVaultNum },
        ];
  const totalSeries = effectiveSeries.map((p) => p.totalEth);
  const vaultSeries = effectiveSeries.map((p) => p.vaultEth);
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
    ...inbox.map((entry, idx) => ({
      kind: 'received' as const,
      id: `in-${idx}`,
      title: entry.status === 'claimed' ? 'Received ETH' : entry.relicName || 'Incoming Relic',
      subtitle: entry.status === 'claimed' ? 'Settled' : 'Tap to open Relic',
      amount: Number(formatEther(BigInt(entry.payload.voucher.amount))).toFixed(4),
      time: entry.acceptedAt,
      status: entry.status,
      relicIdx: idx,
    })),
    ...sentList.map((entry, idx) => ({
      kind: 'sent' as const,
      id: `out-${idx}`,
      title: entry.relicName || 'Sent Relic',
      subtitle: entry.receiverUsername
        ? `To @${entry.receiverUsername}`
        : `To ${shortAddr(entry.payload.voucher.receiver)}`,
      amount: Number(formatEther(BigInt(entry.payload.voucher.amount))).toFixed(4),
      time: entry.createdAt,
      status: entry.status || 'pending',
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
      {/* Desktop Mobile-Exclusive Restriction Screen */}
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
                The Relic wallet experience is built exclusively for phones. Open this page on your mobile browser to access your wallet and crack Relics.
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
                    <div className="text-[13.5px] font-semibold text-[#14100e]">
                      Welcome
                    </div>
                    <div className="h-9 w-9" />
                  </header>

                  <div className="mt-10 text-center">
                    <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-[20px] border border-white/85 bg-white/80 shadow-sm">
                      <RelicCrystalNavIcon className="h-8 w-8" />
                    </div>
                    <h2 className="text-[1.45rem] font-bold tracking-[-0.03em] text-[#14100e]">
                      Choose your username
                    </h2>
                    <p className="mt-1.5 text-[13px] text-[#6b5e54]">
                      Set a unique handle before continuing so friends can send Relics to you cleanly.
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
                    {/* Top Bar: Extreme-Left Raw Logo + Centered Welcome + Right Settings & Bell */}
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
                          className="flex h-9 w-9 items-center justify-center rounded-full border border-white/80 bg-white/75 shadow-xs backdrop-blur-md transition active:scale-95"
                        >
                          <RelicGearIcon className="h-4.5 w-4.5" />
                        </button>

                        <button
                          id="btn-open-notifications"
                          type="button"
                          aria-label="Notifications"
                          onClick={openNotificationsSheet}
                          className="relative flex h-9 w-9 items-center justify-center rounded-full border border-white/80 bg-white/75 shadow-xs backdrop-blur-md transition active:scale-95"
                        >
                          <RelicBellSolidIcon className="h-4.5 w-4.5" />
                          {notifications.some((n) => !n.read) && (
                            <span className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-[#7a543e]" />
                          )}
                        </button>
                      </div>
                    </header>

                    {/* Unified Balance Card */}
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
                        <div className="text-[12px] font-semibold text-[#7c6a5e]">Balance</div>

                        <div
                          id="home-total-balance"
                          className="mt-2 flex items-center gap-1.5 text-[2.05rem] font-bold leading-none tracking-[-0.04em] tabular-nums text-[#14100e]"
                        >
                          <EthSymbol className="h-6 w-6 shrink-0 text-[#593a29]" />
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

                    {/* 4-Button Action Row: Send | Lock | Receive | Relics */}
                    <div className="mt-4 grid grid-cols-4 items-center gap-2">
                      <button
                        id="btn-home-send"
                        type="button"
                        onClick={() => {
                          setAmountInput('0.000');
                          setAmountPristine(true);
                          setScreen('send');
                        }}
                        className="flex flex-col items-center justify-center gap-1.5 rounded-[20px] border border-white/85 bg-white/75 py-3 text-[12px] font-semibold text-[#14100e] shadow-xs backdrop-blur-md transition active:scale-[0.98]"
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
                        className="flex flex-col items-center justify-center gap-1.5 rounded-[20px] border border-white/85 bg-white/75 py-3 text-[12px] font-semibold text-[#14100e] shadow-xs backdrop-blur-md transition active:scale-[0.98]"
                      >
                        <RelicLockIcon className="h-5 w-5" />
                        <span>Lock</span>
                      </button>

                      <button
                        id="btn-home-receive"
                        type="button"
                        onClick={() => setScreen('receive')}
                        className="flex flex-col items-center justify-center gap-1.5 rounded-[20px] border border-white/85 bg-white/75 py-3 text-[12px] font-semibold text-[#14100e] shadow-xs backdrop-blur-md transition active:scale-[0.98]"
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
                        className="relative flex flex-col items-center justify-center gap-1.5 rounded-[20px] border border-white/85 bg-white/75 py-3 text-[12px] font-semibold text-[#14100e] shadow-xs backdrop-blur-md transition active:scale-[0.98]"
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

                    {/* Clean Recent History Rows (Frosted Stone Badges + Custom Icons, zero green/canvas) */}
                    <div className="mt-3 space-y-2">
                      {combinedHistory.length === 0 ? (
                        <div className="rounded-[20px] border border-white/85 bg-white/75 px-4 py-4 text-center text-[12px] text-[#7c6a5e] backdrop-blur-md">
                          No activity yet. Tap <strong>Lock</strong> to add funds or <strong>Send</strong> to send a Relic.
                        </div>
                      ) : (
                        combinedHistory.slice(0, 4).map((item) => (
                          <div
                            key={item.id}
                            onClick={() => {
                              if (item.kind === 'received' && item.status === 'pending') {
                                setActiveRelicIndex(item.relicIdx);
                                setCrackStage(0);
                                setRevealedAmountText(null);
                                setScreen('relics');
                              }
                            }}
                            className="flex cursor-pointer items-center justify-between rounded-[20px] border border-white/85 bg-white/75 px-3.5 py-2.5 shadow-xs backdrop-blur-md"
                          >
                            <div className="flex items-center gap-3">
                              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[12px] border border-[#e6ded4] bg-[#f8f5f1]">
                                {item.kind === 'received' ? (
                                  <ActivityReceivedStoneIcon className="h-5 w-5" />
                                ) : (
                                  <ActivitySentStoneIcon className="h-5 w-5" />
                                )}
                              </div>
                              <div>
                                <div className="text-[13.5px] font-semibold text-[#14100e]">
                                  {item.title}
                                </div>
                                <div className="text-[10.5px] text-[#8d7d71]">
                                  {item.kind === 'received' && item.status === 'pending'
                                    ? item.subtitle
                                    : `${formatShortTime(item.time)} · ${item.subtitle}`}
                                </div>
                              </div>
                            </div>

                            <div className="text-right">
                              <div className="inline-flex items-center gap-1 text-[13.5px] font-bold tabular-nums text-[#14100e]">
                                <span>
                                  {item.kind === 'received' ? '+' : '-'}
                                  {item.amount}
                                </span>
                                <EthSymbol className="h-3.5 w-3.5 text-[#593a29]" />
                              </div>
                              <div className="text-[10px] font-medium text-[#7c6a5e]">
                                {item.kind === 'received' && item.status === 'pending'
                                  ? 'Pending'
                                  : 'Done'}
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
                      <div className="inline-flex items-center justify-center gap-2 text-[2.3rem] font-bold leading-none tracking-[-0.04em] tabular-nums text-[#14100e]">
                        <EthSymbol className="h-7 w-7 text-[#593a29]" />
                        <span>{totalEthText}</span>
                      </div>
                      <div className="mt-2 flex justify-center">
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#eed8b8] px-3 py-0.5 text-[11px] font-semibold text-[#5c3d2c]">
                          <EthSymbol className="h-3 w-3" />
                          <span>{vaultText} locked offline</span>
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
                        <EthSymbol className="h-2.5 w-2.5" />
                        {totalEthText}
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
                        <span className="rounded-full bg-white/90 px-3.5 py-0.5 text-[10.5px] font-semibold text-[#52463e] shadow-xs">
                          {isOnline ? 'Live Balance' : 'Offline Snapshot'}
                        </span>
                      </div>
                    </div>

                    {/* Asset Rows (Consistent Relic Branding, Custom Icons) */}
                    <div className="mt-4 space-y-2.5">
                      <button
                        type="button"
                        onClick={() => {
                          setAmountInput('0.000');
                          setAmountPristine(true);
                          setScreen('send');
                        }}
                        className="flex w-full items-center justify-between rounded-[20px] border border-white/85 bg-white/75 px-4 py-3 text-left shadow-xs backdrop-blur-md"
                      >
                        <div className="flex items-center gap-3">
                          <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#f3ede6] text-[#593a29]">
                            <EthSymbol className="h-4.5 w-4.5" />
                          </div>
                          <div>
                            <div className="text-[13.5px] font-semibold">Spendable Balance</div>
                            <div className="text-[11px] text-[#8d7d71]">Ready to send or lock</div>
                          </div>
                        </div>
                        <div className="inline-flex items-center gap-1 text-[14px] font-bold tabular-nums">
                          <EthSymbol className="h-3.5 w-3.5 text-[#593a29]" />
                          <span>{eoaText}</span>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setLockTab('unlock');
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
                        <div className="inline-flex items-center gap-1 text-[14px] font-bold tabular-nums text-[#593a29]">
                          <EthSymbol className="h-3.5 w-3.5" />
                          <span>{vaultText}</span>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => setScreen('relics')}
                        className="flex w-full items-center justify-between rounded-[20px] border border-white/85 bg-white/75 px-4 py-3 text-left shadow-xs backdrop-blur-md"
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
                          <span>+{pendingEthText}</span>
                          <EthSymbol className="h-3.5 w-3.5 text-[#593a29]" />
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
                      <div className="mt-4 flex items-center justify-between rounded-[24px] border border-white/85 bg-white/70 px-5 py-4 shadow-xs backdrop-blur-xl">
                        <div className="flex items-center gap-1.5">
                          <EthSymbol className="h-5 w-5 text-[#593a29]" />
                          <span
                            id="keypad-amount-display"
                            className="text-[2rem] font-bold leading-none tracking-[-0.04em] tabular-nums text-[#14100e]"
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

                      {/* Transfer Capsule: Single Destination Field + Smart Online/Offline Detection */}
                      <div className="mt-3 rounded-[22px] border border-white/85 bg-white/75 p-3 shadow-xs backdrop-blur-md">
                        <div className="flex items-center gap-2 rounded-[14px] border border-[#e6ded4] bg-white px-3 py-2.5">
                          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#7c6a5e]">
                            To
                          </span>
                          <input
                            id="forge-to"
                            type="text"
                            value={recipientInput}
                            onChange={(e) => setRecipientInput(e.target.value)}
                            placeholder="@username or 0x address"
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
                              className="inline-flex items-center gap-1.5 rounded-full border border-[#d9c7b6] px-2.5 py-0.5 text-[10.5px] font-semibold text-[#593a29]"
                              style={{
                                backgroundImage:
                                  'radial-gradient(#593a29 0.55px, transparent 0.55px), linear-gradient(135deg, #f5ede3 0%, #eadbc9 100%)',
                                backgroundSize: '6px 6px, 100% 100%',
                              }}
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
                            <EthSymbol className="h-3 w-3" />
                            <span>{!isOnline ? vaultText : eoaText}</span>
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
                            className="rounded-[16px] border border-white/85 bg-white/75 py-3 text-[19px] font-semibold tabular-nums text-[#14100e] shadow-xs backdrop-blur-md transition active:scale-95 active:bg-white"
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

                      <div className="mt-5 rounded-[26px] border border-white/85 bg-white/75 p-4 shadow-[0_12px_28px_rgba(71,45,31,0.06)] backdrop-blur-xl">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex-1 rounded-[18px] bg-[#faf8f5] p-3 text-center">
                            <div className="text-[10.5px] font-medium text-[#7c6a5e]">Main Wallet</div>
                            <div className="mt-1 inline-flex items-center justify-center gap-1 text-[15px] font-bold tabular-nums text-[#14100e]">
                              <EthSymbol className="h-3.5 w-3.5 text-[#593a29]" />
                              <span>{eoaText}</span>
                            </div>
                          </div>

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

                      <div className="mt-4 grid grid-cols-2 gap-1.5 rounded-[18px] border border-white/85 bg-white/65 p-1.5 backdrop-blur-md">
                        <button
                          id="tab-lock-eth"
                          type="button"
                          onClick={() => setLockTab('lock')}
                          className={`flex items-center justify-center gap-1.5 rounded-[14px] py-2.5 text-[12.5px] font-semibold transition ${
                            lockTab === 'lock' ? ROCK_BTN : 'text-[#6b5e54]'
                          }`}
                        >
                          <RelicLockIcon className="h-3.5 w-3.5" />
                          Lock ETH
                        </button>
                        <button
                          id="tab-unlock-eth"
                          type="button"
                          onClick={() => setLockTab('unlock')}
                          className={`flex items-center justify-center gap-1.5 rounded-[14px] py-2.5 text-[12.5px] font-semibold transition ${
                            lockTab === 'unlock' ? ROCK_BTN : 'text-[#6b5e54]'
                          }`}
                        >
                          <RelicUnlockIcon className="h-3.5 w-3.5" />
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
                              onChange={(e) => setLockAmt(e.target.value)}
                              placeholder="0.005"
                              className="w-full bg-transparent text-[1.75rem] font-bold tracking-[-0.03em] tabular-nums text-[#14100e] outline-none"
                            />
                            <EthSymbol className="ml-2 h-5 w-5 shrink-0 text-[#593a29]" />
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
                                onChange={(e) => setWithdrawAmt(e.target.value)}
                                placeholder="Amount to unlock"
                                className="w-full bg-transparent text-[1.45rem] font-bold tracking-[-0.03em] tabular-nums text-[#14100e] outline-none"
                              />
                              <EthSymbol className="ml-2 h-4.5 w-4.5 shrink-0 text-[#593a29]" />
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

                {/* ==================== SCREEN 4: RECEIVE (Address & Handle Only) ==================== */}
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
                        <div className="flex h-9 w-9 items-center justify-end">
                          <RelicLogo className="h-8 w-8" />
                        </div>
                      </header>

                      <div className="mt-6 overflow-hidden rounded-[28px] border border-white/85 bg-white/80 shadow-[0_16px_38px_rgba(71,45,31,0.08)] backdrop-blur-xl">
                        <div className="flex items-center justify-between border-b border-[#ede5dc] bg-gradient-to-r from-[#f7efe6] via-[#fbf7f2] to-[#eef2f5] px-5 py-4">
                          <div className="flex items-center gap-2.5">
                            <div className="flex h-9 w-9 items-center justify-center rounded-[12px] border border-white/90 bg-white/85 p-2 text-[#593a29] shadow-xs">
                              <EthSymbol className="h-full w-full" />
                            </div>
                            <div>
                              <div className="text-[13px] font-bold text-[#14100e]">@{username}</div>
                              <div className="text-[11px] text-[#7c6a5e]">Robinhood Testnet</div>
                            </div>
                          </div>
                          <span className="rounded-full bg-[#eed8b8] px-2.5 py-0.5 text-[10px] font-semibold text-[#5c3d2c]">
                            Copy &amp; Share
                          </span>
                        </div>

                        <div className="p-5 text-center">
                          <p className="text-[12px] text-[#6b5e54]">
                            Share your username or wallet address to receive Relics or ETH.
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
                              <Check className="h-4 w-4 text-[#f3e3d6]" />
                            ) : (
                              <Copy className="h-4 w-4" />
                            )}
                            <span>{copiedAddr ? 'Address Copied' : 'Copy Address'}</span>
                          </button>
                        </div>
                      </div>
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

                {/* ==================== SCREEN 5: RELICS (Tap-to-Crack & Open) ==================== */}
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
                        /* INTERACTIVE CRACK-TO-OPEN RELIC CHAMBER */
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
                              amountEth={Number(
                                formatEther(BigInt(inbox[activeRelicIndex].payload.voucher.amount))
                              )}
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
                                <EthSymbol className="h-6 w-6 text-[#593a29]" />
                                <span>{revealedAmountText}</span>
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
                            <ObsidianRelicStone amountEth={0} size="md" />
                          </div>
                          <h3 className="text-[15px] font-bold text-[#14100e]">No pending Relics</h3>
                          <p className="mt-1.5 text-[12.5px] text-[#7c6a5e]">
                            When someone sends a Relic to @{username}, it appears here ready to crack open.
                          </p>
                        </div>
                      ) : (
                        <div className="mt-5 space-y-2.5">
                          <p className="px-1 text-[12px] font-medium text-[#6b5e54]">
                            Tap any pending Relic below to crack it open and claim.
                          </p>
                          {inbox.map((entry, idx) => {
                            if (entry.status !== 'pending') return null;
                            const amtEth = Number(formatEther(BigInt(entry.payload.voucher.amount)));
                            return (
                              <button
                                key={entry.id || idx}
                                type="button"
                                onClick={() => {
                                  setActiveRelicIndex(idx);
                                  setCrackStage(0);
                                  setRevealedAmountText(null);
                                }}
                                className="flex w-full items-center justify-between rounded-[22px] border border-white/85 bg-white/80 px-4 py-3 text-left shadow-xs backdrop-blur-md transition active:scale-[0.99]"
                              >
                                <div className="flex items-center gap-3">
                                  <ObsidianRelicStone amountEth={amtEth} size="sm" />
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
                              Alerts for received ETH, Relics, and Vault moves appear here.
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

                {/* ==================== SETTINGS SHEET (Zero Green / Zero Thin Outline Icons) ==================== */}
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
                                setPwChangeOk(false);
                              }}
                              className="flex h-8 w-8 items-center justify-center rounded-full bg-[#faf8f5]"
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
                                  {settingsPwShow ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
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
                                    className={`inline-flex w-full items-center justify-center gap-1.5 rounded-[14px] py-2.5 text-[13px] font-semibold ${ROCK_BTN}`}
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
                                className={`inline-flex w-full items-center justify-center gap-1.5 rounded-[14px] py-2.5 text-[13px] font-semibold ${ROCK_BTN}`}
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
                            <p className="text-[12px] font-medium text-[#593a29]">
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
