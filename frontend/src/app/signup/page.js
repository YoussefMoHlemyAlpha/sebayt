'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { saveSession, signupAdmin } from '@/lib/api';

const nextSteps = [
  {
    title: 'Create your own LMS',
    description: 'Spin up a fully branded academy in a short guided setup — you become its owner with full access.',
    icon: (
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
    )
  },
  {
    title: 'Or join an existing one',
    description: 'Been invited by email or phone? Accept the invitation from your notifications to join as an admin.',
    icon: (
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a4 4 0 00-3-3.87M9 20H4v-2a4 4 0 013-3.87m6-1.13a4 4 0 10-4-4 4 4 0 004 4z" />
    )
  }
];

export default function SignupPage() {
  const router = useRouter();
  const [form, setForm] = useState({ name: '', email: '', phone: '', password: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const passwordScore = useMemo(() => {
    return [
      form.password.length >= 8,
      /[A-Z]/.test(form.password),
      /[0-9]/.test(form.password)
    ].filter(Boolean).length;
  }, [form.password]);

  const updateField = (field, value) => {
    setForm((current) => ({ ...current, [field]: value }));
  };

  const submitSignup = async (event) => {
    event.preventDefault();
    setError('');
    setLoading(true);

    try {
      const session = await signupAdmin({
        admin: {
          name: form.name,
          email: form.email,
          phone: form.phone,
          password: form.password
        }
      });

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
      <div className="absolute -top-44 left-1/2 h-[38rem] w-[38rem] -translate-x-1/2 rounded-full bg-brand-gold/10 blur-[140px] animate-aurora"></div>
      <div className="absolute bottom-0 right-0 h-[32rem] w-[32rem] rounded-full bg-blue-500/10 blur-[130px] animate-aurora"></div>
      <div className="absolute inset-0 bg-[linear-gradient(to_right,#ffffff06_1px,transparent_1px),linear-gradient(to_bottom,#ffffff06_1px,transparent_1px)] bg-[size:4rem_4rem] [mask-image:radial-gradient(ellipse_80%_65%_at_50%_0%,#000_35%,transparent_100%)]"></div>

      <section className="relative z-10 min-h-screen px-4 py-8 sm:px-6 lg:px-8">
        <div className="mx-auto flex max-w-7xl items-center justify-between">
          <Link href="/" className="text-2xl font-display font-bold flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-br from-brand-gold to-brand-gold-dark text-brand-blue shadow-[0_0_20px_rgba(255,215,0,0.35)]">
              <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
              </svg>
            </span>
            <span className="text-white">SEBAYT <span className="text-brand-gold text-lg">LMS</span></span>
          </Link>
          <Link href="/login" className="btn-secondary px-5 py-2 text-sm">
            Sign In
          </Link>
        </div>

        <div className="mx-auto grid max-w-7xl gap-10 py-12 lg:grid-cols-[1fr_1fr] lg:py-20">
          {/* Left: explainer */}
          <div className="flex flex-col justify-center">
            <div className="mb-6 inline-flex w-fit items-center gap-2 rounded-full glass-panel px-4 py-1.5">
              <span className="flex h-5 items-center rounded-full bg-brand-gold/15 px-2 text-xs font-bold text-brand-gold">Step 1 of 2</span>
              <span className="font-display text-sm font-medium text-gray-300">Create your account</span>
            </div>
            <h1 className="font-display text-4xl font-extrabold leading-tight text-white md:text-6xl">
              Start with your
              <span className="text-gradient-gold"> admin account</span>
            </h1>
            <p className="mt-6 max-w-xl text-lg leading-relaxed text-gray-300">
              First, create your personal admin account. Right after, you&apos;ll choose how to get started —
              launch your own branded LMS, or join one you&apos;ve been invited to.
            </p>

            <div className="mt-10 space-y-4">
              {nextSteps.map((step) => (
                <div key={step.title} className="glass-panel flex items-start gap-4 rounded-xl p-5">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-brand-gold/15 text-brand-gold">
                    <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">{step.icon}</svg>
                  </span>
                  <div>
                    <p className="font-display font-semibold text-white">{step.title}</p>
                    <p className="mt-1 text-sm leading-relaxed text-gray-400">{step.description}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Right: account form */}
          <form onSubmit={submitSignup} className="glass-panel gold-ring h-fit rounded-2xl p-5 shadow-2xl sm:p-8 lg:mt-4">
            <h2 className="font-display text-2xl font-bold text-white">Create account</h2>
            <p className="mt-1 text-sm text-gray-400">No credit card required.</p>

            <div className="mt-6 space-y-5">
              <label className="block space-y-2">
                <span className="text-sm font-medium text-gray-300">Full name</span>
                <input
                  required
                  value={form.name}
                  onChange={(event) => updateField('name', event.target.value)}
                  className="w-full rounded-lg border border-brand-blue-lighter bg-brand-blue-light/80 px-4 py-3 text-white outline-none transition focus:border-brand-gold"
                  placeholder="Ziad Abdelkader"
                />
              </label>

              <label className="block space-y-2">
                <span className="text-sm font-medium text-gray-300">Work email</span>
                <input
                  required
                  type="email"
                  value={form.email}
                  onChange={(event) => updateField('email', event.target.value)}
                  className="w-full rounded-lg border border-brand-blue-lighter bg-brand-blue-light/80 px-4 py-3 text-white outline-none transition focus:border-brand-gold"
                  placeholder="admin@academy.com"
                />
              </label>

              <label className="block space-y-2">
                <span className="flex items-center justify-between text-sm font-medium text-gray-300">
                  Phone <span className="text-xs font-normal text-gray-500">Optional · international format</span>
                </span>
                <input
                  value={form.phone}
                  onChange={(event) => updateField('phone', event.target.value)}
                  className="w-full rounded-lg border border-brand-blue-lighter bg-brand-blue-light/80 px-4 py-3 text-white outline-none transition focus:border-brand-gold"
                  placeholder="+20 100 123 4567"
                />
              </label>

              <label className="block space-y-2">
                <span className="text-sm font-medium text-gray-300">Password</span>
                <input
                  required
                  minLength={8}
                  type="password"
                  value={form.password}
                  onChange={(event) => updateField('password', event.target.value)}
                  className="w-full rounded-lg border border-brand-blue-lighter bg-brand-blue-light/80 px-4 py-3 text-white outline-none transition focus:border-brand-gold"
                  placeholder="At least 8 characters"
                />
                <span className="grid grid-cols-3 gap-1">
                  {[0, 1, 2].map((level) => (
                    <span
                      key={level}
                      className={`h-1 rounded-full transition-colors ${passwordScore > level ? 'bg-brand-gold' : 'bg-brand-blue-lighter'}`}
                    ></span>
                  ))}
                </span>
              </label>
            </div>

            {error && (
              <div className="mt-5 rounded-lg border border-red-400/30 bg-red-500/10 px-4 py-3 text-sm text-red-200">
                {error}
              </div>
            )}

            <button disabled={loading} className="btn-primary mt-7 w-full py-4 text-base disabled:cursor-not-allowed disabled:opacity-60">
              {loading ? 'Creating account…' : 'Create account & continue'}
            </button>

            <p className="mt-5 text-center text-sm text-gray-400">
              Already have an account?{' '}
              <Link href="/login" className="font-semibold text-brand-gold hover:text-brand-gold-light">
                Sign in
              </Link>
            </p>
          </form>
        </div>
      </section>
    </main>
  );
}
