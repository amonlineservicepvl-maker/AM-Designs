import { RecaptchaVerifier } from 'firebase/auth';
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  KeyRound,
  Lock,
  PhoneCall,
  RotateCcw,
  ShieldCheck,
  Smartphone,
  UserPlus,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useShopAuth } from '../context/ShopAuthContext';
import { auth, SHOP_OWNER_EMAIL } from '../firebase';
import firebaseConfig from '../../firebase-applet-config.json';

function normalizeIndianPhone(input: string): string {
  const digits = input.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) return digits.slice(2);
  if (digits.length === 11 && digits.startsWith('0')) return digits.slice(1);
  return digits;
}

export function LoginModal() {
  const {
    user,
    isShopOwner,
    isCustomer,
    isPhoneOtpCustomer,
    isMobileCustomer,
    mobileCustomer,
    loginModalOpen,
    loginModalTab,
    setLoginModalTab,
    closeLoginModal,
    signingIn,
    sendingOtp,
    verifyingOtp,
    otpPhonePending,
    phoneOtpNeedsSetup,
    googleSignInNeedsNewTab,
    authError,
    clearAuthError,
    signInWithGoogle,
    sendCustomerPhoneOtp,
    verifyCustomerPhoneOtp,
    resetCustomerOtpFlow,
    signInWithMobileCustomer,
    signOutAccount,
  } = useShopAuth();

  const [mobileMode, setMobileMode] = useState<'otp' | 'quick'>('quick');
  const [phoneInput, setPhoneInput] = useState('');
  const [otpInput, setOtpInput] = useState('');
  const [quickName, setQuickName] = useState('');
  const [quickPhone, setQuickPhone] = useState('');
  const [quickVillage, setQuickVillage] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);
  const [resendCooldown, setResendCooldown] = useState(0);

  const recaptchaContainerRef = useRef<HTMLDivElement | null>(null);
  const recaptchaVerifierRef = useRef<RecaptchaVerifier | null>(null);

  useEffect(() => {
    if (!loginModalOpen) {
      if (recaptchaVerifierRef.current) {
        try {
          recaptchaVerifierRef.current.clear();
        } catch {
          // Ignore cleanup errors
        }
        recaptchaVerifierRef.current = null;
      }
      setLocalError(null);
      setOtpInput('');
      return;
    }

    setLocalError(null);
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeLoginModal();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [loginModalOpen, closeLoginModal]);

  useEffect(() => {
    if (phoneOtpNeedsSetup) {
      const cleaned = normalizeIndianPhone(phoneInput);
      if (cleaned) {
        setQuickPhone((prev) => prev || cleaned);
      }
      setMobileMode('quick');
    }
  }, [phoneOtpNeedsSetup, phoneInput]);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = window.setTimeout(() => {
      setResendCooldown((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [resendCooldown]);

  if (!loginModalOpen) return null;

  const getOrCreateRecaptcha = (): RecaptchaVerifier | null => {
    const container = recaptchaContainerRef.current;
    if (!container) return null;

    if (recaptchaVerifierRef.current) {
      try {
        recaptchaVerifierRef.current.clear();
      } catch {
        // Ignore clear error
      }
      recaptchaVerifierRef.current = null;
    }

    container.innerHTML = '';
    const verifier = new RecaptchaVerifier(auth, container, {
      size: 'invisible',
    });
    recaptchaVerifierRef.current = verifier;
    return verifier;
  };

  const handleSendOtp = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const cleanPhone = normalizeIndianPhone(phoneInput);
    if (!/^[6-9]\d{9}$/.test(cleanPhone)) {
      setLocalError('Please enter a valid 10-digit Indian mobile number.');
      return;
    }

    setLocalError(null);
    clearAuthError();
    const verifier = getOrCreateRecaptcha();
    if (!verifier) {
      setLocalError('Unable to initialize OTP verification. Please try again.');
      return;
    }

    const ok = await sendCustomerPhoneOtp(cleanPhone, verifier);
    if (ok) {
      setOtpInput('');
      setResendCooldown(30);
    } else if (recaptchaVerifierRef.current) {
      try {
        recaptchaVerifierRef.current.clear();
      } catch {
        // Ignore cleanup errors
      }
      recaptchaVerifierRef.current = null;
    }
  };

  const handleResendOtp = async () => {
    if (!otpPhonePending || resendCooldown > 0 || sendingOtp) return;
    setLocalError(null);
    clearAuthError();
    const verifier = getOrCreateRecaptcha();
    if (!verifier) return;
    const ok = await sendCustomerPhoneOtp(otpPhonePending, verifier);
    if (ok) {
      setResendCooldown(30);
    }
  };

  const handleVerifyOtp = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const cleanOtp = otpInput.replace(/\D/g, '');
    if (cleanOtp.length !== 6) {
      setLocalError('Please enter the 6-digit SMS OTP code.');
      return;
    }
    setLocalError(null);
    await verifyCustomerPhoneOtp(cleanOtp);
  };

  const handleQuickMobileSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const cleanName = quickName.trim();
    const cleanPhone = normalizeIndianPhone(quickPhone || phoneInput);

    if (cleanName.length < 2) {
      setLocalError('Please enter your name (at least 2 characters).');
      return;
    }
    if (!/^[6-9]\d{9}$/.test(cleanPhone)) {
      setLocalError('Please enter a valid 10-digit Indian mobile number.');
      return;
    }

    setLocalError(null);
    clearAuthError();
    signInWithMobileCustomer({
      name: cleanName,
      phone: cleanPhone,
      village: quickVillage.trim(),
    });
  };

  const activeError = localError || authError;
  const currentHost =
    typeof window !== 'undefined' ? window.location.hostname : '';
  const firebaseProvidersUrl = `https://console.firebase.google.com/project/${firebaseConfig.projectId}/authentication/providers`;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="login-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs print:hidden"
      onClick={(e) => {
        if (e.target === e.currentTarget) closeLoginModal();
      }}
    >
      <div className="max-h-[92vh] w-full max-w-md overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 bg-slate-900 px-5 py-4 text-white">
          <div>
            <h2 id="login-modal-title" className="font-display text-base font-bold">
              AM Designs Account Login
            </h2>
            <p className="text-xs text-slate-300">
              Customer OTP Login or Shop Counter Access
            </p>
          </div>
          <button
            type="button"
            onClick={closeLoginModal}
            aria-label="Close login dialog"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-300 transition-colors hover:bg-slate-800 hover:text-white"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Role Selector Tabs */}
        <div className="p-5">
          <div
            role="tablist"
            aria-label="Login account type"
            className="grid grid-cols-2 gap-1.5 rounded-xl border border-slate-200 bg-slate-50 p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={loginModalTab === 'customer'}
              onClick={() => {
                setLoginModalTab('customer');
                setLocalError(null);
                clearAuthError();
              }}
              className={`inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                loginModalTab === 'customer'
                  ? 'bg-blue-700 text-white shadow-xs'
                  : 'text-slate-600 hover:bg-white hover:text-slate-900'
              }`}
            >
              <UserPlus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Customer Login</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={loginModalTab === 'shop'}
              onClick={() => {
                setLoginModalTab('shop');
                setLocalError(null);
                clearAuthError();
              }}
              className={`inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                loginModalTab === 'shop'
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'text-slate-600 hover:bg-white hover:text-slate-900'
              }`}
            >
              <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Shop Login</span>
            </button>
          </div>

          {activeError && (
            <div
              role="alert"
              className="mt-4 space-y-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs font-medium text-amber-950"
            >
              <div className="flex items-start gap-2">
                <AlertCircle
                  className="mt-0.5 h-4 w-4 shrink-0 text-amber-700"
                  aria-hidden="true"
                />
                <span>{activeError}</span>
              </div>

              {phoneOtpNeedsSetup && (
                <div className="rounded-md border border-amber-200/80 bg-white/80 p-2.5 text-[11px] leading-relaxed text-slate-700">
                  <p className="font-semibold text-slate-900">
                    Shop Owner: How to enable live SMS OTP
                  </p>
                  <p className="mt-1">
                    1. Open{' '}
                    <a
                      href={firebaseProvidersUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-0.5 font-semibold text-blue-700 underline"
                    >
                      <span>Firebase Authentication Providers</span>
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    </a>{' '}
                    and enable <strong>Phone</strong>.
                  </p>
                  {currentHost && (
                    <p className="mt-0.5">
                      2. Add{' '}
                      <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[10px] text-slate-900">
                        {currentHost}
                      </code>{' '}
                      under <strong>Authentication → Settings → Authorized domains</strong>.
                    </p>
                  )}
                </div>
              )}

              {googleSignInNeedsNewTab && typeof window !== 'undefined' && (
                <div className="rounded-md border border-amber-200/80 bg-white/80 p-2.5 text-[11px] leading-relaxed text-slate-700">
                  <p>
                    If Google Sign-In popup is blocked inside this preview frame, open the
                    app directly in a browser tab and sign in there:
                  </p>
                  <a
                    href={window.location.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-1.5 inline-flex items-center gap-1 rounded-md bg-slate-900 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-slate-800"
                  >
                    <span>Open App in New Tab</span>
                    <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  </a>
                </div>
              )}
            </div>
          )}

          {loginModalTab === 'customer' ? (
            <div className="mt-5 space-y-4">
              {isCustomer ? (
                <div className="space-y-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-950">
                  <p className="font-semibold">
                    {isPhoneOtpCustomer
                      ? `OTP Verified (${user?.phoneNumber ?? ''}). Your Customer Portal is active below.`
                      : isMobileCustomer && mobileCustomer
                        ? `Signed in with Mobile (${mobileCustomer.name} · ${mobileCustomer.phone}). Your Customer Portal is active below.`
                        : `Signed in as ${user?.email ?? 'Customer'}. Your Customer Portal is active below.`}
                  </p>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        closeLoginModal();
                        document.getElementById('customer-portal')?.scrollIntoView({
                          behavior: 'smooth',
                          block: 'start',
                        });
                      }}
                      className="inline-flex min-h-[40px] flex-1 items-center justify-center rounded-lg bg-blue-700 px-3 text-xs font-semibold text-white hover:bg-blue-800"
                    >
                      Open My Portal
                    </button>
                    <button
                      type="button"
                      onClick={() => void signOutAccount()}
                      className="inline-flex min-h-[40px] items-center justify-center rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                    >
                      Sign Out
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  {/* Mobile Mode Switcher: Quick Mobile Login vs SMS OTP */}
                  {!otpPhonePending && (
                    <div className="grid grid-cols-2 gap-1.5 rounded-lg border border-slate-200 bg-slate-100 p-1">
                      <button
                        type="button"
                        onClick={() => {
                          const cleaned = normalizeIndianPhone(phoneInput);
                          if (cleaned && !quickPhone) setQuickPhone(cleaned);
                          setMobileMode('quick');
                          setLocalError(null);
                        }}
                        className={`inline-flex min-h-[34px] items-center justify-center gap-1 rounded-md px-2 text-[11px] font-semibold transition-colors ${
                          mobileMode === 'quick'
                            ? 'bg-white text-emerald-700 shadow-2xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        <PhoneCall className="h-3 w-3 shrink-0" aria-hidden="true" />
                        <span>Quick Mobile Login</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setMobileMode('otp');
                          setLocalError(null);
                          clearAuthError();
                        }}
                        className={`inline-flex min-h-[34px] items-center justify-center gap-1 rounded-md px-2 text-[11px] font-semibold transition-colors ${
                          mobileMode === 'otp'
                            ? 'bg-white text-blue-700 shadow-2xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        <KeyRound className="h-3 w-3 shrink-0" aria-hidden="true" />
                        <span>SMS OTP Login</span>
                      </button>
                    </div>
                  )}

                  {/* Option 1A: Mobile OTP Authentication (Firebase SMS OTP) */}
                  {otpPhonePending ? (
                    <form
                      onSubmit={handleVerifyOtp}
                      noValidate
                      className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <CheckCircle2
                            className="h-4 w-4 text-emerald-700 shrink-0"
                            aria-hidden="true"
                          />
                          <p className="text-xs font-bold text-slate-900">
                            Enter 6-Digit SMS OTP
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            resetCustomerOtpFlow();
                            setOtpInput('');
                            setLocalError(null);
                          }}
                          className="text-[11px] font-semibold text-blue-700 hover:underline"
                        >
                          Change Number
                        </button>
                      </div>

                      <p className="mt-1 text-[11px] text-slate-600">
                        OTP sent to{' '}
                        <strong className="tabular-nums text-slate-900">
                          +91 {otpPhonePending}
                        </strong>
                        . Enter the 6-digit code to verify and open your portal.
                      </p>

                      <div className="mt-3">
                        <label
                          htmlFor="login-otp-code"
                          className="block text-[11px] font-semibold text-slate-700"
                        >
                          6-Digit OTP <span className="text-red-600">*</span>
                        </label>
                        <input
                          id="login-otp-code"
                          type="text"
                          inputMode="numeric"
                          autoComplete="one-time-code"
                          maxLength={6}
                          value={otpInput}
                          onChange={(e) =>
                            setOtpInput(e.target.value.replace(/\D/g, '').slice(0, 6))
                          }
                          placeholder="• • • • • •"
                          className="mt-1 block min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-center font-mono text-lg font-bold tracking-[0.4em] tabular-nums text-slate-900 placeholder:tracking-normal focus:border-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-100"
                        />
                      </div>

                      <button
                        type="submit"
                        disabled={verifyingOtp || otpInput.length !== 6}
                        className="mt-3.5 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-emerald-800 disabled:opacity-60"
                      >
                        <KeyRound className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span>
                          {verifyingOtp ? 'Verifying OTP...' : 'Verify OTP & Login'}
                        </span>
                      </button>

                      <div className="mt-2.5 flex items-center justify-between text-[11px]">
                        <span className="text-slate-500">Didn&apos;t receive SMS?</span>
                        <button
                          type="button"
                          disabled={resendCooldown > 0 || sendingOtp}
                          onClick={() => void handleResendOtp()}
                          className="inline-flex items-center gap-1 font-semibold text-blue-700 hover:underline disabled:text-slate-400 disabled:no-underline"
                        >
                          <RotateCcw className="h-3 w-3" aria-hidden="true" />
                          <span>
                            {resendCooldown > 0
                              ? `Resend OTP in ${resendCooldown}s`
                              : 'Resend OTP'}
                          </span>
                        </button>
                      </div>
                    </form>
                  ) : mobileMode === 'otp' ? (
                    <form
                      onSubmit={handleSendOtp}
                      noValidate
                      className="rounded-xl border border-blue-200 bg-blue-50/50 p-4"
                    >
                      <div className="flex items-center gap-2">
                        <Smartphone
                          className="h-4 w-4 text-blue-700 shrink-0"
                          aria-hidden="true"
                        />
                        <p className="text-xs font-bold text-slate-900">
                          Mobile Number OTP Login (No Email Needed)
                        </p>
                      </div>
                      <p className="mt-1 text-[11px] text-slate-600">
                        Verify with a 6-digit SMS OTP sent directly to your Indian mobile
                        number.
                      </p>

                      <div className="mt-3">
                        <label
                          htmlFor="login-otp-phone"
                          className="block text-[11px] font-semibold text-slate-700"
                        >
                          10-Digit Mobile Number <span className="text-red-600">*</span>
                        </label>
                        <div className="mt-1 flex items-center overflow-hidden rounded-lg border border-slate-300 bg-white focus-within:border-blue-700 focus-within:ring-2 focus-within:ring-blue-100">
                          <span className="border-r border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-bold tabular-nums text-slate-700">
                            +91
                          </span>
                          <input
                            id="login-otp-phone"
                            type="tel"
                            inputMode="numeric"
                            maxLength={12}
                            value={phoneInput}
                            onChange={(e) => setPhoneInput(e.target.value)}
                            placeholder="9876543210"
                            className="block min-h-[42px] w-full bg-white px-3 py-2 text-sm tabular-nums text-slate-900 placeholder:text-slate-400 focus:outline-none"
                          />
                        </div>
                      </div>

                      <button
                        type="submit"
                        disabled={sendingOtp}
                        className="mt-3.5 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-blue-800 disabled:opacity-60"
                      >
                        <KeyRound className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span>{sendingOtp ? 'Sending OTP...' : 'Send 6-Digit OTP'}</span>
                      </button>

                      <p className="mt-2.5 text-center text-[11px] text-slate-500">
                        No OTP needed?{' '}
                        <button
                          type="button"
                          onClick={() => {
                            const cleaned = normalizeIndianPhone(phoneInput);
                            if (cleaned && !quickPhone) setQuickPhone(cleaned);
                            setMobileMode('quick');
                            setLocalError(null);
                            clearAuthError();
                          }}
                          className="font-semibold text-emerald-700 hover:underline"
                        >
                          Use Instant Quick Mobile Login
                        </button>
                      </p>
                    </form>
                  ) : (
                    <form
                      onSubmit={handleQuickMobileSubmit}
                      noValidate
                      className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4"
                    >
                      <div className="flex items-center gap-2">
                        <PhoneCall
                          className="h-4 w-4 text-emerald-700 shrink-0"
                          aria-hidden="true"
                        />
                        <p className="text-xs font-bold text-slate-900">
                          Quick Mobile Login (No Email / Instant)
                        </p>
                      </div>
                      <p className="mt-1 text-[11px] text-slate-600">
                        Enter your name and mobile number to send service enquiries straight
                        to AM Designs counter immediately.
                      </p>

                      <div className="mt-3 space-y-2.5">
                        <div>
                          <label
                            htmlFor="login-quick-name"
                            className="block text-[11px] font-semibold text-slate-700"
                          >
                            Full Name <span className="text-red-600">*</span>
                          </label>
                          <input
                            id="login-quick-name"
                            type="text"
                            value={quickName}
                            onChange={(e) => setQuickName(e.target.value)}
                            placeholder="e.g., Karthik S"
                            className="mt-1 block min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-100"
                          />
                        </div>

                        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                          <div>
                            <label
                              htmlFor="login-quick-phone"
                              className="block text-[11px] font-semibold text-slate-700"
                            >
                              Mobile (10 digits) <span className="text-red-600">*</span>
                            </label>
                            <input
                              id="login-quick-phone"
                              type="tel"
                              inputMode="numeric"
                              maxLength={12}
                              value={quickPhone}
                              onChange={(e) => setQuickPhone(e.target.value)}
                              placeholder="9876543210"
                              className="mt-1 block min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm tabular-nums text-slate-900 focus:border-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-100"
                            />
                          </div>

                          <div>
                            <label
                              htmlFor="login-quick-village"
                              className="block text-[11px] font-semibold text-slate-700"
                            >
                              Village / City
                            </label>
                            <input
                              id="login-quick-village"
                              type="text"
                              value={quickVillage}
                              onChange={(e) => setQuickVillage(e.target.value)}
                              placeholder="Punalvasal"
                              className="mt-1 block min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-100"
                            />
                          </div>
                        </div>
                      </div>

                      <button
                        type="submit"
                        className="mt-3.5 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-emerald-800"
                      >
                        <UserPlus className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span>Continue with Mobile Number</span>
                      </button>
                    </form>
                  )}

                  {/* Invisible reCAPTCHA mount container for Firebase Phone Auth */}
                  <div ref={recaptchaContainerRef} />

                  {/* Divider */}
                  <div className="relative flex items-center py-0.5">
                    <div className="flex-grow border-t border-slate-200" />
                    <span className="mx-3 shrink-0 text-[11px] font-medium text-slate-400">
                      or continue with email
                    </span>
                    <div className="flex-grow border-t border-slate-200" />
                  </div>

                  {/* Option 2: Google Email Sign-In */}
                  <button
                    type="button"
                    disabled={signingIn}
                    onClick={() => void signInWithGoogle('customer')}
                    className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs sm:text-sm font-semibold text-slate-800 shadow-2xs transition-colors hover:bg-slate-50 disabled:opacity-60"
                  >
                    <UserPlus
                      className="h-4 w-4 shrink-0 text-blue-700"
                      aria-hidden="true"
                    />
                    <span>
                      {signingIn
                        ? 'Opening Google Sign-In...'
                        : 'Google Email Login (With Bill History)'}
                    </span>
                  </button>
                </>
              )}
            </div>
          ) : (
            <div className="mt-5 space-y-4">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div className="flex items-center gap-2">
                  <ShieldCheck
                    className="h-4 w-4 text-slate-900"
                    aria-hidden="true"
                  />
                  <p className="text-xs font-bold text-slate-900">
                    Shop Counter Access Only
                  </p>
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                  Sign in with the shop owner Google account (
                  <span className="font-mono font-semibold text-slate-900">
                    {SHOP_OWNER_EMAIL}
                  </span>
                  ) to unlock Editable Billing, Customer Enquiries, Credits Ledger,
                  Stocks, and Nalavariyam Tracker.
                </p>
              </div>

              {isShopOwner ? (
                <div className="space-y-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-950">
                  <p className="font-semibold">
                    Shop Counter is unlocked for {SHOP_OWNER_EMAIL}.
                  </p>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        closeLoginModal();
                        document.getElementById('billing')?.scrollIntoView({
                          behavior: 'smooth',
                          block: 'start',
                        });
                      }}
                      className="inline-flex min-h-[40px] flex-1 items-center justify-center rounded-lg bg-slate-900 px-3 text-xs font-semibold text-white hover:bg-slate-800"
                    >
                      Go to Billing Counter
                    </button>
                    <button
                      type="button"
                      onClick={() => void signOutAccount()}
                      className="inline-flex min-h-[40px] items-center justify-center rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                    >
                      Lock Shop
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={signingIn}
                  onClick={() => void signInWithGoogle('shop')}
                  className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-slate-800 disabled:opacity-60"
                >
                  <Lock className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>
                    {signingIn ? 'Verifying Shop Owner...' : 'Sign In as Shop Owner'}
                  </span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
