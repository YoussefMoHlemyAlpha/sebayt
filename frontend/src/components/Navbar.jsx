'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';

const navLinks = [
  { href: '#ai-features', label: 'AI Engine' },
  { href: '#how-it-works', label: 'How it works' },
  { href: '#core-features', label: 'Platform' },
  { href: '#pricing', label: 'Pricing' },
];

function Logo() {
  return (
    <Link href="/" className="text-2xl font-display font-bold flex items-center gap-2.5">
      <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-brand-gold to-brand-gold-dark flex items-center justify-center text-brand-blue shadow-[0_0_20px_rgba(255,215,0,0.35)]">
        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
        </svg>
      </div>
      <span className="text-white tracking-tight">SEBAYT <span className="text-brand-gold font-display font-medium text-lg">LMS</span></span>
    </Link>
  );
}

export default function Navbar() {
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 20);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <nav
      className={`fixed w-full z-50 top-0 transition-all duration-300 ${
        scrolled
          ? 'glass-panel border-b border-brand-blue-lighter/60 shadow-lg shadow-black/20'
          : 'bg-transparent border-b border-transparent'
      }`}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between items-center h-20">
          <div className="flex-shrink-0 flex items-center">
            <Logo />
          </div>

          <div className="hidden md:flex space-x-8 items-center">
            {navLinks.map((l) => (
              <Link
                key={l.href}
                href={l.href}
                className="text-gray-300 hover:text-brand-gold transition-colors font-medium text-[15px]"
              >
                {l.label}
              </Link>
            ))}
          </div>

          <div className="hidden md:flex items-center space-x-3">
            <Link href="/login" className="btn-secondary px-5 py-2 text-sm">Sign In</Link>
            <Link href="/signup" className="btn-primary px-5 py-2 text-sm glow-hover">Sign Up</Link>
          </div>

          <div className="md:hidden flex items-center">
            <button
              onClick={() => setOpen((v) => !v)}
              aria-label="Toggle menu"
              aria-expanded={open}
              className="text-white hover:text-brand-gold focus:outline-none p-2"
            >
              {open ? (
                <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
                </svg>
              ) : (
                <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 6h16M4 12h16M4 18h16" />
                </svg>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile menu */}
      <div
        className={`md:hidden overflow-hidden transition-all duration-300 glass-panel border-t border-brand-blue-lighter/40 ${
          open ? 'max-h-96 opacity-100' : 'max-h-0 opacity-0'
        }`}
      >
        <div className="px-4 py-6 flex flex-col gap-4">
          {navLinks.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              onClick={() => setOpen(false)}
              className="text-gray-200 hover:text-brand-gold transition-colors font-medium py-1"
            >
              {l.label}
            </Link>
          ))}
          <div className="flex flex-col gap-3 pt-2">
            <Link href="/login" onClick={() => setOpen(false)} className="btn-secondary text-center py-2.5">Sign In</Link>
            <Link href="/signup" onClick={() => setOpen(false)} className="btn-primary text-center py-2.5">Sign Up</Link>
          </div>
        </div>
      </div>
    </nav>
  );
}
