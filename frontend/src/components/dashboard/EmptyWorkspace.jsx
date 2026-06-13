'use client';

import { useState } from 'react';
import { useDashboard } from '@/app/dashboard/DashboardContext';
import { respondInvitation } from '@/lib/api';
import CreateLmsWizard from './CreateLmsWizard';

const joinSteps = [
  'An owner or admin invites your email or phone to their LMS.',
  'The invitation lands in your notifications (the bell, top right).',
  'Accept it to join their academy with the role they assigned.'
];

export default function EmptyWorkspace() {
  const { session, notifications, refresh, setCurrentLms } = useDashboard();
  const [showWizard, setShowWizard] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState('');

  const pendingInvites = notifications.filter((note) => note.type === 'invitation' && !note.read);

  const handleCreated = async (lms) => {
    setShowWizard(false);
    await refresh();
    if (lms && lms.id) {
      setCurrentLms(lms.id);
    }
  };

  const respond = async (invitationId, action) => {
    setBusyId(invitationId);
    setError('');
    try {
      await respondInvitation(invitationId, action);
      await refresh();
    } catch (respondError) {
      setError(respondError.message || 'Action failed');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="mx-auto max-w-5xl">
      <div className="text-center">
        <span className="inline-flex items-center gap-2 rounded-full glass-panel px-4 py-1.5 text-sm">
          <span className="h-2 w-2 rounded-full bg-brand-gold"></span>
          <span className="font-display font-medium text-brand-gold">Welcome, {session.admin.name.split(' ')[0]} 👋</span>
        </span>
        <h1 className="mt-6 font-display text-4xl font-extrabold text-white md:text-5xl">
          Let&apos;s set up your <span className="text-gradient-gold">workspace</span>
        </h1>
        <p className="mx-auto mt-4 max-w-xl text-lg text-gray-300">
          Your account is ready. Now choose how you want to get started — launch your own academy,
          or join one you&apos;ve been invited to.
        </p>
      </div>

      <div className="mt-12 grid gap-6 lg:grid-cols-2">
        {/* Create */}
        <div className="glass-panel gold-ring flex flex-col rounded-2xl p-7">
          <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-brand-gold/15 text-brand-gold">
            <svg className="h-6 w-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
            </svg>
          </span>
          <h2 className="mt-5 font-display text-2xl font-bold text-white">Create your own LMS</h2>
          <p className="mt-2 flex-1 leading-relaxed text-gray-400">
            Build a fully branded academy in a short guided setup — name, domain, currency, and branding.
            You become the <span className="text-brand-gold">owner with full access</span>, and can invite
            your team afterwards.
          </p>
          <ul className="mt-5 space-y-2">
            {['Own branding & domain', '0% transaction fees', 'AI question generation & grading'].map((item) => (
              <li key={item} className="flex items-center gap-2.5 text-sm text-gray-300">
                <svg className="h-4 w-4 shrink-0 text-brand-gold" fill="currentColor" viewBox="0 0 20 20">
                  <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                </svg>
                {item}
              </li>
            ))}
          </ul>
          <button onClick={() => setShowWizard(true)} className="btn-primary mt-7 w-full py-3 glow-hover">
            Create my LMS
          </button>
        </div>

        {/* Join */}
        <div className="glass-panel flex flex-col rounded-2xl p-7">
          <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-blue-500/15 text-blue-200">
            <svg className="h-6 w-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a4 4 0 00-3-3.87M9 20H4v-2a4 4 0 013-3.87m6-1.13a4 4 0 10-4-4 4 4 0 004 4z" />
            </svg>
          </span>
          <h2 className="mt-5 font-display text-2xl font-bold text-white">Join an existing LMS</h2>
          <p className="mt-2 leading-relaxed text-gray-400">
            Joining someone else&apos;s academy as an admin happens by invitation:
          </p>
          <ol className="mt-4 flex-1 space-y-3">
            {joinSteps.map((stepText, index) => (
              <li key={index} className="flex gap-3">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-blue-lighter text-xs font-bold text-brand-gold">
                  {index + 1}
                </span>
                <span className="text-sm leading-relaxed text-gray-300">{stepText}</span>
              </li>
            ))}
          </ol>

          {/* Pending invitations */}
          <div className="mt-5 rounded-xl border border-brand-blue-lighter/60 bg-brand-blue/40 p-4">
            <p className="text-xs uppercase tracking-wider text-gray-500">Pending invitations</p>
            {error ? <p className="mt-2 text-sm text-red-300">{error}</p> : null}
            {pendingInvites.length === 0 ? (
              <p className="mt-2 text-sm text-gray-500">
                No invitations yet. Ask an owner to invite your email or phone.
              </p>
            ) : (
              <ul className="mt-3 space-y-3">
                {pendingInvites.map((note) => (
                  <li key={note.id} className="rounded-lg border border-brand-blue-lighter/70 bg-brand-blue-light/60 p-3">
                    <p className="text-sm text-gray-200">{note.message}</p>
                    <div className="mt-2.5 flex gap-2">
                      <button
                        disabled={busyId === note.data.invitationId}
                        onClick={() => respond(note.data.invitationId, 'accept')}
                        className="rounded-md bg-brand-gold px-3 py-1 text-xs font-semibold text-brand-blue transition hover:bg-brand-gold-dark disabled:opacity-50"
                      >
                        Accept
                      </button>
                      <button
                        disabled={busyId === note.data.invitationId}
                        onClick={() => respond(note.data.invitationId, 'decline')}
                        className="rounded-md border border-brand-blue-lighter px-3 py-1 text-xs font-semibold text-gray-300 transition hover:bg-brand-blue-lighter/50 disabled:opacity-50"
                      >
                        Refuse
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>

      {showWizard ? <CreateLmsWizard onClose={() => setShowWizard(false)} onCreated={handleCreated} /> : null}
    </div>
  );
}
