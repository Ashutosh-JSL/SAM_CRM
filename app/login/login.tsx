'use client';

import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import { signIn } from 'next-auth/react';
import { useRouter } from 'next/navigation';
import jsLogo from '@/public/Jslogo.png';
import FieldError from '../components/FieldError';
import {
  FieldErrors,
  hasFieldErrors,
  validateLoginIdentifier,
} from '../lib/formValidation';

type LoginField = 'username' | 'password';

function validateLoginField(
  field: LoginField,
  value: string,
): string | undefined {
  if (field === 'username') {
    return validateLoginIdentifier(value);
  }
  if (!value.trim()) {
    return 'Password is required.';
  }
  if (value.length > 200) {
    return 'Password must be 200 characters or fewer.';
  }
  return undefined;
}

export default function LoginPage() {
  const router = useRouter();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [capsLockOn, setCapsLockOn] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors<LoginField>>({});
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSignedIn, setIsSignedIn] = useState(false);
  const redirectTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (redirectTimerRef.current !== null) {
        window.clearTimeout(redirectTimerRef.current);
      }
    };
  }, []);

  const updateFieldError = (field: LoginField, value: string) => {
    const nextMessage = validateLoginField(field, value);
    setFieldErrors((current) => ({ ...current, [field]: nextMessage }));
    return nextMessage;
  };

  const handlePasswordKeyState = (
    event: React.KeyboardEvent<HTMLInputElement>,
  ) => {
    if (typeof event.getModifierState === 'function') {
      setCapsLockOn(event.getModifierState('CapsLock'));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting || isSignedIn) {
      return;
    }

    setError('');
    setMessage('');

    const nextErrors: FieldErrors<LoginField> = {
      username: validateLoginField('username', username),
      password: validateLoginField('password', password),
    };
    setFieldErrors(nextErrors);

    if (hasFieldErrors(nextErrors)) {
      const firstInvalid: LoginField = nextErrors.username
        ? 'username'
        : 'password';
      document.getElementById(firstInvalid)?.focus();
      return;
    }

    setIsSubmitting(true);

    try {
      const response = await signIn('credentials', {
        username: username.trim(),
        password,
        redirect: false,
      });

      if (response?.error) {
        setError(response.error);
        setIsSubmitting(false);
        return;
      }

      setMessage('Signed in successfully.');
      setIsSignedIn(true);
      redirectTimerRef.current = window.setTimeout(() => {
        router.replace('/weight-entries');
        router.refresh();
      }, 1050);
    } catch {
      setError('Could not reach the login service. Please try again.');
      setIsSubmitting(false);
    }
  };

  const isNumericIdentifier =
    username.trim().length > 0 && !username.includes('@');

  return (
    <MotionConfig reducedMotion="user">
      <main className="grid min-h-screen w-full overflow-x-hidden bg-transparent text-slate-900 lg:grid-cols-[minmax(0,1.25fr)_480px] xl:grid-cols-[minmax(0,1.35fr)_520px]">
        <section className="relative hidden overflow-hidden bg-[#13263f] lg:flex lg:flex-col lg:justify-between lg:p-11">
          <div
            className="absolute inset-0 bg-cover bg-center"
            style={{ backgroundImage: `url('/Coil%20Weight.png')` }}
            aria-hidden="true"
          />
          <div
            className="absolute inset-0 bg-gradient-to-br from-[#0f172a]/85 via-[#13263f]/65 to-[#1e3a5f]/85"
            aria-hidden="true"
          />

          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, ease: 'easeOut' }}
            className="relative z-10 inline-flex w-fit items-center gap-4 rounded-xl border border-white/25 bg-white/95 px-4 py-2.5 shadow-sm backdrop-blur-xs"
          >
            <Image
              src={jsLogo}
              alt="Jindal Stainless Limited Logo"
              loading="eager"
              unoptimized
              className="h-7 w-auto object-contain"
            />
            <span className="h-5 w-px bg-slate-200" aria-hidden="true" />
            <span className="text-xs font-semibold tracking-tight text-slate-800">
              Jindal Stainless Limited
            </span>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: 0.08, ease: 'easeOut' }}
            className="relative z-10 max-w-md border-l-2 border-[#60a5fa] pl-5"
          >
            <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.22em] text-blue-200">
              SAM Workspace
            </p>
            <h1 className="mt-2.5 text-3xl font-semibold leading-tight tracking-tight text-white">
              Shift Accountability Management
            </h1>
            <p className="mt-2.5 text-sm leading-6 text-slate-200/90">
              Standardized coil weight verification, variance tracking, and
              reporting approvals across production shifts.
            </p>
          </motion.div>
        </section>

        <section className="relative flex min-h-screen w-full flex-col justify-center bg-transparent px-5 py-8 sm:px-10 lg:border-l lg:border-[#dce2ea] lg:bg-[radial-gradient(ellipse_80%_55%_at_50%_0%,rgba(30,58,95,0.055),transparent_65%),linear-gradient(180deg,#ffffff_0%,#f4f7fb_100%)] lg:px-12">
          {/* Subtle architectural top precision bar */}
          <div
            aria-hidden="true"
            className="absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-[#1e3a5f] via-[#1e3a5f] to-[#2d5a8c]"
          />

          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, ease: 'easeOut' }}
            className="mx-auto w-full max-w-[400px] rounded-2xl border border-[#dce2ea] bg-white p-6 shadow-xs sm:p-8 lg:rounded-none lg:border-0 lg:bg-transparent lg:p-0 lg:shadow-none"
          >
            {/* Mobile Brand Header */}
            <div className="mb-7 flex items-center gap-3 border-b border-slate-200/80 pb-4 lg:hidden">
              <Image
                src={jsLogo}
                alt="Jindal Stainless Limited Logo"
                loading="eager"
                unoptimized
                className="h-7 w-auto shrink-0 object-contain"
              />
              <span
                className="h-5 w-px shrink-0 bg-slate-200"
                aria-hidden="true"
              />
              <div className="min-w-0">
                <p className="truncate font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-[#1e3a5f]">
                  SAM Workspace
                </p>
                <p className="truncate text-xs font-medium text-slate-600">
                  Shift Accountability
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span
                className="h-2 w-2 rounded-full bg-[#2d5a8c]"
                aria-hidden="true"
              />
              <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-[#1e3a5f]">
                Employee Portal
              </p>
            </div>

            <AnimatePresence mode="wait">
              {isSignedIn ? (
                <motion.div
                  key="signed-in"
                  role="status"
                  aria-live="polite"
                  initial={{ opacity: 0, scale: 0.97, y: 6 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] as const }}
                  className="mt-7 rounded-2xl border border-slate-200 bg-[#f4f6f9]/80 p-6 text-center"
                >
                  <div className="relative mx-auto flex h-14 w-14 items-center justify-center">
                    <motion.span
                      aria-hidden="true"
                      initial={{ scale: 0.75, opacity: 0.45 }}
                      animate={{ scale: 1.55, opacity: 0 }}
                      transition={{ duration: 0.75, ease: 'easeOut' }}
                      className="absolute inset-0 rounded-full bg-[#1e3a5f]/20"
                    />
                    <motion.div
                      initial={{ scale: 0.6, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] as const }}
                      className="relative flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-br from-[#284c7a] to-[#162d4a] text-white shadow-sm shadow-[#1e3a5f]/25"
                    >
                      <svg
                        viewBox="0 0 24 24"
                        fill="none"
                        className="h-7 w-7"
                        aria-hidden="true"
                      >
                        <motion.path
                          d="M5 13l4.2 4.2L19 7.5"
                          stroke="currentColor"
                          strokeWidth={2.4}
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          initial={{ pathLength: 0, opacity: 0 }}
                          animate={{ pathLength: 1, opacity: 1 }}
                          transition={{
                            duration: 0.36,
                            delay: 0.14,
                            ease: [0.22, 1, 0.36, 1] as const,
                          }}
                        />
                      </svg>
                    </motion.div>
                  </div>

                  <p className="mt-5 text-[11px] font-semibold uppercase tracking-[0.16em] text-emerald-700">
                    Authenticated
                  </p>
                  <h2 className="mt-1.5 text-xl font-semibold tracking-[-0.02em] text-slate-950">
                    {message || 'Signed in successfully.'}
                  </h2>
                  <p className="mt-1.5 text-sm text-slate-500">
                    Entering Weight Entries
                    {username.trim() ? (
                      <>
                        {' '}
                        as{' '}
                        <span className="font-medium text-slate-800">
                          {username.trim()}
                        </span>
                      </>
                    ) : null}
                    ...
                  </p>

                  <div
                    aria-hidden="true"
                    className="mt-6 h-1 w-full overflow-hidden rounded-full bg-slate-200/80"
                  >
                    <motion.div
                      initial={{ scaleX: 0 }}
                      animate={{ scaleX: 1 }}
                      transition={{
                        duration: 0.78,
                        delay: 0.05,
                        ease: [0.22, 1, 0.36, 1] as const,
                      }}
                      className="h-full w-full origin-left rounded-full bg-gradient-to-r from-[#1e3a5f] to-[#3b6ea5]"
                    />
                  </div>
                </motion.div>
              ) : (
                <motion.div
                  key="login-form"
                  initial={false}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.18, ease: 'easeOut' }}
                >
                  <h2 className="mt-2.5 text-2xl font-semibold tracking-[-0.025em] text-slate-950">
                    Sign in to workspace
                  </h2>
                  <p className="mt-1.5 text-sm text-slate-500">
                    Enter your employee code or corporate email.
                  </p>

                  <form className="mt-7 space-y-5" noValidate onSubmit={handleSubmit}>
              <div className="space-y-4">
                <div>
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <label
                      htmlFor="username"
                      className="block text-xs font-medium text-slate-700"
                    >
                      Employee Code or Email *
                    </label>
                    {username ? (
                      <button
                        type="button"
                        onClick={() => {
                          setUsername('');
                          if (error) setError('');
                          if (fieldErrors.username) {
                            setFieldErrors((current) => ({
                              ...current,
                              username: undefined,
                            }));
                          }
                          document.getElementById('username')?.focus();
                        }}
                        className="cursor-pointer font-mono text-[11px] text-slate-400 transition-colors hover:text-slate-700"
                      >
                        Clear
                      </button>
                    ) : null}
                  </div>
                  <div className="group relative">
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-y-0 left-0 flex w-10 items-center justify-center text-slate-400 transition-colors group-focus-within:text-[#1e3a5f]"
                    >
                      <svg
                        className="h-4 w-4"
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={1.75}
                          d="M15.75 6a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0zM4.501 20.118a7.5 7.5 0 0114.998 0A17.933 17.933 0 0112 21.75c-2.676 0-5.216-.584-7.499-1.632z"
                        />
                      </svg>
                    </span>
                    <input
                      id="username"
                      name="username"
                      type="text"
                      required
                      maxLength={100}
                      autoComplete="username"
                      aria-invalid={Boolean(fieldErrors.username || error)}
                      aria-describedby={
                        fieldErrors.username ? 'login-username-error' : undefined
                      }
                      className={`block h-11 w-full rounded-xl border bg-[#f4f6f9]/70 pl-10 pr-3.5 text-base text-slate-900 shadow-[inset_0_1px_2px_rgba(15,23,42,0.03)] outline-none transition-all duration-150 placeholder:font-sans placeholder:text-slate-400 focus:bg-white sm:text-sm ${
                        isNumericIdentifier ? 'font-mono tracking-wide' : ''
                      } ${
                        fieldErrors.username || error
                          ? 'border-red-300 focus:border-red-500 focus:ring-4 focus:ring-red-100'
                          : 'border-slate-200 focus:border-[#1e3a5f] focus:ring-4 focus:ring-[#1e3a5f]/10'
                      }`}
                      placeholder="e.g. 90012026"
                      value={username}
                      onChange={(event) => {
                        const nextValue = event.target.value.trimStart();
                        setUsername(nextValue);
                        if (error) setError('');
                        if (fieldErrors.username) {
                          updateFieldError('username', nextValue);
                        }
                      }}
                      onBlur={() => updateFieldError('username', username)}
                    />
                  </div>
                  <FieldError
                    id="login-username-error"
                    message={fieldErrors.username}
                  />
                </div>

                <div>
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <label
                      htmlFor="password"
                      className="block text-xs font-medium text-slate-700"
                    >
                      Password *
                    </label>
                    {capsLockOn ? (
                      <span
                        role="status"
                        className="font-mono text-[10px] font-semibold uppercase tracking-wider text-amber-700"
                      >
                        Caps Lock On
                      </span>
                    ) : null}
                  </div>
                  <div className="group relative">
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-y-0 left-0 flex w-10 items-center justify-center text-slate-400 transition-colors group-focus-within:text-[#1e3a5f]"
                    >
                      <svg
                        className="h-4 w-4"
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={1.75}
                          d="M16.5 10.5V6.75a4.5 4.5 0 10-9 0v3.75m-.75 11.25h10.5a2.25 2.25 0 002.25-2.25v-6.75a2.25 2.25 0 00-2.25-2.25H6.75a2.25 2.25 0 00-2.25 2.25v6.75a2.25 2.25 0 002.25 2.25z"
                        />
                      </svg>
                    </span>
                    <input
                      id="password"
                      name="password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      maxLength={200}
                      autoComplete="current-password"
                      aria-invalid={Boolean(fieldErrors.password || error)}
                      aria-describedby={
                        fieldErrors.password
                          ? 'login-password-error'
                          : undefined
                      }
                      className={`block h-11 w-full rounded-xl border bg-[#f4f6f9]/70 pl-10 pr-12 text-base text-slate-900 shadow-[inset_0_1px_2px_rgba(15,23,42,0.03)] outline-none transition-all duration-150 placeholder:text-slate-400 focus:bg-white sm:text-sm ${
                        fieldErrors.password || error
                          ? 'border-red-300 focus:border-red-500 focus:ring-4 focus:ring-red-100'
                          : 'border-slate-200 focus:border-[#1e3a5f] focus:ring-4 focus:ring-[#1e3a5f]/10'
                      }`}
                      placeholder="Enter password"
                      value={password}
                      onKeyDown={handlePasswordKeyState}
                      onKeyUp={handlePasswordKeyState}
                      onChange={(event) => {
                        const nextValue = event.target.value;
                        setPassword(nextValue);
                        if (error) setError('');
                        if (fieldErrors.password) {
                          updateFieldError('password', nextValue);
                        }
                      }}
                      onBlur={() => {
                        setCapsLockOn(false);
                        updateFieldError('password', password);
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((current) => !current)}
                      aria-label={
                        showPassword ? 'Hide password' : 'Show password'
                      }
                      aria-pressed={showPassword}
                      className="absolute inset-y-0 right-0 flex w-11 cursor-pointer items-center justify-center rounded-r-xl text-slate-400 transition-colors hover:text-slate-700"
                    >
                      {showPassword ? (
                        <svg
                          className="h-4 w-4"
                          fill="none"
                          stroke="currentColor"
                          viewBox="0 0 24 24"
                          aria-hidden="true"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={1.8}
                            d="M3.98 8.223A10.477 10.477 0 001.934 12C3.226 16.338 7.244 19.5 12 19.5c.993 0 1.953-.138 2.863-.395M6.228 6.228A10.45 10.45 0 0112 4.5c4.756 0 8.773 3.162 10.065 7.498a10.523 10.523 0 01-4.293 5.774M6.228 6.228L3 3m3.228 3.228l3.65 3.65m7.894 7.894L21 21m-3.228-3.228l-3.65-3.65m0 0a3 3 0 10-4.243-4.243m4.242 4.242L9.88 9.88"
                          />
                        </svg>
                      ) : (
                        <svg
                          className="h-4 w-4"
                          fill="none"
                          stroke="currentColor"
                          viewBox="0 0 24 24"
                          aria-hidden="true"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={1.8}
                            d="M2.036 12.322a1.012 1.012 0 010-.639C3.423 7.51 7.36 4.5 12 4.5c4.638 0 8.573 3.007 9.963 7.178.07.207.07.431 0 .639C20.577 16.49 16.64 19.5 12 19.5c-4.638 0-8.573-3.007-9.963-7.178z"
                          />
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={1.8}
                            d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"
                          />
                        </svg>
                      )}
                    </button>
                  </div>
                  <FieldError
                    id="login-password-error"
                    message={fieldErrors.password}
                  />
                </div>
              </div>

              {error ? (
                <div
                  role="alert"
                  aria-live="assertive"
                  className="animate-shake flex items-start gap-2 rounded-xl border border-red-200 bg-red-50/90 px-3.5 py-2.5 text-xs font-medium text-red-800"
                >
                  <span
                    className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-red-600"
                    aria-hidden="true"
                  />
                  <span>{error}</span>
                </div>
              ) : null}

              <button
                type="submit"
                disabled={isSubmitting || isSignedIn}
                aria-busy={isSubmitting && !isSignedIn}
                className="group flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-[#254773] to-[#193252] px-4 text-sm font-semibold text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.16),0_1px_2px_rgba(15,23,42,0.14)] transition-all duration-150 hover:from-[#1f3d63] hover:to-[#13263f] active:scale-[0.99] disabled:cursor-not-allowed disabled:bg-slate-300 disabled:from-transparent disabled:to-transparent disabled:text-slate-600 disabled:shadow-none"
              >
                {isSubmitting ? (
                  <>
                    <svg
                      className="h-4 w-4 animate-spin"
                      viewBox="0 0 24 24"
                      aria-hidden="true"
                    >
                      <circle
                        className="opacity-25"
                        cx="12"
                        cy="12"
                        r="10"
                        stroke="currentColor"
                        strokeWidth="4"
                        fill="none"
                      />
                      <path
                        className="opacity-75"
                        fill="currentColor"
                        d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.814 3 7.938l3-2.647z"
                      />
                    </svg>
                    Signing in...
                  </>
                ) : (
                  <>
                    <span>Sign in</span>
                    <svg
                      className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-0.5"
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                      aria-hidden="true"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M13.5 4.5L21 12m0 0l-7.5 7.5M21 12H3"
                      />
                    </svg>
                  </>
                )}
              </button>
            </form>

                  <div className="mt-8 border-t border-slate-200/80 pt-5">
                    <p className="text-xs leading-5 text-slate-500">
                      Contact your system administrator if your account is inactive or
                      your password requires a reset.
                    </p>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        </section>
      </main>
    </MotionConfig>
  );
}
