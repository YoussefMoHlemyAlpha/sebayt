'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import {
  STUDENT_SESSION_EVENT,
  clearStudentSession,
  isStudentSessionValid,
  readStudentSession
} from '@/lib/session';
import StudentNotificationBell from '@/components/StudentNotificationBell';

export default function StudentHeaderActions() {
  const router = useRouter();
  const [session, setSession] = useState(null);
  const [ready, setReady] = useState(false);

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

  const signOut = () => {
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
      <Link href="/learn">My learning</Link>
      <Link href="/profile">{session.student?.name || 'My profile'}</Link>
      <StudentNotificationBell />
      <button type="button" className="site-button site-button-secondary" onClick={signOut}>
        Sign out
      </button>
    </div>
  );
}
