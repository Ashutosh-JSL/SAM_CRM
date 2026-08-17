'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';
import { signIn } from 'next-auth/react';
import { useRouter } from 'next/navigation';

export default function LoginPage() {
  const router = useRouter();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formVisible, setFormVisible] = useState(false);

  // Trigger form animation on mount
  if (typeof window !== 'undefined' && !formVisible) {
    setTimeout(() => setFormVisible(true), 100);
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setMessage('');
    setIsSubmitting(true);

    try {
      const response = await signIn('credentials', {
        username,
        password,
        redirect: false,
      });

      if (response?.error) {
        setError(response.error);
        return;
      }

      setMessage('Signed in successfully.');
      setPassword('');
      router.replace('/');
      router.refresh();
    } catch {
      setError('Could not reach the login service. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <main className="fixed inset-0 flex h-screen w-full overflow-hidden bg-white text-slate-950">
      {/* Background Image - Full Coverage, No Fading */}
      <div
        className="absolute inset-0 z-0"
        style={{
          backgroundImage: `url('/Coil%20Weight.png')`,
          backgroundSize: 'cover',
          backgroundPosition: 'center',
          backgroundRepeat: 'no-repeat',
        }}
      />

      {/* Abstract Blur Shapes for Branding Visibility */}
      <div className="absolute inset-0 z-0 overflow-hidden">
        {/* Large blurred circle - teal/green tone matching brand */}
        <div
          className="absolute -left-20 top-1/4 h-96 w-96 rounded-full blur-[80px] opacity-40"
          style={{
            background: 'radial-gradient(circle, rgba(27,132,132,0.4) 0%, rgba(18,60,53,0.2) 50%, transparent 100%)',
          }}
        />
        {/* Second blurred circle - golden accent */}
        <div
          className="absolute bottom-0 right-0 h-[500px] w-[500px] rounded-full blur-[90px] opacity-30"
          style={{
            background: 'radial-gradient(circle, rgba(244,185,66,0.3) 0%, rgba(244,213,141,0.15) 40%, transparent 70%)',
          }}
        />
        {/* Third blurred shape - subtle teal ripple */}
        <div
          className="absolute left-1/3 top-1/3 h-64 w-64 rounded-full blur-[70px] opacity-25"
          style={{
            background: 'radial-gradient(circle, rgba(27,132,132,0.35) 0%, transparent 60%)',
          }}
        />
      </div>

      {/* Top Left Branding Section with Gradient Background and Framer Motion */}
      <motion.div
        initial={{ x: '-100%', opacity: 0 }}
        animate={{ x: '0%', opacity: 1 }}
        transition={{ type: 'tween', duration: 0.8, ease: 'easeOut' }}
        className="absolute left-0 top-4 z-20 flex w-full items-start overflow-hidden p-6 md:left-8 md:p-8"
      >
        {/* Gradient Background with Framer Motion */}
        <motion.div
          initial={{ scale: 0.8, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: 'tween', duration: 1, delay: 0.2, ease: 'easeOut' }}
          className="relative flex items-center gap-4 rounded-xl bg-slate-900/80 px-4 py-3 shadow-lg ring-1 ring-white/10 backdrop-blur-md"
        >
          {/* Animated Gradient Glow Effect */}
          <motion.div
            animate={{
              background: [
                'radial-gradient(circle at 0% 0%, rgba(27,132,132,0.6) 0%, transparent 50%)',
                'radial-gradient(circle at 10% 10%, rgba(244,185,66,0.4) 0%, transparent 40%)',
                'radial-gradient(circle at 0% 0%, rgba(27,132,132,0.6) 0%, transparent 50%)',
              ],
            }}
            transition={{ duration: 3, repeat: Infinity, ease: 'easeInOut' }}
            className="absolute -left-4 -top-4 h-32 w-32 rounded-full blur-2xl"
          />

          {/* Logo */}
          <motion.div
            initial={{ rotate: -10, opacity: 0 }}
            animate={{ rotate: 0, opacity: 1 }}
            transition={{ type: 'tween', duration: 0.6, delay: 0.4 }}
          >
            <img
              src="/Jslogo.png"
              alt="Jindal Stainless Limited Logo"
              className="h-12 w-auto object-contain md:h-14"
            />
          </motion.div>

          {/* Brand Text */}
          <motion.div
            initial={{ x: -20, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            transition={{ type: 'tween', duration: 0.6, delay: 0.5 }}
            className="text-white"
          >
            <h1 className="text-xl font-bold tracking-tight md:text-2xl text-white">
              Jindal Stainless Limited
            </h1>
            <p className="mt-1 text-xs text-[#f4b942]/90 md:text-sm">
              A $3B Enterprise with a Global Presence
            </p>
          </motion.div>
        </motion.div>

        {/* Decorative Gradient Elements */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: [0, 0.4, 0] }}
          transition={{ duration: 3, repeat: Infinity, ease: 'easeInOut' }}
          className="absolute -left-12 top-1/4 h-48 w-48 rounded-full bg-gradient-to-br from-[#1b8484]/40 to-transparent blur-2xl"
        />
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: [0, 0.3, 0] }}
          transition={{ duration: 4, repeat: Infinity, delay: 0.5, ease: 'easeInOut' }}
          className="absolute -left-8 top-1/2 h-32 w-32 rounded-full bg-gradient-to-br from-[#f4b942]/30 to-transparent blur-xl"
        />
      </motion.div>

      {/* Login Form - Right Side */}
      <section className="absolute inset-y-0 right-[-20%] z-30 flex w-[60%] items-center justify-start overflow-hidden p-8 md:p-12">
        <div
          className={`flex max-w-md flex-col overflow-hidden rounded-2xl border border-white/10 bg-transparent/80 shadow-[0_25px_80px_rgba(18,60,53,0)] backdrop-blur-sm transition-all duration-700 ease-out sm:p-10 ${
            formVisible
              ? 'translate-y-0 opacity-100 scale-100'
              : 'translate-y-8 opacity-0 scale-95'
          }`}
        >
          {/* Jindal Branding on Form */}
          <div className="mb-6 text-center">
            {/* <img
              src="/Jslogo.png"
              alt="Jindal Stainless Limited Logo"
              className="mx-auto mb-4 h-20 w-auto object-contain"
            /> */}
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-white">
              Secure Access
            </p>
            <h2 className="mt-2 text-xl font-bold text-slate-950">
              Employee Login Portal
            </h2>
          </div>

          {/* Form */}
          <form className="mt-8 space-y-5" onSubmit={handleSubmit}>
            <div className="space-y-4">
              <div>
                <label
                  htmlFor="username"
                  className="mb-2 block text-sm font-semibold text-white"
                >
                  Employee Code / Email
                </label>
                <input
                  id="username"
                  name="username"
                  type="text"
                  required
                  autoComplete="username"
                  className={`block w-full rounded-lg border ${error ? 'border-red-300 focus:border-red-500 focus:ring-red-200' : 'border-slate-200 focus:border-[#1b8484] focus:ring-[#1b8484]/15'} bg-white/50 px-4 py-3.5 text-slate-950 outline-none transition-all duration-300 hover:bg-white focus:bg-white sm:text-sm`}
                  placeholder="Enter employee code or email"
                  value={username}
                  onChange={(event) =>
                    setUsername(event.target.value.trimStart())
                  }
                />
              </div>

              <div>
                <label
                  htmlFor="password"
                  className="mb-2 block text-sm font-semibold text-white"
                >
                  Password
                </label>
                <input
                  id="password"
                  name="password"
                  type="password"
                  required
                  autoComplete="current-password"
                  className={`block w-full rounded-lg border ${error ? 'border-red-300 focus:border-red-500 focus:ring-red-200' : 'border-slate-200 focus:border-[#1b8484] focus:ring-[#1b8484]/15'} bg-white/50 px-4 py-3.5 text-slate-950 outline-none transition-all duration-300 hover:bg-white focus:bg-white sm:text-sm`}
                  placeholder="Enter password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                />
              </div>
            </div>

            {/* Error and Success Messages */}
            {error && (
              <div className="animate-shake rounded-lg border border-red-200 bg-red-50/80 px-4 py-3 text-sm font-medium text-red-700 backdrop-blur">
                {error}
              </div>
            )}

            {message && (
              <div className="rounded-lg border border-emerald-200 bg-emerald-50/80 px-4 py-3 text-sm font-medium text-emerald-700 backdrop-blur">
                {message}
              </div>
            )}

            {/* Submit Button */}
            <button
              type="submit"
              disabled={isSubmitting}
              className={`group relative flex h-12 w-full items-center justify-center overflow-hidden rounded-lg bg-gradient-to-r from-[#123c35] to-[#0f2b27] px-6 font-semibold text-white shadow-lg shadow-[#123c35]/30 transition-all duration-300 hover:shadow-xl hover:shadow-[#123c35]/40 hover:-translate-y-0.5 active:scale-98 disabled:cursor-not-allowed disabled:opacity-70 disabled:hover:-translate-y-0 ${
                isSubmitting ? 'pointer-events-none' : ''
              }`}
            >
              <div className="absolute inset-0 bg-gradient-to-r from-[#f4b942] to-[#f4d58d] opacity-0 transition-opacity duration-300 group-hover:opacity-10" />
              <span className="relative flex items-center gap-2">
                {isSubmitting ? (
                  <>
                    <svg className="h-5 w-5 animate-spin" viewBox="0 0 24 24">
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
                  'Sign in'
                )}
              </span>
            </button>
          </form>

          {/* Footer */}
          <div className="mt-6 border-t border-slate-100 pt-5 text-center text-xs leading-5 text-slate-400">
            Contact your administrator if your account is inactive or your
            password needs to be reset.
          </div>
        </div>
      </section>
    </main>
  );
}
