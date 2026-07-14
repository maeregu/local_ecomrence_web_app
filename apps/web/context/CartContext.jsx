'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from './AuthContext.jsx';
import { useError } from '../components/providers/ErrorProvider';
import { ApiError } from '../lib/apiClient.js';
import { clearGuestCart, readGuestCart, toGuestItem, writeGuestCart } from '../lib/guestCart.js';
import * as cartService from '../services/cartService.js';

const CartContext = createContext(null);

function calcSubtotal(items) {
  return items.reduce((sum, item) => sum + Number(item.price_etb) * item.quantity, 0);
}

function upsertGuestItem(items, product, quantity) {
  const existing = items.find((item) => item.product_id === product.id);
  if (existing) {
    return items.map((item) => (
      item.product_id === product.id
        ? { ...item, quantity: item.quantity + quantity, stock: product.stock ?? item.stock }
        : item
    ));
  }
  return [...items, toGuestItem(product, quantity)];
}

export function CartProvider({ children }) {
  const { user, loading: authLoading } = useAuth();
  const { handleError, showToast } = useError();
  const [items, setItems] = useState([]);
  const [subtotalEtb, setSubtotalEtb] = useState(0);
  const [loading, setLoading] = useState(true);
  const [syncingIds, setSyncingIds] = useState(() => new Set());
  const refreshPromiseRef = useRef(null);

  const isCustomer = user?.role === 'customer';
  const useServerCart = isCustomer;

  const applyCart = useCallback((cart) => {
    setItems(cart.items);
    setSubtotalEtb(cart.subtotalEtb);
  }, []);

  const handleCartError = useCallback((error, { rollbackItems = null, silent = false } = {}) => {
    if (rollbackItems) {
      setItems(rollbackItems);
      setSubtotalEtb(calcSubtotal(rollbackItems));
    }

    if (error instanceof ApiError && error.status === 422) {
      if (!silent) showToast({ type: 'error', message: error.message || 'Not enough stock available.' });
      return;
    }

    handleError(error, { silent });
  }, [handleError, showToast]);

  const refreshCart = useCallback(async () => {
    if (refreshPromiseRef.current) return refreshPromiseRef.current;

    const promise = (async () => {
      if (useServerCart) {
        const cart = await cartService.getCart();
        applyCart(cart);
        return cart;
      }
      const guestItems = readGuestCart();
      const cart = { items: guestItems, subtotalEtb: calcSubtotal(guestItems) };
      applyCart(cart);
      return cart;
    })();

    refreshPromiseRef.current = promise;
    try {
      return await promise;
    } finally {
      refreshPromiseRef.current = null;
    }
  }, [applyCart, useServerCart]);

  useEffect(() => {
    if (authLoading) return undefined;

    let active = true;

    async function bootstrap() {
      setLoading(true);
      try {
        if (useServerCart) {
          const guestItems = readGuestCart();
          const cart = guestItems.length
            ? await cartService.mergeGuestCart(guestItems)
            : await cartService.getCart();
          if (guestItems.length) clearGuestCart();
          if (active) applyCart(cart);
        } else {
          const guestItems = readGuestCart();
          if (active) applyCart({ items: guestItems, subtotalEtb: calcSubtotal(guestItems) });
        }
      } catch (error) {
        if (active) handleCartError(error);
      } finally {
        if (active) setLoading(false);
      }
    }

    bootstrap();
    return () => {
      active = false;
    };
  }, [authLoading, user?.id, useServerCart, applyCart, handleCartError]);

  const setProductSyncing = useCallback((productId, syncing) => {
    setSyncingIds((current) => {
      const next = new Set(current);
      if (syncing) next.add(productId);
      else next.delete(productId);
      return next;
    });
  }, []);

  const addToCart = useCallback(async (product, quantity = 1) => {
    const productId = product.id;
    const existing = items.find((item) => item.product_id === productId);
    const nextQuantity = (existing?.quantity ?? 0) + quantity;

    if (nextQuantity > Number(product.stock ?? existing?.stock ?? 0)) {
      showToast({ type: 'error', message: `Only ${product.stock} in stock.` });
      return null;
    }

    const snapshot = items;

    if (!useServerCart) {
      const nextItems = upsertGuestItem(items, product, quantity);
      writeGuestCart(nextItems);
      applyCart({ items: nextItems, subtotalEtb: calcSubtotal(nextItems) });
      return { items: nextItems, subtotalEtb: calcSubtotal(nextItems) };
    }

    setProductSyncing(productId, true);
    const optimistic = upsertGuestItem(items, product, quantity);
    applyCart({ items: optimistic, subtotalEtb: calcSubtotal(optimistic) });

    try {
      const cart = await cartService.addItem(productId, quantity);
      applyCart(cart);
      return cart;
    } catch (error) {
      applyCart({ items: snapshot, subtotalEtb: calcSubtotal(snapshot) });
      handleCartError(error);
      if (error instanceof ApiError && (error.status === 422 || error.status === 404)) {
        await refreshCart();
      }
      return null;
    } finally {
      setProductSyncing(productId, false);
    }
  }, [items, useServerCart, applyCart, handleCartError, refreshCart, setProductSyncing, showToast]);

  const removeFromCart = useCallback(async (itemId) => {
    const item = items.find((entry) => entry.id === itemId);
    if (!item) return null;

    const snapshot = items;

    if (!useServerCart) {
      const nextItems = items.filter((entry) => entry.id !== itemId);
      writeGuestCart(nextItems);
      applyCart({ items: nextItems, subtotalEtb: calcSubtotal(nextItems) });
      return { items: nextItems, subtotalEtb: calcSubtotal(nextItems) };
    }

    setProductSyncing(item.product_id, true);
    const optimistic = items.filter((entry) => entry.id !== itemId);
    applyCart({ items: optimistic, subtotalEtb: calcSubtotal(optimistic) });

    try {
      const cart = await cartService.removeItem(itemId);
      applyCart(cart);
      return cart;
    } catch (error) {
      applyCart({ items: snapshot, subtotalEtb: calcSubtotal(snapshot) });
      handleCartError(error);
      return null;
    } finally {
      setProductSyncing(item.product_id, false);
    }
  }, [items, useServerCart, applyCart, handleCartError, setProductSyncing]);

  const updateQuantity = useCallback(async (itemId, quantity) => {
    if (quantity <= 0) return removeFromCart(itemId);

    const item = items.find((entry) => entry.id === itemId);
    if (!item) return null;

    if (quantity > Number(item.stock)) {
      showToast({ type: 'error', message: `Only ${item.stock} in stock.` });
      return null;
    }

    const snapshot = items;

    if (!useServerCart) {
      const nextItems = items.map((entry) => entry.id === itemId ? { ...entry, quantity } : entry);
      writeGuestCart(nextItems);
      applyCart({ items: nextItems, subtotalEtb: calcSubtotal(nextItems) });
      return { items: nextItems, subtotalEtb: calcSubtotal(nextItems) };
    }

    setProductSyncing(item.product_id, true);
    const optimistic = items.map((entry) => entry.id === itemId ? { ...entry, quantity } : entry);
    applyCart({ items: optimistic, subtotalEtb: calcSubtotal(optimistic) });

    try {
      const cart = await cartService.updateItem(itemId, quantity);
      applyCart(cart);
      return cart;
    } catch (error) {
      applyCart({ items: snapshot, subtotalEtb: calcSubtotal(snapshot) });
      handleCartError(error);
      if (error instanceof ApiError && error.status === 422) {
        await refreshCart();
      }
      return null;
    } finally {
      setProductSyncing(item.product_id, false);
    }
  }, [items, useServerCart, applyCart, handleCartError, refreshCart, removeFromCart, setProductSyncing, showToast]);

  const clearCart = useCallback(async () => {
    const snapshot = items;

    if (!useServerCart) {
      clearGuestCart();
      applyCart({ items: [], subtotalEtb: 0 });
      return { items: [], subtotalEtb: 0 };
    }

    setSyncingIds(new Set(items.map((item) => item.product_id)));
    applyCart({ items: [], subtotalEtb: 0 });

    try {
      const cart = await cartService.clearCart();
      applyCart(cart);
      return cart;
    } catch (error) {
      applyCart({ items: snapshot, subtotalEtb: calcSubtotal(snapshot) });
      handleCartError(error);
      return null;
    } finally {
      setSyncingIds(new Set());
    }
  }, [items, useServerCart, applyCart, handleCartError]);

  const getItemByProductId = useCallback((productId) => (
    items.find((item) => item.product_id === productId) ?? null
  ), [items]);

  const isSyncing = useCallback((productId) => syncingIds.has(productId), [syncingIds]);

  const count = useMemo(() => items.reduce((sum, item) => sum + item.quantity, 0), [items]);
  const syncing = syncingIds.size > 0;

  const value = useMemo(() => ({
    items,
    subtotal: subtotalEtb,
    subtotalEtb,
    count,
    loading: loading || authLoading,
    syncing,
    isSyncing,
    getItemByProductId,
    addToCart,
    removeFromCart,
    updateQuantity,
    clearCart,
    refreshCart
  }), [
    items,
    subtotalEtb,
    count,
    loading,
    authLoading,
    syncing,
    isSyncing,
    getItemByProductId,
    addToCart,
    removeFromCart,
    updateQuantity,
    clearCart,
    refreshCart
  ]);

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const context = useContext(CartContext);
  if (!context) throw new Error('useCart must be used within CartProvider');
  return context;
}
