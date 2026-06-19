'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useDashboard } from '@/app/dashboard/DashboardContext';
import { respondInvitation, markNotificationRead } from '@/lib/api';

const typeStyles = {
  invitation: 'text-brand-gold',
  invitation_accepted: 'text-green-400',
  invitation_declined: 'text-red-300',
  ownership_transfer: 'text-brand-gold',
  ownership_transfer_accepted: 'text-green-400',
  ownership_transfer_declined: 'text-red-300',
  member_removed: 'text-red-300',
  role_changed: 'text-brand-gold',
  sale: 'text-green-400',
  refund: 'text-red-300',
  extension_request: 'text-blue-200',
  info: 'text-blue-200'
};

// Notifications that carry an actionable invitation/transfer the user can answer.
const ACTIONABLE_TYPES = ['invitation', 'ownership_transfer'];

function NotificationItem({ note, onRespond, onRead, onDismiss, onOpen, busy }) {
  const isPendingInvite = ACTIONABLE_TYPES.includes(note.type) && !note.read && note.data?.invitationId;
  const hasLink = Boolean(note.link) && !isPendingInvite;

  return (
    <div className={`group relative border-b border-brand-blue-lighter/40 px-4 py-3 ${note.read ? 'opacity-70' : ''}`}>
      <button
        type="button"
        onClick={() => onDismiss(note)}
        className="absolute right-2 top-2 hidden h-5 w-5 items-center justify-center rounded text-gray-500 transition hover:text-red-300 group-hover:flex"
        aria-label="Dismiss notification"
      >
        ×
      </button>
      <div className="flex items-start gap-2">
        <span className={`mt-1 h-2 w-2 shrink-0 rounded-full ${note.read ? 'bg-transparent' : 'bg-brand-gold'}`}></span>
        <div className="min-w-0 flex-1">
          <p
            className={`text-sm font-medium ${typeStyles[note.type] || 'text-white'} ${hasLink ? 'cursor-pointer hover:underline' : ''}`}
            onClick={hasLink ? () => onOpen(note) : undefined}
          >
            {note.title}
          </p>
          <p className="mt-0.5 text-xs leading-relaxed text-gray-400">{note.message}</p>

          {isPendingInvite ? (
            <div className="mt-2.5 flex gap-2">
              <button
                disabled={busy}
                onClick={() => onRespond(note, 'accept')}
                className="rounded-md bg-brand-gold px-3 py-1 text-xs font-semibold text-brand-blue transition hover:bg-brand-gold-dark disabled:opacity-50"
              >
                Accept
              </button>
              <button
                disabled={busy}
                onClick={() => onRespond(note, 'decline')}
                className="rounded-md border border-brand-blue-lighter px-3 py-1 text-xs font-semibold text-gray-300 transition hover:bg-brand-blue-lighter/50 disabled:opacity-50"
              >
                Refuse
              </button>
            </div>
          ) : (
            <div className="mt-2 flex gap-3">
              {hasLink ? (
                <button
                  onClick={() => onOpen(note)}
                  className="text-xs text-gray-500 transition hover:text-brand-gold"
                >
                  View
                </button>
              ) : null}
              {!note.read ? (
                <button
                  onClick={() => onRead(note)}
                  className="text-xs text-gray-500 transition hover:text-brand-gold"
                >
                  Mark as read
                </button>
              ) : null}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default function NotificationBell() {
  const { notifications, unreadCount, refresh, markAllRead, dismiss } = useDashboard();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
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

  const handleRespond = async (note, action) => {
    setBusy(true);
    setError('');
    try {
      await respondInvitation(note.data.invitationId, action);
      await refresh();
    } catch (respondError) {
      setError(respondError.message || 'Action failed');
    } finally {
      setBusy(false);
    }
  };

  const handleRead = async (note) => {
    try {
      await markNotificationRead(note.id);
      await refresh();
    } catch {
      // non-critical
    }
  };

  const handleDismiss = async (note) => {
    try {
      await dismiss(note.id);
    } catch {
      // non-critical
    }
  };

  const handleMarkAll = async () => {
    try {
      await markAllRead();
    } catch {
      // non-critical
    }
  };

  // Deep-link to the notification's target, marking it read on the way (Decision 42).
  const handleOpen = async (note) => {
    if (!note.read) {
      try {
        await markNotificationRead(note.id);
        await refresh();
      } catch {
        // non-critical — still navigate
      }
    }
    setOpen(false);
    if (note.link) {
      router.push(note.link);
    }
  };

  return (
    <div className="relative" ref={containerRef}>
      <button
        onClick={() => setOpen((value) => !value)}
        className="relative flex h-10 w-10 items-center justify-center rounded-lg border border-brand-blue-lighter/70 bg-brand-blue/50 text-gray-300 transition hover:border-brand-gold/40 hover:text-white"
        aria-label="Notifications"
      >
        <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
        </svg>
        {unreadCount > 0 ? (
          <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-brand-gold px-1 text-[10px] font-bold text-brand-blue">
            {unreadCount}
          </span>
        ) : null}
      </button>

      {open ? (
        <div className="absolute right-0 top-full z-50 mt-2 w-80 overflow-hidden rounded-xl border border-brand-blue-lighter/70 bg-brand-blue-light shadow-2xl">
          <div className="flex items-center justify-between border-b border-brand-blue-lighter/60 px-4 py-3">
            <p className="font-display font-semibold text-white">Notifications</p>
            {unreadCount > 0 ? (
              <button
                onClick={handleMarkAll}
                className="rounded-full bg-brand-gold/15 px-2 py-0.5 text-xs text-brand-gold transition hover:bg-brand-gold/25"
              >
                Mark all read
              </button>
            ) : null}
          </div>

          {error ? (
            <p className="border-b border-red-500/20 bg-red-500/10 px-4 py-2 text-xs text-red-300">{error}</p>
          ) : null}

          <div className="max-h-96 overflow-y-auto">
            {notifications.length === 0 ? (
              <p className="px-4 py-8 text-center text-sm text-gray-500">You&apos;re all caught up.</p>
            ) : (
              notifications.map((note) => (
                <NotificationItem
                  key={note.id}
                  note={note}
                  busy={busy}
                  onRespond={handleRespond}
                  onRead={handleRead}
                  onDismiss={handleDismiss}
                  onOpen={handleOpen}
                />
              ))
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
