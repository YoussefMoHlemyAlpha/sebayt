'use client';

/**
 * Student notification center (Feature 9 — Decisions 41–43).
 *
 * A themed bell + dropdown rendered in the storefront header for signed-in
 * students. Styling is entirely token-driven (`.site-notif-*` classes reading
 * the admin-controlled `--site-*` theme) — no hardcoded colors/fonts/radii, per
 * the storefront theming mandate. It deep-links each notification to its target
 * (orders, course, certificates) and supports mark-read / mark-all-read /
 * dismiss against the student notification endpoints.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  STUDENT_SESSION_EVENT,
  isStudentSessionValid,
  readStudentSession
} from '@/lib/session';
import { getTenantFromWindow } from '@/lib/tenant';
import {
  getStudentNotifications,
  getStudentNotificationUnreadCount,
  markStudentNotificationRead,
  markAllStudentNotificationsRead,
  dismissStudentNotification
} from '@/lib/api';

export default function StudentNotificationBell() {
  const router = useRouter();
  const containerRef = useRef(null);

  const [tenant, setTenant] = useState(null);
  const [token, setToken] = useState(null);
  const [notifications, setNotifications] = useState([]);
  const [unread, setUnread] = useState(0);
  const [open, setOpen] = useState(false);

  // Resolve the active tenant + token (and keep them in sync with the session).
  const syncSession = useCallback(() => {
    const { tenant: resolved } = getTenantFromWindow();
    setTenant(resolved);
    if (isStudentSessionValid()) {
      const session = readStudentSession();
      setToken(session ? session.token : null);
    } else {
      setToken(null);
      setNotifications([]);
      setUnread(0);
    }
  }, []);

  useEffect(() => {
    const initial = window.setTimeout(syncSession, 0);
    window.addEventListener('storage', syncSession);
    window.addEventListener(STUDENT_SESSION_EVENT, syncSession);
    return () => {
      window.clearTimeout(initial);
      window.removeEventListener('storage', syncSession);
      window.removeEventListener(STUDENT_SESSION_EVENT, syncSession);
    };
  }, [syncSession]);

  const loadUnread = useCallback(async () => {
    if (!tenant || !token) {
      return;
    }
    try {
      const data = await getStudentNotificationUnreadCount(tenant, token);
      setUnread(data.count || 0);
    } catch {
      // non-critical
    }
  }, [tenant, token]);

  const loadList = useCallback(async () => {
    if (!tenant || !token) {
      return;
    }
    try {
      const data = await getStudentNotifications(tenant, token);
      setNotifications(Array.isArray(data) ? data : []);
      setUnread(data.filter((note) => !note.read).length);
    } catch {
      // non-critical
    }
  }, [tenant, token]);

  // Poll the unread count when a session is present.
  useEffect(() => {
    const timer = window.setTimeout(loadUnread, 0);
    return () => window.clearTimeout(timer);
  }, [loadUnread]);

  // Close on outside click.
  useEffect(() => {
    const onClick = (event) => {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setOpen(false);
      }
    };
    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onClick);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onClick);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  const toggle = () => {
    setOpen((value) => {
      const next = !value;
      if (next) {
        loadList();
      }
      return next;
    });
  };

  const handleRead = async (note) => {
    try {
      await markStudentNotificationRead(tenant, token, note.id);
      await loadList();
    } catch {
      // non-critical
    }
  };

  const handleMarkAll = async () => {
    try {
      await markAllStudentNotificationsRead(tenant, token);
      await loadList();
    } catch {
      // non-critical
    }
  };

  const handleDismiss = async (note) => {
    try {
      await dismissStudentNotification(tenant, token, note.id);
      await loadList();
    } catch {
      // non-critical
    }
  };

  const handleOpen = async (note) => {
    if (!note.read) {
      try {
        await markStudentNotificationRead(tenant, token, note.id);
      } catch {
        // non-critical — still navigate
      }
    }
    setOpen(false);
    await loadUnread();
    if (note.link) {
      router.push(note.link);
    }
  };

  // Nothing to render for signed-out visitors.
  if (!token) {
    return null;
  }

  return (
    <div className="site-notif" ref={containerRef}>
      <button
        type="button"
        className="site-notif-trigger"
        onClick={toggle}
        aria-label="Notifications"
        aria-expanded={open}
        aria-controls="student-notifications"
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <path strokeLinecap="round" strokeLinejoin="round" d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
        </svg>
        {unread > 0 ? <span className="site-notif-badge">{unread > 99 ? '99+' : unread}</span> : null}
      </button>

      {open ? (
        <div
          id="student-notifications"
          className="site-notif-panel"
          role="dialog"
          aria-label="Notifications"
        >
          <div className="site-notif-head">
            <strong>Notifications</strong>
            {unread > 0 ? (
              <button type="button" className="site-notif-markall" onClick={handleMarkAll}>
                Mark all read
              </button>
            ) : null}
          </div>

          <div className="site-notif-list">
            {notifications.length === 0 ? (
              <p className="site-notif-empty">You&apos;re all caught up.</p>
            ) : (
              notifications.map((note) => {
                const hasLink = Boolean(note.link);
                return (
                  <div key={note.id} className={`site-notif-item${note.read ? ' is-read' : ''}`}>
                    <span className="site-notif-dot" />
                    <button
                      type="button"
                      className="site-notif-dismiss"
                      aria-label="Dismiss"
                      onClick={() => handleDismiss(note)}
                    >
                      ×
                    </button>
                    <div className="site-notif-body">
                      {hasLink ? (
                        <button
                          type="button"
                          className="site-notif-title is-link"
                          onClick={() => handleOpen(note)}
                        >
                          {note.title}
                        </button>
                      ) : (
                        <p className="site-notif-title">{note.title}</p>
                      )}
                      <p className="site-notif-msg">{note.message}</p>
                      <div className="site-notif-actions">
                        {hasLink ? (
                          <button type="button" className="site-notif-action" onClick={() => handleOpen(note)}>
                            View
                          </button>
                        ) : null}
                        {!note.read ? (
                          <button type="button" className="site-notif-action" onClick={() => handleRead(note)}>
                            Mark as read
                          </button>
                        ) : null}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
