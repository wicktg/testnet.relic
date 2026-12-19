'use client';

import { useEffect, useState } from 'react';
import { ArrowLeft, Check, Copy, Eye, EyeOff } from 'lucide-react';
import {
  type MnemonicDraft,
  type WalletRecord,
  commitCreatedWallet,
  createMnemonicDraft,
  getSavedWallet,
  hasPasswordSet,
  importWalletSecret,
  normalizeUsername,
  saveAndRegisterUsername,
  setWalletPassword,
  unlockWalletWithPassword,
  validatePassword,
  validateUsername,
} from '@/lib/wallet-storage';
import { RelicLogo } from './RelicLogo';
import { RelicLockIcon, RelicShieldSolidIcon, UsernameVerifiedTick } from './RelicBrandIcons';
import { copyTextSafe } from '@/lib/clipboard';
import { formatShortError } from '@/lib/error-toast';

type WizardStep = 'unlock' | 'welcome' | 'username' | 'password' | 'phrase' | 'verify' | 'import';

const ROCK_BTN =
  'bg-gradient-to-b from-[#6e4b37] via-[#593a29] to-[#472d1f] text-[#faf8f5] border border-[#8a644d]/40 shadow-[inset_0_1px_0_rgba(255,244,232,0.22),0_10px_22px_rgba(71,45,31,0.24)] transition active:scale-[0.985]';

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

  // Username + Password state
  const [createUsername, setCreateUsername] = useState('');
  const [createPw, setCreatePw] = useState('');
  const [createPwConfirm, setCreatePwConfirm] = useState('');
  const [showCreatePw, setShowCreatePw] = useState(false);

  // Import state
  const [importUsername, setImportUsername] = useState('');
  const [importText, setImportText] = useState('');
  const [importPw, setImportPw] = useState('');
  const [importPwConfirm, setImportPwConfirm] = useState('');
  const [showImportPw, setShowImportPw] = useState(false);

  // Phrase & verification state
  const [phraseRevealed, setPhraseRevealed] = useState(false);
  const [copiedPhrase, setCopiedPhrase] = useState(false);
  const [pickA, setPickA] = useState('');
  const [pickB, setPickB] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const saved = getSavedWallet();
    if (saved && hasPasswordSet()) {
      setSavedAddress(saved.account.address);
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
      const committed = commitCreatedWallet(draft.mnemonic, draft.privateKey);
      const reg = await saveAndRegisterUsername(createUsername, committed.account.address);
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

  const handleImportSubmit = async () => {
    if (submitting) return;
    const uErr = validateUsername(importUsername);
    if (uErr) {
      onError(uErr);
      return;
    }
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
      const imported = importWalletSecret(importText);
      const reg = await saveAndRegisterUsername(importUsername, imported.account.address);
      if (!reg.ok && reg.error) {
        onError(reg.error);
        return;
      }
      setWalletPassword(importPw);
      onWalletReady(imported, 'imported');
    } catch (err) {
      onError(formatShortError(err));
    } finally {
      setSubmitting(false);
    }
  };

  if (step === 'unlock') {
    return (
      <div className="flex flex-1 flex-col justify-between overflow-y-auto px-5 py-7">
        <div className="mt-6 text-center">
          <div className="mx-auto mb-5 flex h-18 w-18 items-center justify-center rounded-[22px] border border-white/85 bg-white/80 p-3.5 shadow-[0_14px_34px_rgba(28,23,20,0.08)] backdrop-blur-md">
            <RelicLogo className="h-full w-full" />
          </div>
          {shortAddr && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/80 px-3 py-1 font-mono-code text-[11px] font-semibold text-[#593a29] shadow-xs">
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

        <div className="my-6 rounded-[24px] border border-white/85 bg-white/75 p-4 shadow-sm backdrop-blur-md">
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
                {unlockShow ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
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
    );
  }

  if (step === 'welcome') {
    return (
      <div className="flex flex-1 flex-col justify-between overflow-y-auto px-5 py-7">
        <div className="mt-6 text-center">
          <div className="mx-auto mb-5 flex h-18 w-18 items-center justify-center rounded-[22px] border border-white/85 bg-white/80 p-3.5 shadow-[0_14px_34px_rgba(28,23,20,0.08)] backdrop-blur-md">
            <RelicLogo className="h-full w-full" />
          </div>
          <span className="inline-flex rounded-full bg-[#ead7be]/80 px-3 py-1 text-[11px] font-semibold text-[#593a29]">
            Relic Mobile App
          </span>
          <h2 className="mt-3.5 text-[1.6rem] font-bold leading-tight tracking-[-0.03em] text-[#14100e]">
            Create or import your wallet
          </h2>
          <p className="mt-2 text-[13.5px] leading-relaxed text-[#6b5e54]">
            Protected right on this phone so you can send Relics offline anytime.
          </p>
        </div>

        <div className="my-6 space-y-2.5">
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
            onClick={() => setStep('import')}
            className="w-full rounded-[18px] border border-white/80 bg-white/75 py-3.5 text-[14px] font-semibold text-[#14100e] shadow-xs backdrop-blur-md"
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

        <p className="text-center text-[11.5px] text-[#7c6a5e]">Robinhood Testnet · Offline Ready</p>
      </div>
    );
  }

  if (step === 'import') {
    const uValid = !validateUsername(importUsername);
    const pwValid = importPw.length >= 8;
    const pwMatch = pwValid && importPw === importPwConfirm;
    return (
      <div className="flex flex-1 flex-col justify-between overflow-y-auto px-5 py-4">
        <div>
          <div className="mb-4 flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setStep('welcome')}
              className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-white/80 text-[#14100e] shadow-xs"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <span className="rounded-full bg-white/80 px-3 py-1 text-[11px] font-semibold text-[#593a29]">
              Import Wallet
            </span>
          </div>

          <h2 className="text-[1.35rem] font-bold leading-tight tracking-[-0.03em] text-[#14100e]">
            Open existing wallet
          </h2>
          <p className="mt-1.5 text-[12.5px] leading-relaxed text-[#6b5e54]">
            Choose a username, paste your recovery phrase or key, and set a password.
          </p>

          <div className="mt-3.5 space-y-3 rounded-[22px] border border-white/85 bg-white/75 p-4 backdrop-blur-md">
            <label className="block text-[11.5px] font-semibold text-[#6b5e54]">
              Choose username
              <div className="mt-1 flex items-center rounded-[12px] border border-[#e6ded4] bg-white/95 px-3">
                <span className="font-mono-code text-[13px] font-semibold text-[#7a543e]">@</span>
                <input
                  id="input-import-username"
                  type="text"
                  value={importUsername}
                  onChange={(e) => setImportUsername(e.target.value.replace(/[^a-zA-Z0-9_]/g, '').toLowerCase())}
                  placeholder="yourname"
                  autoComplete="off"
                  className="w-full bg-transparent px-1.5 py-2.5 text-[13.5px] text-[#14100e] outline-none"
                />
                {uValid && <UsernameVerifiedTick className="h-4 w-4 shrink-0" />}
              </div>
            </label>

            <label className="block text-[11.5px] font-semibold text-[#6b5e54]">
              12-word phrase or private key
              <textarea
                id="input-onboard-pk"
                rows={2}
                value={importText}
                onChange={(e) => setImportText(e.target.value)}
                placeholder="word1 word2 ... word12  or  0x..."
                autoComplete="off"
                className="mt-1.5 w-full rounded-[12px] border border-[#e6ded4] bg-white/95 px-3 py-2 font-mono-code text-[12px] text-[#14100e] outline-none focus:border-[#7a543e]"
              />
            </label>

            <label className="block text-[11.5px] font-semibold text-[#6b5e54]">
              Set password (at least 8 characters)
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
                  onClick={() => setShowImportPw((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#7c6a5e]"
                >
                  {showImportPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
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
                placeholder="Re-enter password"
                autoComplete="new-password"
                className="mt-1.5 w-full rounded-[12px] border border-[#e6ded4] bg-white/95 px-3 py-2.5 text-[13.5px] text-[#14100e] outline-none focus:border-[#7a543e]"
              />
            </label>

            <div className="flex items-center justify-between text-[11px]">
              <span className={pwValid ? 'font-semibold text-[#593a29]' : 'text-[#7c6a5e]'}>
                {pwValid ? '8+ characters ready' : 'At least 8 characters'}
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
            disabled={submitting}
            onClick={handleImportSubmit}
            className={`w-full rounded-[18px] py-3.5 text-[14px] font-semibold ${ROCK_BTN}`}
          >
            Import &amp; Open Wallet
          </button>
        </div>
      </div>
    );
  }

  const stepIndex =
    step === 'username' ? 1 : step === 'password' ? 2 : step === 'phrase' ? 3 : 4;
  const usernameValid = !validateUsername(createUsername);
  const createPwValid = createPw.length >= 8;
  const createPwMatch = createPwValid && createPw === createPwConfirm;

  return (
    <div className="flex flex-1 flex-col justify-between overflow-y-auto px-5 py-4">
      <div>
        <div className="mb-4 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              if (step === 'username') setStep('welcome');
              else if (step === 'password') setStep('username');
              else if (step === 'phrase') setStep('password');
              else setStep('phrase');
            }}
            className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-white/80 text-[#14100e] shadow-xs"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <span className="rounded-full bg-white/80 px-3 py-1 text-[11px] font-semibold text-[#593a29]">
            Step {stepIndex} of 4
          </span>
        </div>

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
              Anyone on Relic can send you Relics or ETH using your handle instead of a long address.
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
                    placeholder="alex_eth"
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
                    {showCreatePw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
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

            <div className="relative mt-4 rounded-[22px] border border-white/80 bg-white/75 p-3.5 shadow-sm backdrop-blur-md">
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
                  <Eye className="mb-2 h-5 w-5 text-[#e6c8b2]" />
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
                {phraseRevealed ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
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
                {copiedPhrase ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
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
  );
}
