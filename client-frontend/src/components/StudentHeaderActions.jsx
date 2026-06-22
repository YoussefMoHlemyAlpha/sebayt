'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  STUDENT_SESSION_EVENT,
  clearStudentSession,
  isStudentSessionValid,
  readStudentSession
} from '@/lib/session';
import StudentNotificationBell from '@/components/StudentNotificationBell';

export default function StudentHeaderActions() {
  const router = useRouter();
  const menuRef = useRef(null);
  const [session, setSession] = useState(null);
  const [ready, setReady] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  const syncSession = useCallback(() => {
    if (!isStudentSessionValid()) {
      if (readStudentSession()) {
        clearStudentSession();
      }
      setSession(null);
      setReady(true);
      return;
    }

    setSession(readStudentSession());
    setReady(true);
  }, []);

  useEffect(() => {
    const initialSync = window.setTimeout(syncSession, 0);
    window.addEventListener('storage', syncSession);
    window.addEventListener(STUDENT_SESSION_EVENT, syncSession);

    return () => {
      window.clearTimeout(initialSync);
      window.removeEventListener('storage', syncSession);
      window.removeEventListener(STUDENT_SESSION_EVENT, syncSession);
    };
  }, [syncSession]);

  useEffect(() => {
    if (!menuOpen) {
      return undefined;
    }

    const closeOnOutsideClick = (event) => {
      if (menuRef.current && !menuRef.current.contains(event.target)) {
        setMenuOpen(false);
      }
    };
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') {
        setMenuOpen(false);
      }
    };

    document.addEventListener('mousedown', closeOnOutsideClick);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('mousedown', closeOnOutsideClick);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [menuOpen]);

  const signOut = () => {
    setMenuOpen(false);
    clearStudentSession();
    router.replace('/');
    router.refresh();
  };

  if (!ready) {
    return <div className="site-header-actions" aria-hidden="true" />;
  }

  if (!session) {
    return (
      <div className="site-header-actions">
        <Link href="/login">Sign in</Link>
        <Link className="site-button site-button-primary" href="/signup">
          Sign up
        </Link>
      </div>
    );
  }

  return (
    <div className="site-header-actions">
      <StudentNotificationBell />
      <div className="site-account" ref={menuRef}>
        <button
          type="button"
          className="site-account-trigger"
          aria-expanded={menuOpen}
          aria-controls="student-account-menu"
          onClick={() => setMenuOpen((value) => !value)}
        >
          <span className="site-account-avatar" aria-hidden="true">
            {(session.student?.name || session.student?.email || '?').slice(0, 1).toUpperCase()}
          </span>
          <span className="site-account-name">{session.student?.name || 'Account'}</span>
          <span aria-hidden="true">⌄</span>
        </button>

        {menuOpen ? (
          <div id="student-account-menu" className="site-account-menu">
            <div className="site-account-summary">
              <strong>{session.student?.name || 'Student'}</strong>
              {session.student?.email ? <span>{session.student.email}</span> : null}
            </div>
            <Link href="/profile" onClick={() => setMenuOpen(false)}>Profile</Link>
            <Link href="/certificates" onClick={() => setMenuOpen(false)}>Certificates</Link>
            <Link href="/orders" onClick={() => setMenuOpen(false)}>Order history</Link>
            <button type="button" onClick={signOut}>Sign out</button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
