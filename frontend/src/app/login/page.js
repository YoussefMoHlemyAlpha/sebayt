'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { saveSession, signinAdmin } from '@/lib/api';

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const submitSignin = async (event) => {
    event.preventDefault();
    setError('');
    setLoading(true);

    try {
      const session = await signinAdmin({ email, password });

      saveSession(session);
      router.push('/dashboard');
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="min-h-screen bg-brand-blue relative overflow-hidden">
      <div className="absolute -top-40 right-1/4 h-[35rem] w-[35rem] rounded-full bg-brand-gold/10 blur-[140px]"></div>
      <div className="absolute bottom-0 left-0 h-[34rem] w-[34rem] rounded-full bg-blue-500/10 blur-[130px]"></div>

      <section className="relative z-10 grid min-h-screen lg:grid-cols-[0.95fr_1.05fr]">
        <div className="flex flex-col justify-between px-5 py-8 sm:px-8 lg:px-14">
          <Link href="/" className="text-2xl font-display font-bold flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-br from-brand-gold to-brand-gold-dark text-brand-blue shadow-[0_0_20px_rgba(255,215,0,0.35)]">
              <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
              </svg>
            </span>
            <span className="text-white">SEBAYT <span className="text-brand-gold text-lg">LMS</span></span>
          </Link>

          <div className="mx-auto w-full max-w-md py-14">
            <div className="mb-6 inline-flex items-center gap-2 rounded-full glass-panel px-4 py-1.5">
              <span className="h-2 w-2 rounded-full bg-brand-gold"></span>
              <span className="font-display text-sm font-medium text-brand-gold">Admin access</span>
            </div>
            <h1 className="font-display text-4xl font-extrabold text-white">
              Welcome back to your <span className="text-gradient-gold">LMS workspace</span>
            </h1>
            <p className="mt-4 text-gray-300">
              Sign in with your owner account to continue managing your academy.
            </p>

            <form onSubmit={submitSignin} className="mt-8 space-y-5">
              <label className="block space-y-2">
                <span className="text-sm font-medium text-gray-300">Work email</span>
                <input
                  required
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  className="w-full rounded-lg border border-brand-blue-lighter bg-brand-blue-light/80 px-4 py-3 text-white outline-none transition focus:border-brand-gold"
                  placeholder="admin@academy.com"
                />
              </label>

              <label className="block space-y-2">
                <span className="text-sm font-medium text-gray-300">Password</span>
                <input
                  required
                  type="password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  className="w-full rounded-lg border border-brand-blue-lighter bg-brand-blue-light/80 px-4 py-3 text-white outline-none transition focus:border-brand-gold"
                  placeholder="Your password"
                />
              </label>

              {error && (
                <div className="rounded-lg border border-red-400/30 bg-red-500/10 px-4 py-3 text-sm text-red-200">
                  {error}
                </div>
              )}

              <button disabled={loading} className="btn-primary w-full py-4 text-base disabled:cursor-not-allowed disabled:opacity-60">
                {loading ? 'Signing in...' : 'Sign In'}
              </button>
            </form>

            <p className="mt-7 text-center text-sm text-gray-400">
              New to SEBAYT?{' '}
              <Link href="/signup" className="font-semibold text-brand-gold hover:text-brand-gold-light">
                Create your LMS
              </Link>
            </p>
          </div>

          <p className="text-sm text-gray-500">SEBAYT LMS Builder</p>
        </div>

        <div className="hidden border-l border-brand-blue-lighter/60 bg-brand-blue-light/30 p-10 lg:flex lg:items-center">
          <div className="glass-panel gold-ring w-full rounded-2xl p-8 shadow-2xl">
            <div className="flex items-center justify-between border-b border-brand-blue-lighter/60 pb-5">
              <div>
                <p className="text-sm text-gray-400">Workspace status</p>
                <h2 className="font-display text-2xl font-bold text-white">Academy command center</h2>
              </div>
              <span className="rounded-full border border-brand-gold/30 bg-brand-gold/10 px-3 py-1 text-sm text-brand-gold">Live</span>
            </div>

            <div className="mt-7 grid gap-4">
              {[
                ['Courses', '18 drafts ready'],
                ['Students', '2,460 active'],
                ['Revenue', '$48.2K tracked']
              ].map(([label, value]) => (
                <div key={label} className="rounded-xl border border-brand-blue-lighter/70 bg-brand-blue/50 p-5">
                  <p className="text-sm text-gray-400">{label}</p>
                  <p className="mt-2 font-display text-2xl font-bold text-white">{value}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
