'use client';

import { useEffect, useRef, useState } from 'react';
import { useDashboard } from '@/app/dashboard/DashboardContext';
import CreateLmsWizard from './CreateLmsWizard';

function LmsAvatar({ name, logo, size = 'h-9 w-9' }) {
  if (logo) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={logo} alt={name} className={`${size} rounded-lg object-cover`} />;
  }

  return (
    <span className={`${size} flex items-center justify-center rounded-lg bg-gradient-to-br from-brand-gold to-brand-gold-dark font-display font-bold text-brand-blue`}>
      {(name || '?').slice(0, 1).toUpperCase()}
    </span>
  );
}

export default function LmsSwitcher() {
  const { lmsList, currentLms, setCurrentLms, refresh } = useDashboard();
  const [open, setOpen] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const containerRef = useRef(null);

  useEffect(() => {
    const onClick = (event) => {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, []);

  const handleCreated = async (lms) => {
    setShowCreate(false);
    setOpen(false);
    await refresh();
    if (lms && lms.id) {
      setCurrentLms(lms.id);
    }
  };

  const select = (lms) => {
    setCurrentLms(lms.id);
    setOpen(false);
  };

  return (
    <div className="relative" ref={containerRef}>
      <button
        onClick={() => setOpen((value) => !value)}
        className="flex w-full items-center gap-3 rounded-xl border border-brand-blue-lighter/70 bg-brand-blue/50 px-3 py-2.5 text-left transition hover:border-brand-gold/40"
      >
        <LmsAvatar name={currentLms?.name} logo={currentLms?.logo} />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-display font-semibold text-white">
            {currentLms ? currentLms.name : 'Select LMS'}
          </span>
          <span className="block truncate text-xs capitalize text-brand-gold">
            {currentLms ? (currentLms.roleName || currentLms.accountType || 'Member') : '—'}
          </span>
        </span>
        <svg className={`h-4 w-4 shrink-0 text-gray-400 transition-transform ${open ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      {open ? (
        <div className="absolute left-0 right-0 top-full z-50 mt-2 overflow-hidden rounded-xl border border-brand-blue-lighter/70 bg-brand-blue-light shadow-2xl">
          <p className="px-3 pb-1 pt-3 text-[11px] uppercase tracking-wider text-gray-500">Your LMSs</p>
          <div className="max-h-64 overflow-y-auto py-1">
            {lmsList.map((lms) => {
              const active = currentLms && String(lms.id) === String(currentLms.id);
              return (
                <button
                  key={lms.id}
                  onClick={() => select(lms)}
                  className={`flex w-full items-center gap-3 px-3 py-2.5 text-left transition hover:bg-brand-blue-lighter/40 ${active ? 'bg-brand-gold/10' : ''}`}
                >
                  <LmsAvatar name={lms.name} logo={lms.logo} size="h-8 w-8" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-white">{lms.name}</span>
                    <span className="block truncate text-xs capitalize text-gray-400">
                      {lms.roleName || lms.accountType || 'Member'}
                    </span>
                  </span>
                  {active ? (
                    <svg className="h-4 w-4 shrink-0 text-brand-gold" fill="currentColor" viewBox="0 0 20 20">
                      <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                    </svg>
                  ) : null}
                </button>
              );
            })}
          </div>
          <button
            onClick={() => setShowCreate(true)}
            className="flex w-full items-center gap-2 border-t border-brand-blue-lighter/60 px-3 py-3 text-left text-sm font-medium text-brand-gold transition hover:bg-brand-blue-lighter/40"
          >
            <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
            </svg>
            Create new LMS
          </button>
        </div>
      ) : null}

      {showCreate ? (
        <CreateLmsWizard onClose={() => setShowCreate(false)} onCreated={handleCreated} />
      ) : null}
    </div>
  );
}
