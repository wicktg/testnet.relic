'use client';

import { type ClipboardEvent, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  type MnemonicDraft,
  type WalletRecord,
  commitCreatedWallet,
  createMnemonicDraft,
  getSavedPublicAddress,
  hasPasswordSet,
  importWalletSecret,
  normalizeUsername,
  restoreUsernameForAddress,
  saveAndRegisterUsername,
  setWalletPassword,
  unlockWalletWithPassword,
  validateImportSecretInput,
  validatePassword,
  validateUsername,
} from '@/lib/wallet-storage';
import { RelicLogo } from './RelicLogo';
import {
  RelicBackArrowIcon,
  RelicCheckIcon,
  RelicChevronRightIcon,
  RelicCopyIcon,
  RelicEyeClosedIcon,
  RelicEyeOpenIcon,
  RelicKeySolidIcon,
  RelicLockIcon,
  RelicSeedPillIcon,
  RelicShieldSolidIcon,
  UsernameVerifiedTick,
} from './RelicBrandIcons';
import { copyTextSafe } from '@/lib/clipboard';
import { formatShortError } from '@/lib/error-toast';

type WizardStep =
  | 'unlock'
  | 'welcome'
  | 'username'
  | 'password'
  | 'phrase'
  | 'verify'
  | 'import-method'
  | 'import-form'
  | 'import-password';

type ImportMethod = 'phrase' | 'privateKey';

const EMPTY_SEED_WORDS = (): string[] => Array.from({ length: 12 }, () => '');

const ROCK_BTN =
  'bg-gradient-to-b from-[#6e4b37] via-[#593a29] to-[#472d1f] text-[#faf8f5] border border-[#8a644d]/40 transition active:scale-[0.985]';

interface WalletOnboardingWizardProps {
  onWalletReady: (wallet: WalletRecord, mode: 'created' | 'imported' | 'unlocked') => void;
  onError: (msg: string) => void;
}

export function WalletOnboardingWizard({ onWalletReady, onError }: WalletOnboardingWizardProps) {
  const [step, setStep] = useState<WizardStep>('welcome');
  const [savedAddress, setSavedAddress] = useState<string | null>(null);
  const [draft, setDraft] = useState<MnemonicDraft | null>(null);

  // Unlock state
  const [unlockPw, setUnlockPw] = useState('');
  const [unlockShow, setUnlockShow] = useState(false);

  // Create state
  const [createUsername, setCreateUsername] = useState('');
  const [createPw, setCreatePw] = useState('');
  const [createPwConfirm, setCreatePwConfirm] = useState('');
  const [showCreatePw, setShowCreatePw] = useState(false);

  // Import state (Rabby-style: choose method -> enter only seed pills or private key -> set new password)
  const [importMethod, setImportMethod] = useState<ImportMethod>('phrase');
  const [seedWords, setSeedWords] = useState<string[]>(EMPTY_SEED_WORDS);
  const [importPkText, setImportPkText] = useState('');
  const [showSecretInput, setShowSecretInput] = useState(false);
  const [pendingImport, setPendingImport] = useState<{
    normalizedSecret: string;
    method: ImportMethod;
  } | null>(null);
  const [importPw, setImportPw] = useState('');
  const [importPwConfirm, setImportPwConfirm] = useState('');
  const [showImportPw, setShowImportPw] = useState(false);
  const seedInputRefs = useRef<Array<HTMLInputElement | null>>([]);

  // Phrase & verification state
  const [phraseRevealed, setPhraseRevealed] = useState(false);
  const [copiedPhrase, setCopiedPhrase] = useState(false);
  const [pickA, setPickA] = useState('');
  const [pickB, setPickB] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const savedAddr = getSavedPublicAddress();
    if (savedAddr && hasPasswordSet()) {
      setSavedAddress(savedAddr);
      setStep('unlock');
    } else {
      setSavedAddress(null);
      setStep('welcome');
    }
  }, []);

  const shortAddr = savedAddress
    ? `${savedAddress.slice(0, 6)}...${savedAddress.slice(-4)}`
    : '';

  const startCreateFlow = () => {
    setCreateUsername('');
    setCreatePw('');
    setCreatePwConfirm('');
    setShowCreatePw(false);
    setDraft(createMnemonicDraft());
    setPhraseRevealed(false);
    setCopiedPhrase(false);
    setPickA('');
    setPickB('');
    setStep('username');
  };

  const openImportMethodPicker = () => {
    setSeedWords(EMPTY_SEED_WORDS());
    setImportPkText('');
    setShowSecretInput(false);
    setPendingImport(null);
    setImportPw('');
    setImportPwConfirm('');
    setShowImportPw(false);
    setStep('import-method');
  };

  const selectImportMethod = (method: ImportMethod) => {
    setImportMethod(method);
    setSeedWords(EMPTY_SEED_WORDS());
    setImportPkText('');
    setShowSecretInput(false);
    setPendingImport(null);
    setStep('import-form');
  };

  const applyDistributedWords = (rawText: string, startIndex: number) => {
    const tokens = rawText
      .replace(/\b\d+\s*[.):-]\s*/g, ' ')
      .split(/[\s,;]+/)
      .map((w) => w.trim().toLowerCase().replace(/[^a-z]/g, ''))
      .filter(Boolean);

    if (tokens.length <= 1) {
      return false;
    }

    const next = [...seedWords];
    const origin = tokens.length >= 12 ? 0 : startIndex;
    for (let i = 0; i < tokens.length && origin + i < 12; i++) {
      next[origin + i] = tokens[i];
    }
    setSeedWords(next);

    const focusIdx = Math.min(11, origin + tokens.length);
    setTimeout(() => {
      seedInputRefs.current[focusIdx]?.focus();
    }, 0);
    return true;
  };

  const handleSeedPillPaste = (idx: number, e: ClipboardEvent<HTMLInputElement>) => {
    const pasted = e.clipboardData?.getData('text') || '';
    if (applyDistributedWords(pasted, idx)) {
      e.preventDefault();
    }
  };

  const handleSeedPillChange = (idx: number, raw: string) => {
    if (/\s/.test(raw)) {
      const cleaned = raw.trim();
      if (applyDistributedWords(cleaned, idx)) {
        return;
      }
      // Single word followed by space: set clean word and advance to next pill
      const single = cleaned.toLowerCase().replace(/[^a-z]/g, '');
      const next = [...seedWords];
      next[idx] = single;
      setSeedWords(next);
      if (single && idx < 11) {
        seedInputRefs.current[idx + 1]?.focus();
      }
      return;
    }

    const next = [...seedWords];
    next[idx] = raw.toLowerCase().replace(/[^a-z]/g, '');
    setSeedWords(next);
  };

  const handleUsernameContinue = async () => {
    const err = validateUsername(createUsername);
    if (err) {
      onError(err);
      return;
    }
    const clean = normalizeUsername(createUsername);
    try {
      const res = await fetch(`/api/network?type=directory&q=${encodeURIComponent(clean)}`, {
        cache: 'no-store',
      });
      if (res.ok) {
        const data = (await res.json()) as { found?: boolean };
        if (data.found) {
          onError('Username is already taken.');
          return;
        }
      }
    } catch {
      // Allow offline setup
    }
    setCreateUsername(clean);
    setStep('password');
  };

  const handlePasswordContinue = () => {
    const err = validatePassword(createPw);
    if (err) {
      onError(formatShortError(err));
      return;
    }
    if (createPw !== createPwConfirm) {
      onError('Entered passwords do not match.');
      return;
    }
    setStep('phrase');
  };

  const handleVerifySubmit = async () => {
    if (!draft || submitting) return;
    const [idxA, idxB] = draft.challengeIndices;
    if (pickA !== draft.words[idxA] || pickB !== draft.words[idxB]) {
      onError('Selected recovery words do not match.');
      return;
    }
    setSubmitting(true);
    try {
      setWalletPassword(createPw);
      const committed = commitCreatedWallet(draft.mnemonic, draft.secretKeyBase58);
      const reg = await saveAndRegisterUsername(createUsername, committed.address, committed.mainKeypair);
      if (!reg.ok && reg.error) {
        onError(reg.error);
        return;
      }
      onWalletReady(committed, 'created');
    } finally {
      setSubmitting(false);
    }
  };

  const handleUnlockSubmit = () => {
    try {
      const unlocked = unlockWalletWithPassword(unlockPw);
      onWalletReady(unlocked, 'unlocked');
    } catch (err) {
      onError(formatShortError(err));
    }
  };

  const handleImportSecretContinue = () => {
    try {
      const secret =
        importMethod === 'phrase'
          ? seedWords.map((w) => w.trim().toLowerCase()).filter(Boolean).join(' ')
          : importPkText.trim();

      if (importMethod === 'phrase' && seedWords.some((w) => !w.trim())) {
        onError('Fill all 12 seed phrase words.');
        return;
      }

      const validated = validateImportSecretInput(secret, importMethod);
      setPendingImport({ normalizedSecret: validated.normalizedSecret, method: importMethod });
      setImportPw('');
      setImportPwConfirm('');
      setShowImportPw(false);
      setStep('import-password');
    } catch (err) {
      onError(formatShortError(err));
    }
  };

  const handleImportPasswordSubmit = async () => {
    if (submitting || !pendingImport) return;
    const pwCheck = validatePassword(importPw);
    if (pwCheck) {
      onError(formatShortError(pwCheck));
      return;
    }
    if (importPw !== importPwConfirm) {
      onError('Entered passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      const imported = importWalletSecret(pendingImport.normalizedSecret, pendingImport.method);
      setWalletPassword(importPw);
      await restoreUsernameForAddress(imported.address);
      onWalletReady(imported, 'imported');
    } catch (err) {
      onError(formatShortError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const headerTitle =
    step === 'unlock' || step === 'welcome'
      ? 'Welcome'
      : step === 'import-method'
        ? 'Import Wallet'
        : step === 'import-form'
          ? importMethod === 'phrase'
            ? 'Seed Phrase'
            : 'Private Key'
          : step === 'import-password'
            ? 'Set Password'
            : `Step ${step === 'username' ? 1 : step === 'password' ? 2 : step === 'phrase' ? 3 : 4} of 4`;

  const handleTopBack = () => {
    if (step === 'import-method' || step === 'username') setStep('welcome');
    else if (step === 'import-form') setStep('import-method');
    else if (step === 'import-password') setStep('import-form');
    else if (step === 'password') setStep('username');
    else if (step === 'phrase') setStep('password');
    else if (step === 'verify') setStep('phrase');
  };

  const topHeader = (
    <header className="flex h-11 shrink-0 items-center justify-between px-4 pt-4">
      {step === 'unlock' || step === 'welcome' ? (
        <Link
          href="/"
          aria-label="Back to overview"
          className="flex h-9 w-9 items-center justify-center rounded-full border border-white/80 bg-white/75 text-[#4a3022] backdrop-blur-md"
        >
          <RelicBackArrowIcon className="h-4 w-4" />
        </Link>
      ) : (
        <button
          id="btn-onboard-back"
          type="button"
          aria-label="Back"
          onClick={handleTopBack}
          className="flex h-9 w-9 items-center justify-center rounded-full border border-white/80 bg-white/75 text-[#4a3022] backdrop-blur-md"
        >
          <RelicBackArrowIcon className="h-4 w-4" />
        </button>
      )}
      <span className="text-[13.5px] font-semibold text-[#52463e]">{headerTitle}</span>
      <div className="flex h-9 w-9 items-center justify-center">
        {step !== 'welcome' && <RelicLogo className="h-8 w-8" />}
      </div>
    </header>
  );

  if (step === 'unlock') {
    return (
      <>
        {topHeader}
        <div className="flex flex-1 flex-col justify-between overflow-y-auto px-5 py-7">
          <div className="mt-6 text-center">
            <div className="mx-auto mb-5 flex h-18 w-18 items-center justify-center rounded-[22px] border border-white/85 bg-white/80 p-3.5 backdrop-blur-md">
              <RelicLogo className="h-full w-full" />
            </div>
            {shortAddr && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/80 px-3 py-1 font-mono-code text-[11px] font-semibold text-[#593a29]">
                <RelicLockIcon className="h-3.5 w-3.5" />
                {shortAddr}
              </span>
            )}
            <h2 className="mt-3.5 text-[1.55rem] font-bold leading-tight tracking-[-0.03em] text-[#14100e]">
              Welcome back
            </h2>
            <p className="mt-1.5 text-[13px] text-[#6b5e54]">
              Enter your password to unlock your wallet.
            </p>
          </div>

          <div className="my-6 rounded-[24px] border border-white/85 bg-white/75 p-4 backdrop-blur-md">
            <label className="block text-[11.5px] font-semibold text-[#6b5e54]">
              Password
              <div className="relative mt-2">
                <input
                  id="input-unlock-password"
                  type={unlockShow ? 'text' : 'password'}
                  value={unlockPw}
                  onChange={(e) => setUnlockPw(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleUnlockSubmit();
                  }}
                  placeholder="Enter 8+ character password"
                  autoComplete="current-password"
                  className="w-full rounded-[14px] border border-[#e6ded4] bg-white/95 py-3 pl-3.5 pr-10 text-[14px] text-[#14100e] outline-none focus:border-[#7a543e]"
                />
                <button
                  type="button"
                  aria-label={unlockShow ? 'Hide password' : 'Show password'}
                  onClick={() => setUnlockShow((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#7c6a5e]"
                >
                  {unlockShow ? <RelicEyeClosedIcon className="h-4 w-4" /> : <RelicEyeOpenIcon className="h-4 w-4" />}
                </button>
              </div>
            </label>

            <button
              id="btn-unlock-submit"
              type="button"
              onClick={handleUnlockSubmit}
              className={`mt-4 w-full rounded-[16px] py-3.5 text-[14px] font-semibold ${ROCK_BTN}`}
            >
              Unlock Wallet
            </button>
          </div>

          <div className="text-center">
            <button
              id="btn-unlock-use-another"
              type="button"
              onClick={() => {
                setUnlockPw('');
                setStep('welcome');
              }}
              className="text-[12px] font-semibold text-[#593a29] underline-offset-4 hover:underline"
            >
              Forgot password or use another wallet
            </button>
          </div>
        </div>
      </>
    );
  }

  if (step === 'welcome') {
    return (
      <>
        {topHeader}
        <div className="flex flex-1 flex-col justify-center gap-8 overflow-y-auto px-5 py-7">
          <div className="text-center">
            <div className="mx-auto mb-5 flex h-18 w-18 items-center justify-center rounded-[22px] border border-white/85 bg-white/80 p-3.5 backdrop-blur-md">
              <RelicLogo className="h-full w-full" />
            </div>
            <h2 className="text-[1.6rem] font-bold leading-tight tracking-[-0.03em] text-[#14100e]">
              Create or import your wallet
            </h2>
            <p className="mt-2 text-[13.5px] leading-relaxed text-[#6b5e54]">
              Protected right on this phone so you can send Relics offline anytime.
            </p>
          </div>

          <div className="space-y-2.5">
            <button
              id="btn-onboard-create"
              type="button"
              onClick={startCreateFlow}
              className={`w-full rounded-[18px] py-3.5 text-[14px] font-semibold ${ROCK_BTN}`}
            >
              Create New Wallet
            </button>
            <button
              id="btn-onboard-toggle-open"
              type="button"
              onClick={openImportMethodPicker}
              className="w-full rounded-[18px] border border-white/80 bg-white/75 py-3.5 text-[14px] font-semibold text-[#14100e] backdrop-blur-md"
            >
              I Already Have a Wallet
            </button>

            {savedAddress && hasPasswordSet() && (
              <button
                type="button"
                onClick={() => setStep('unlock')}
                className="w-full pt-2 text-center text-[12px] font-semibold text-[#593a29]"
              >
                Back to unlock ({shortAddr})
              </button>
            )}
          </div>
        </div>
      </>
    );
  }

  if (step === 'import-method') {
    return (
      <>
        {topHeader}
        <div className="flex flex-1 flex-col justify-between overflow-y-auto px-5 py-6">
          <div>
            <h2 className="mt-2 text-[1.45rem] font-bold leading-tight tracking-[-0.03em] text-[#14100e]">
              Choose import method
            </h2>
            <p className="mt-1.5 text-[13px] leading-relaxed text-[#6b5e54]">
              Select whether you want to restore with a seed phrase or a private key.
            </p>

            <div className="mt-5 space-y-3">
              <button
                id="btn-choose-seed-phrase"
                type="button"
                onClick={() => selectImportMethod('phrase')}
                className="flex w-full items-center justify-between rounded-[22px] border border-white/85 bg-white/80 p-4 text-left backdrop-blur-md transition active:scale-[0.99]"
              >
                <div className="flex items-center gap-3.5">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] border border-[#e6ded4] bg-[#faf8f5]">
                    <RelicSeedPillIcon className="h-5.5 w-5.5" />
                  </div>
                  <div>
                    <div className="text-[14.5px] font-bold text-[#14100e]">Import Seed Phrase</div>
                    <div className="mt-0.5 text-[12px] text-[#6b5e54]">
                      Restore using your 12-word recovery phrase
                    </div>
                  </div>
                </div>
                <RelicChevronRightIcon className="h-5 w-5 shrink-0" />
              </button>

              <button
                id="btn-choose-private-key"
                type="button"
                onClick={() => selectImportMethod('privateKey')}
                className="flex w-full items-center justify-between rounded-[22px] border border-white/85 bg-white/80 p-4 text-left backdrop-blur-md transition active:scale-[0.99]"
              >
                <div className="flex items-center gap-3.5">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] border border-[#e6ded4] bg-[#faf8f5]">
                    <RelicKeySolidIcon className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="text-[14.5px] font-bold text-[#14100e]">Import Private Key</div>
                    <div className="mt-0.5 text-[12px] text-[#6b5e54]">
                      Restore using a single Solana Base58 key
                    </div>
                  </div>
                </div>
                <RelicChevronRightIcon className="h-5 w-5 shrink-0" />
              </button>
            </div>
          </div>

          <p className="text-center text-[11.5px] text-[#7c6a5e]">
            Your keys stay encrypted on this device
          </p>
        </div>
      </>
    );
  }

  if (step === 'import-form') {
    const isPhrase = importMethod === 'phrase';
    const filledWordCount = seedWords.filter((w) => w.trim().length > 0).length;
    const canContinue = isPhrase ? filledWordCount === 12 : importPkText.trim().length > 0;

    return (
      <>
        {topHeader}
        <div className="flex flex-1 flex-col justify-between overflow-y-auto px-5 py-4">
          <div>
            <div className="mb-2 inline-flex items-center gap-1.5 rounded-full bg-[#ead7be]/80 px-2.5 py-1 text-[11px] font-semibold text-[#593a29]">
              {isPhrase ? <RelicSeedPillIcon className="h-3.5 w-3.5" /> : <RelicKeySolidIcon className="h-3.5 w-3.5" />}
              {isPhrase ? '12-Word Phrase' : 'Private Key'}
            </div>
            <h2 className="mt-1 text-[1.4rem] font-bold leading-tight tracking-[-0.03em] text-[#14100e]">
              {isPhrase ? 'Enter your seed phrase' : 'Enter your private key'}
            </h2>
            <p className="mt-1.5 text-[12.5px] leading-relaxed text-[#6b5e54]">
              {isPhrase
                ? 'Type or tap any pill and paste all 12 words at once.'
                : 'Paste your Solana Base58 private key to restore your wallet.'}
            </p>

            {isPhrase ? (
              <div className="mt-4 rounded-[22px] border border-white/85 bg-white/75 p-3.5 backdrop-blur-md">
                <div className="grid grid-cols-3 gap-2">
                  {seedWords.map((word, idx) => (
                    <label
                      key={idx}
                      className="flex items-center gap-1 rounded-[12px] border border-[#e6ded4] bg-white/95 px-2 py-2 focus-within:border-[#7a543e]"
                    >
                      <span className="w-4 shrink-0 text-[10px] font-semibold tabular-nums text-[#9a887a]">
                        {idx + 1}.
                      </span>
                      <input
                        id={`input-seed-word-${idx}`}
                        ref={(el) => {
                          seedInputRefs.current[idx] = el;
                        }}
                        type="text"
                        value={word}
                        onChange={(e) => handleSeedPillChange(idx, e.target.value)}
                        onPaste={(e) => handleSeedPillPaste(idx, e)}
                        onKeyDown={(e) => {
                          if (e.key === 'Backspace' && !word && idx > 0) {
                            seedInputRefs.current[idx - 1]?.focus();
                          } else if (e.key === 'Enter' && idx < 11) {
                            e.preventDefault();
                            seedInputRefs.current[idx + 1]?.focus();
                          }
                        }}
                        autoComplete="off"
                        autoCapitalize="none"
                        spellCheck={false}
                        placeholder="word"
                        className="min-w-0 flex-1 bg-transparent font-mono-code text-[11.5px] font-medium text-[#14100e] outline-none placeholder:text-[#c7bbb0]"
                      />
                    </label>
                  ))}
                </div>

                {filledWordCount > 0 && (
                  <div className="mt-2.5 flex items-center justify-between px-0.5 text-[11px]">
                    <span className="font-semibold text-[#593a29]">{filledWordCount}/12 words</span>
                    <button
                      type="button"
                      onClick={() => {
                        setSeedWords(EMPTY_SEED_WORDS());
                        seedInputRefs.current[0]?.focus();
                      }}
                      className="font-semibold text-[#7c6a5e] hover:text-[#14100e]"
                    >
                      Clear all
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="mt-4 rounded-[22px] border border-white/85 bg-white/75 p-4 backdrop-blur-md">
                <label className="block text-[11.5px] font-semibold text-[#6b5e54]">
                  Solana private key
                  <div className="relative mt-2">
                    <input
                      id="input-onboard-pk"
                      type={showSecretInput ? 'text' : 'password'}
                      value={importPkText}
                      onChange={(e) => setImportPkText(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && canContinue) handleImportSecretContinue();
                      }}
                      placeholder="Paste Base58 private key"
                      autoComplete="off"
                      autoCapitalize="none"
                      spellCheck={false}
                      className="w-full rounded-[14px] border border-[#e6ded4] bg-white/95 py-3 pl-3.5 pr-10 font-mono-code text-[13px] text-[#14100e] outline-none focus:border-[#7a543e]"
                    />
                    <button
                      type="button"
                      aria-label={showSecretInput ? 'Hide private key' : 'Show private key'}
                      onClick={() => setShowSecretInput((v) => !v)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-[#7c6a5e]"
                    >
                      {showSecretInput ? <RelicEyeClosedIcon className="h-4 w-4" /> : <RelicEyeOpenIcon className="h-4 w-4" />}
                    </button>
                  </div>
                </label>
              </div>
            )}
          </div>

          <div className="mt-4 pt-2">
            <button
              id="btn-onboard-import-next"
              type="button"
              disabled={!canContinue}
              onClick={handleImportSecretContinue}
              className={`w-full rounded-[18px] py-3.5 text-[14px] font-semibold disabled:opacity-40 ${ROCK_BTN}`}
            >
              {isPhrase ? 'Import Seed Phrase' : 'Import Private Key'}
            </button>
          </div>
        </div>
      </>
    );
  }

  if (step === 'import-password') {
    const pwValid = importPw.length >= 8;
    const pwMatch = pwValid && importPw === importPwConfirm;

    return (
      <>
        {topHeader}
        <div className="flex flex-1 flex-col justify-between overflow-y-auto px-5 py-4">
          <div>
            <div className="mb-2 inline-flex items-center gap-1.5 rounded-full bg-[#ead7be]/80 px-2.5 py-1 text-[11px] font-semibold text-[#593a29]">
              <RelicLockIcon className="h-3.5 w-3.5" />
              New Password
            </div>
            <h2 className="mt-1 text-[1.4rem] font-bold leading-tight tracking-[-0.03em] text-[#14100e]">
              Set a wallet password
            </h2>
            <p className="mt-1.5 text-[12.5px] leading-relaxed text-[#6b5e54]">
              Create a new 8+ character password to protect this imported wallet on your device.
            </p>

            <div className="mt-4 space-y-3 rounded-[22px] border border-white/85 bg-white/75 p-4 backdrop-blur-md">
              <label className="block text-[11.5px] font-semibold text-[#6b5e54]">
                Password (at least 8 characters)
                <div className="relative mt-1.5">
                  <input
                    id="input-import-password"
                    type={showImportPw ? 'text' : 'password'}
                    value={importPw}
                    onChange={(e) => setImportPw(e.target.value)}
                    placeholder="Minimum 8 characters"
                    autoComplete="new-password"
                    className="w-full rounded-[12px] border border-[#e6ded4] bg-white/95 py-2.5 pl-3 pr-9 text-[13.5px] text-[#14100e] outline-none focus:border-[#7a543e]"
                  />
                  <button
                    type="button"
                    aria-label={showImportPw ? 'Hide password' : 'Show password'}
                    onClick={() => setShowImportPw((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#7c6a5e]"
                  >
                    {showImportPw ? <RelicEyeClosedIcon className="h-4 w-4" /> : <RelicEyeOpenIcon className="h-4 w-4" />}
                  </button>
                </div>
              </label>

              <label className="block text-[11.5px] font-semibold text-[#6b5e54]">
                Confirm password
                <input
                  id="input-import-password-confirm"
                  type={showImportPw ? 'text' : 'password'}
                  value={importPwConfirm}
                  onChange={(e) => setImportPwConfirm(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && pwMatch) handleImportPasswordSubmit();
                  }}
                  placeholder="Re-enter password"
                  autoComplete="new-password"
                  className="mt-1.5 w-full rounded-[12px] border border-[#e6ded4] bg-white/95 px-3 py-2.5 text-[13.5px] text-[#14100e] outline-none focus:border-[#7a543e]"
                />
              </label>

              <div className="flex items-center justify-between pt-0.5 text-[11px]">
                <span className={pwValid ? 'font-semibold text-[#593a29]' : 'text-[#7c6a5e]'}>
                  {pwValid ? '8+ characters ready' : `${importPw.length}/8 characters`}
                </span>
                {importPwConfirm.length > 0 && (
                  <span className={pwMatch ? 'font-semibold text-[#593a29]' : 'text-[#a33b2e]'}>
                    {pwMatch ? 'Passwords match' : 'Passwords do not match'}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="mt-4 pt-2">
            <button
              id="btn-onboard-open-submit"
              type="button"
              disabled={!pwValid || !pwMatch || submitting}
              onClick={handleImportPasswordSubmit}
              className={`w-full rounded-[18px] py-3.5 text-[14px] font-semibold disabled:opacity-40 ${ROCK_BTN}`}
            >
              {submitting ? 'Opening Wallet...' : 'Set Password & Open Wallet'}
            </button>
          </div>
        </div>
      </>
    );
  }

  const stepIndex =
    step === 'username' ? 1 : step === 'password' ? 2 : step === 'phrase' ? 3 : 4;
  const usernameValid = !validateUsername(createUsername);
  const createPwValid = createPw.length >= 8;
  const createPwMatch = createPwValid && createPw === createPwConfirm;

  return (
    <>
      {topHeader}
      <div className="flex flex-1 flex-col justify-between overflow-y-auto px-5 py-4">
        <div>
          <div className="mb-5 grid grid-cols-4 gap-1.5">
            {[1, 2, 3, 4].map((n) => (
              <div
                key={n}
                className={`h-1.5 rounded-full transition-colors ${
                  n <= stepIndex ? 'bg-[#6e4b37]' : 'bg-white/60'
                }`}
              />
            ))}
          </div>

          {/* STEP 1: CHOOSE USERNAME */}
          {step === 'username' && (
            <div>
              <h2 className="text-[1.35rem] font-bold leading-tight tracking-[-0.03em] text-[#14100e]">
                Choose your username
              </h2>
              <p className="mt-1.5 text-[12.5px] leading-relaxed text-[#6b5e54]">
                Anyone on Relic can send you Relics or SOL using your handle instead of a long address.
              </p>

              <div className="mt-4 rounded-[22px] border border-white/85 bg-white/75 p-4 backdrop-blur-md">
                <label className="block text-[11.5px] font-semibold text-[#6b5e54]">
                  Username
                  <div className="mt-2 flex items-center rounded-[14px] border border-[#e6ded4] bg-white/95 px-3.5">
                    <span className="font-mono-code text-[15px] font-bold text-[#7a543e]">@</span>
                    <input
                      id="input-create-username"
                      type="text"
                      value={createUsername}
                      onChange={(e) =>
                        setCreateUsername(e.target.value.replace(/[^a-zA-Z0-9_]/g, '').toLowerCase())
                      }
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && usernameValid) handleUsernameContinue();
                      }}
                      placeholder="yourname"
                      autoComplete="off"
                      className="w-full bg-transparent px-2 py-3 text-[15px] font-medium text-[#14100e] outline-none"
                    />
                    {usernameValid && <UsernameVerifiedTick className="h-4.5 w-4.5 shrink-0" />}
                  </div>
                </label>

                <p className="mt-2.5 text-[11px] text-[#7c6a5e]">
                  3 to 18 characters using lowercase letters, numbers, or underscores.
                </p>
              </div>
            </div>
          )}

          {/* STEP 2: CREATE 8+ CHAR WALLET PASSWORD */}
          {step === 'password' && (
            <div>
              <div className="mb-2 inline-flex items-center gap-1.5 rounded-full bg-[#ead7be]/80 px-2.5 py-1 text-[11px] font-semibold text-[#593a29]">
                <RelicLockIcon className="h-3.5 w-3.5" />
                Wallet Password
              </div>
              <h2 className="text-[1.35rem] font-bold leading-tight tracking-[-0.03em] text-[#14100e]">
                Create a password
              </h2>
              <p className="mt-1.5 text-[12.5px] leading-relaxed text-[#6b5e54]">
                You will use this password to unlock your wallet and view your secret phrase or private key in Settings.
              </p>

              <div className="mt-4 space-y-3 rounded-[22px] border border-white/85 bg-white/75 p-4 backdrop-blur-md">
                <label className="block text-[11.5px] font-semibold text-[#6b5e54]">
                  Password (at least 8 characters)
                  <div className="relative mt-1.5">
                    <input
                      id="input-create-password"
                      type={showCreatePw ? 'text' : 'password'}
                      value={createPw}
                      onChange={(e) => setCreatePw(e.target.value)}
                      placeholder="Minimum 8 characters"
                      autoComplete="new-password"
                      className="w-full rounded-[12px] border border-[#e6ded4] bg-white/95 py-2.5 pl-3 pr-9 text-[13.5px] text-[#14100e] outline-none focus:border-[#7a543e]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowCreatePw((v) => !v)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#7c6a5e]"
                    >
                      {showCreatePw ? <RelicEyeClosedIcon className="h-4 w-4" /> : <RelicEyeOpenIcon className="h-4 w-4" />}
                    </button>
                  </div>
                </label>

                <label className="block text-[11.5px] font-semibold text-[#6b5e54]">
                  Confirm password
                  <input
                    id="input-create-password-confirm"
                    type={showCreatePw ? 'text' : 'password'}
                    value={createPwConfirm}
                    onChange={(e) => setCreatePwConfirm(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handlePasswordContinue();
                    }}
                    placeholder="Re-enter password"
                    autoComplete="new-password"
                    className="mt-1.5 w-full rounded-[12px] border border-[#e6ded4] bg-white/95 px-3 py-2.5 text-[13.5px] text-[#14100e] outline-none focus:border-[#7a543e]"
                  />
                </label>

                <div className="flex items-center justify-between pt-0.5 text-[11px]">
                  <span className={createPwValid ? 'font-semibold text-[#593a29]' : 'text-[#7c6a5e]'}>
                    {createPwValid ? '8+ characters met' : `${createPw.length}/8 characters`}
                  </span>
                  {createPwConfirm.length > 0 && (
                    <span className={createPwMatch ? 'font-semibold text-[#593a29]' : 'text-[#a33b2e]'}>
                      {createPwMatch ? 'Matches' : 'Does not match'}
                    </span>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* STEP 3: 12-WORD RECOVERY PHRASE */}
          {step === 'phrase' && draft && (
            <div>
              <h2 className="text-[1.35rem] font-bold leading-tight tracking-[-0.03em] text-[#14100e]">
                Save your secret phrase
              </h2>
              <p className="mt-1.5 text-[12.5px] leading-relaxed text-[#6b5e54]">
                Write these 12 words in order. You can also reveal your phrase or private key later in Settings.
              </p>

              <div className="relative mt-4 rounded-[22px] border border-white/80 bg-white/75 p-3.5 backdrop-blur-md">
                <div
                  className={`grid grid-cols-3 gap-2 transition ${
                    phraseRevealed ? 'blur-none' : 'select-none blur-sm'
                  }`}
                >
                  {draft.words.map((word, idx) => (
                    <div
                      key={`${idx}-${word}`}
                      className="flex items-center gap-1.5 rounded-[12px] border border-[#ede5dc] bg-white/90 px-2 py-1.5"
                    >
                      <span className="text-[10px] font-semibold text-[#9a887a]">{idx + 1}.</span>
                      <span className="font-mono-code text-[11.5px] font-medium text-[#14100e]">
                        {word}
                      </span>
                    </div>
                  ))}
                </div>

                {!phraseRevealed && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center rounded-[22px] bg-[#14100e]/65 p-4 text-center text-white backdrop-blur-[3px]">
                    <RelicEyeOpenIcon className="mb-2 h-5 w-5 text-[#e6c8b2]" />
                    <p className="text-[12px] font-medium">Keep your screen private</p>
                    <button
                      id="btn-reveal-phrase"
                      type="button"
                      onClick={() => setPhraseRevealed(true)}
                      className="mt-2.5 rounded-full bg-white px-4 py-1.5 text-[12px] font-semibold text-[#14100e]"
                    >
                      Tap to Reveal
                    </button>
                  </div>
                )}
              </div>

              <div className="mt-3 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setPhraseRevealed((v) => !v)}
                  className="inline-flex items-center gap-1.5 rounded-full bg-white/80 px-3.5 py-1.5 text-[11.5px] font-semibold text-[#14100e]"
                >
                  {phraseRevealed ? <RelicEyeClosedIcon className="h-3.5 w-3.5" /> : <RelicEyeOpenIcon className="h-3.5 w-3.5" />}
                  {phraseRevealed ? 'Hide' : 'Reveal'}
                </button>

                <button
                  type="button"
                  onClick={async () => {
                    const ok = await copyTextSafe(draft.mnemonic);
                    if (!ok) {
                      window.prompt('Copy your 12-word recovery phrase:', draft.mnemonic);
                      return;
                    }
                    setCopiedPhrase(true);
                    setTimeout(() => setCopiedPhrase(false), 1400);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-full bg-white/80 px-3.5 py-1.5 text-[11.5px] font-semibold text-[#593a29]"
                >
                  {copiedPhrase ? <RelicCheckIcon className="h-3.5 w-3.5" /> : <RelicCopyIcon className="h-3.5 w-3.5" />}
                  {copiedPhrase ? 'Copied 12 Words' : 'Copy Phrase'}
                </button>
              </div>
            </div>
          )}

          {/* STEP 4: CONFIRM 2 RANDOM WORDS */}
          {step === 'verify' && draft && (
            <div>
              <div className="mb-2 inline-flex items-center gap-1.5 rounded-full bg-[#ead7be]/80 px-2.5 py-1 text-[11px] font-semibold text-[#593a29]">
                <RelicShieldSolidIcon className="h-3.5 w-3.5" />
                Final Step
              </div>
              <h2 className="text-[1.35rem] font-bold leading-tight tracking-[-0.03em] text-[#14100e]">
                Confirm two words
              </h2>
              <p className="mt-1.5 text-[12.5px] leading-relaxed text-[#6b5e54]">
                Pick the matching words from your phrase to open your wallet.
              </p>

              <div className="mt-4 rounded-[20px] border border-white/80 bg-white/75 p-3.5 backdrop-blur-md">
                <div className="text-[12px] font-semibold text-[#14100e]">
                  Select Word <span className="text-[#7a543e]">#{draft.challengeIndices[0] + 1}</span>
                </div>
                <div className="mt-2.5 grid grid-cols-2 gap-2">
                  {draft.challengeOptions[0].map((word) => (
                    <button
                      key={`a-${word}`}
                      type="button"
                      data-slot="a"
                      data-word={word}
                      onClick={() => setPickA(word)}
                      className={`rounded-[12px] border px-3 py-2 font-mono-code text-[12.5px] font-medium transition ${
                        pickA === word
                          ? 'border-[#7a543e] bg-[#7a543e] text-white'
                          : 'border-[#ede5dc] bg-white/90 text-[#14100e]'
                      }`}
                    >
                      {word}
                    </button>
                  ))}
                </div>
              </div>

              <div className="mt-3 rounded-[20px] border border-white/80 bg-white/75 p-3.5 backdrop-blur-md">
                <div className="text-[12px] font-semibold text-[#14100e]">
                  Select Word <span className="text-[#7a543e]">#{draft.challengeIndices[1] + 1}</span>
                </div>
                <div className="mt-2.5 grid grid-cols-2 gap-2">
                  {draft.challengeOptions[1].map((word) => (
                    <button
                      key={`b-${word}`}
                      type="button"
                      data-slot="b"
                      data-word={word}
                      onClick={() => setPickB(word)}
                      className={`rounded-[12px] border px-3 py-2 font-mono-code text-[12.5px] font-medium transition ${
                        pickB === word
                          ? 'border-[#7a543e] bg-[#7a543e] text-white'
                          : 'border-[#ede5dc] bg-white/90 text-[#14100e]'
                      }`}
                    >
                      {word}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="mt-4 pt-2">
          {step === 'username' && (
            <button
              id="btn-username-continue"
              type="button"
              disabled={!usernameValid}
              onClick={handleUsernameContinue}
              className={`w-full rounded-[18px] py-3.5 text-[14px] font-semibold disabled:opacity-40 ${ROCK_BTN}`}
            >
              Continue
            </button>
          )}

          {step === 'password' && (
            <button
              id="btn-password-continue"
              type="button"
              disabled={!createPwValid || !createPwMatch}
              onClick={handlePasswordContinue}
              className={`w-full rounded-[18px] py-3.5 text-[14px] font-semibold disabled:opacity-40 ${ROCK_BTN}`}
            >
              Continue
            </button>
          )}

          {step === 'phrase' && (
            <button
              id="btn-phrase-saved"
              type="button"
              onClick={() => setStep('verify')}
              className={`w-full rounded-[18px] py-3.5 text-[14px] font-semibold ${ROCK_BTN}`}
            >
              I Saved My Phrase
            </button>
          )}

          {step === 'verify' && (
            <button
              id="btn-verify-words"
              type="button"
              disabled={!pickA || !pickB || submitting}
              onClick={handleVerifySubmit}
              className={`w-full rounded-[18px] py-3.5 text-[14px] font-semibold disabled:opacity-40 ${ROCK_BTN}`}
            >
              Create &amp; Open Wallet
            </button>
          )}
        </div>
      </div>
    </>
  );
}
