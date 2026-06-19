'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  readSession,
  clearSession,
  isSessionValid,
  getMyLms,
  getNotifications,
  markAllNotificationsRead,
  dismissNotification,
  readCurrentLmsId,
  saveCurrentLmsId,
  clearCurrentLmsId
} from '@/lib/api';

const isAuthError = (message = '') => /token|authentication|expired|unauthorized/i.test(message);

const DashboardContext = createContext(null);

export const useDashboard = () => {
  const context = useContext(DashboardContext);

  if (!context) {
    throw new Error('useDashboard must be used within DashboardProvider');
  }

  return context;
};

export function DashboardProvider({ children }) {
  const router = useRouter();
  // Only treat the visitor as authenticated when the stored JWT is still valid.
  const [session] = useState(() => {
    if (typeof window === 'undefined') {
      return null;
    }

    return isSessionValid() ? readSession() : null;
  });
  const [lmsList, setLmsList] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [currentLmsId, setCurrentLmsId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Redirect unauthenticated / expired-token visitors.
  useEffect(() => {
    if (!session) {
      clearSession();
      router.replace('/login');
    }
  }, [router, session]);

  const loadData = useCallback(async () => {
    try {
      const [lms, notes] = await Promise.all([getMyLms(), getNotifications()]);
      setLmsList(lms);
      setNotifications(notes);

      setCurrentLmsId((previous) => {
        const stored = previous || readCurrentLmsId();
        const exists = lms.some((item) => String(item.id) === String(stored));
        const next = exists ? stored : (lms[0] ? lms[0].id : null);
        saveCurrentLmsId(next);
        return next ? String(next) : null;
      });

      setError('');
    } catch (loadError) {
      if (isAuthError(loadError.message)) {
        clearSession();
        clearCurrentLmsId();
        router.replace('/login');
        return;
      }
      setError(loadError.message || 'Failed to load workspace');
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    if (session) {
      loadData();
    }
  }, [session, loadData]);

  const setCurrentLms = useCallback((lmsId) => {
    setCurrentLmsId(String(lmsId));
    saveCurrentLmsId(lmsId);
  }, []);

  const refresh = useCallback(async () => {
    await loadData();
  }, [loadData]);

  const markAllRead = useCallback(async () => {
    await markAllNotificationsRead();
    await loadData();
  }, [loadData]);

  const dismiss = useCallback(async (notificationId) => {
    await dismissNotification(notificationId);
    await loadData();
  }, [loadData]);

  const logout = useCallback(() => {
    clearSession();
    clearCurrentLmsId();
    router.push('/login');
  }, [router]);

  const currentLms = useMemo(() => {
    if (!lmsList.length) {
      return null;
    }

    return (
      lmsList.find((item) => String(item.id) === String(currentLmsId)) || lmsList[0]
    );
  }, [lmsList, currentLmsId]);

  const unreadCount = useMemo(
    () => notifications.filter((note) => !note.read).length,
    [notifications]
  );

  const value = {
    session,
    lmsList,
    currentLms,
    setCurrentLms,
    notifications,
    unreadCount,
    refresh,
    markAllRead,
    dismiss,
    logout,
    loading,
    error
  };

  return <DashboardContext.Provider value={value}>{children}</DashboardContext.Provider>;
}
