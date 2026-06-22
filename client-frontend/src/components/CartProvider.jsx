'use client';

/**
 * Server-persisted cart context (Feature 1, Decision 3).
 *
 * The server is the source of truth: this provider holds a cached copy of
 * `GET /cart` and re-fetches after every mutation. There is NO anonymous /
 * localStorage cart — cart actions require a logged-in student (Decision 2).
 *
 * Auth detour resume (Decision 2): a guest who clicks Add to cart / Buy now has
 * their intent stashed in sessionStorage (`sebayt_pending_buy`) before being sent
 * to login; once a valid session appears we replay it (add → cart, buynow →
 * checkout) and clear it.
 */

import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { getTenantFromWindow } from '@/lib/tenant';
import {
  STUDENT_SESSION_EVENT,
  isStudentSessionValid,
  readStudentSession
} from '@/lib/session';
import { PENDING_BUY_KEY } from '@/lib/format';
import {
  getCart as apiGetCart,
  addCartItem as apiAddCartItem,
  removeCartItem as apiRemoveCartItem,
  clearCart as apiClearCart,
  enrollFree as apiEnrollFree
} from '@/lib/api';

const CartContext = createContext(null);

export const useCart = () => {
  const ctx = useContext(CartContext);
  if (!ctx) {
    // Outside the provider (shouldn't happen) — return a no-op shape.
    return {
      cart: { items: [], count: 0, subtotal: 0 },
      count: 0,
      authed: false,
      drawerOpen: false,
      openCart: () => {},
      closeCart: () => {},
      toggleCart: () => {},
      addItem: async () => {},
      removeItem: async () => {},
      clear: async () => {},
      refresh: async () => {},
      requestBuy: () => {}
    };
  }
  return ctx;
};

export default function CartProvider({ children }) {
  const router = useRouter();
  const [cart, setCart] = useState({ items: [], count: 0, subtotal: 0 });
  const [authed, setAuthed] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const openCart = useCallback(() => setDrawerOpen(true), []);
  const closeCart = useCallback(() => setDrawerOpen(false), []);
  const toggleCart = useCallback(() => setDrawerOpen((value) => !value), []);

  const tenantOf = () => getTenantFromWindow().tenant;
  const tokenOf = () => {
    const session = readStudentSession();
    return session && session.token ? session.token : null;
  };

  const refresh = useCallback(async () => {
    const tenant = tenantOf();
    const token = tokenOf();
    if (!tenant || !token || !isStudentSessionValid()) {
      setCart({ items: [], count: 0, subtotal: 0 });
      return;
    }
    try {
      const data = await apiGetCart(tenant, token);
      setCart(data);
    } catch {
      setCart({ items: [], count: 0, subtotal: 0 });
    }
  }, []);

  const addItem = useCallback(
    async (monetizationPlanId) => {
      const tenant = tenantOf();
      const token = tokenOf();
      if (!tenant || !token) return;
      const data = await apiAddCartItem(tenant, token, monetizationPlanId);
      setCart(data);
      return data;
    },
    []
  );

  const removeItem = useCallback(async (monetizationPlanId) => {
    const tenant = tenantOf();
    const token = tokenOf();
    if (!tenant || !token) return;
    const data = await apiRemoveCartItem(tenant, token, monetizationPlanId);
    setCart(data);
    return data;
  }, []);

  const clear = useCallback(async () => {
    const tenant = tenantOf();
    const token = tokenOf();
    if (!tenant || !token) return;
    const data = await apiClearCart(tenant, token);
    setCart(data);
    return data;
  }, []);

  /**
   * Entry point for a buy click from a BuyBox. If logged in, act immediately;
   * otherwise stash the intent and route through login (Decision 2).
   *
   * action: 'add' | 'buynow' | 'free'
   */
  const requestBuy = useCallback(
    async (action, monetizationPlanId, returnTo) => {
      const tenant = tenantOf();
      const token = tokenOf();

      if (!token || !isStudentSessionValid()) {
        if (typeof window !== 'undefined') {
          window.sessionStorage.setItem(
            PENDING_BUY_KEY,
            JSON.stringify({ action, monetizationPlanId })
          );
        }
        const next = returnTo || (typeof window !== 'undefined' ? window.location.pathname : '/');
        router.push(`/login?next=${encodeURIComponent(next)}`);
        return;
      }

      if (action === 'free') {
        await apiEnrollFree(tenant, token, monetizationPlanId);
        await refresh();
        router.push('/learn');
        return;
      }

      const data = await apiAddCartItem(tenant, token, monetizationPlanId);
      setCart(data);
      if (action === 'buynow') {
        router.push('/checkout');
      } else {
        // Add to cart → reveal the cart sidebar instead of navigating away.
        setDrawerOpen(true);
      }
    },
    [refresh, router]
  );

  // Replay a stashed buy intent once a valid session exists (post-login).
  const resumePending = useCallback(async () => {
    if (typeof window === 'undefined') return;
    const raw = window.sessionStorage.getItem(PENDING_BUY_KEY);
    if (!raw || !isStudentSessionValid()) return;
    window.sessionStorage.removeItem(PENDING_BUY_KEY);

    let intent;
    try {
      intent = JSON.parse(raw);
    } catch {
      return;
    }
    if (!intent || !intent.monetizationPlanId) return;

    const tenant = tenantOf();
    const token = tokenOf();
    try {
      if (intent.action === 'free') {
        await apiEnrollFree(tenant, token, intent.monetizationPlanId);
        await refresh();
        router.push('/learn');
        return;
      }
      const data = await apiAddCartItem(tenant, token, intent.monetizationPlanId);
      setCart(data);
      if (intent.action === 'buynow') {
        router.push('/checkout');
      } else {
        setDrawerOpen(true);
      }
    } catch {
      // Already owned / unavailable — just reveal the cart.
      await refresh();
      setDrawerOpen(true);
    }
  }, [refresh, router]);

  useEffect(() => {
    const sync = () => {
      const valid = isStudentSessionValid();
      setAuthed(valid);
      if (valid) {
        resumePending().finally(refresh);
      } else {
        setCart({ items: [], count: 0, subtotal: 0 });
      }
    };
    const initial = window.setTimeout(sync, 0);
    window.addEventListener('storage', sync);
    window.addEventListener(STUDENT_SESSION_EVENT, sync);
    return () => {
      window.clearTimeout(initial);
      window.removeEventListener('storage', sync);
      window.removeEventListener(STUDENT_SESSION_EVENT, sync);
    };
  }, [refresh, resumePending]);

  const value = {
    cart,
    count: cart.count || 0,
    authed,
    drawerOpen,
    openCart,
    closeCart,
    toggleCart,
    addItem,
    removeItem,
    clear,
    refresh,
    requestBuy
  };

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}
