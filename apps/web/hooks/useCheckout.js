'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '../context/AuthContext.jsx';
import { useCart } from '../context/CartContext.jsx';
import { useError } from '../components/providers/ErrorProvider';
import { ApiError } from '../lib/apiClient.js';
import { clearCheckoutIdempotencyKey, getCheckoutIdempotencyKey } from '../lib/checkoutIdempotency.js';
import * as orderService from '../services/orderService.js';
import { AnalyticsEvents, trackEvent } from '../lib/analytics.js';

function isEmptyCartError(error) {
  return error instanceof ApiError
    && error.status === 422
    && /cart is empty/i.test(error.message || '');
}

export function useCheckout() {
  const router = useRouter();
  const { user, isAuthenticated } = useAuth();
  const { items, refreshCart } = useCart();
  const { handleError, showToast } = useError();
  const [preview, setPreview] = useState(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [promotionCodes, setPromotionCodes] = useState([]);
  const [promoInput, setPromoInput] = useState('');
  const [promoLoading, setPromoLoading] = useState(false);
  const submittedRef = useRef(false);
  const emptyToastShownRef = useRef(false);
  const idempotencyKey = useMemo(() => getCheckoutIdempotencyKey(), []);
  const itemCount = items.length;

  const loadPreview = useCallback(async (deliveryZone, codes = promotionCodes) => {
    if (!isAuthenticated || user?.role !== 'customer' || !deliveryZone) return null;

    // Empty cart is an expected checkout state — never spam toasts from preview.
    if (itemCount === 0) {
      setPreview(null);
      setPreviewLoading(false);
      return null;
    }

    setPreviewLoading(true);
    try {
      await refreshCart();
      const data = await orderService.previewCheckout(deliveryZone, codes);
      setPreview(data);
      return data;
    } catch (error) {
      setPreview(null);
      if (isEmptyCartError(error)) return null;
      handleError(error);
      return null;
    } finally {
      setPreviewLoading(false);
    }
  }, [handleError, isAuthenticated, itemCount, promotionCodes, refreshCart, user?.role]);

  const applyPromoCode = useCallback(async (deliveryZone) => {
    const code = promoInput.trim().toUpperCase();
    if (!code) return;
    if (itemCount === 0) {
      if (!emptyToastShownRef.current) {
        emptyToastShownRef.current = true;
        showToast({ type: 'error', message: 'Your cart is empty.' });
      }
      return;
    }
    setPromoLoading(true);
    try {
      const nextCodes = [...new Set([...promotionCodes, code])];
      await loadPreview(deliveryZone, nextCodes);
      setPromotionCodes(nextCodes);
      setPromoInput('');
      trackEvent(AnalyticsEvents.PROMOTION_APPLIED, { code });
      showToast({ type: 'success', message: `Promotion ${code} applied.` });
    } catch (error) {
      if (!isEmptyCartError(error)) handleError(error);
    } finally {
      setPromoLoading(false);
    }
  }, [promoInput, promotionCodes, loadPreview, showToast, handleError, itemCount]);

  const removePromoCode = useCallback(async (deliveryZone, code) => {
    const nextCodes = promotionCodes.filter((c) => c !== code);
    setPromotionCodes(nextCodes);
    await loadPreview(deliveryZone, nextCodes);
  }, [promotionCodes, loadPreview]);

  const submitCheckout = useCallback(async ({ deliveryZone, deliveryAddress, paymentMethod, customerNote }) => {
    if (submitting || submittedRef.current) return null;
    if (!isAuthenticated || user?.role !== 'customer') {
      router.push('/auth');
      return null;
    }
    if (!itemCount) {
      if (!emptyToastShownRef.current) {
        emptyToastShownRef.current = true;
        showToast({ type: 'error', message: 'Your cart is empty.' });
      }
      return null;
    }

    setSubmitting(true);
    try {
      await refreshCart();
      const order = await orderService.createOrder({
        deliveryZone,
        deliveryAddress,
        paymentMethod,
        customerNote,
        promotionCodes
      }, idempotencyKey);

      submittedRef.current = true;
      clearCheckoutIdempotencyKey();
      await refreshCart();
      showToast({ type: 'success', message: 'Order placed successfully.' });
      router.replace(`/orders/confirmation/${order.id}`);
      return order;
    } catch (error) {
      if (!isEmptyCartError(error)) handleError(error);
      else if (!emptyToastShownRef.current) {
        emptyToastShownRef.current = true;
        showToast({ type: 'error', message: 'Your cart is empty.' });
      }
      if (error?.status === 422) await refreshCart();
      return null;
    } finally {
      setSubmitting(false);
    }
  }, [submitting, isAuthenticated, user?.role, itemCount, refreshCart, idempotencyKey, promotionCodes, router, showToast, handleError]);

  useEffect(() => {
    if (!isAuthenticated || user?.role !== 'customer') return;
    refreshCart().catch(() => {});
  }, [isAuthenticated, user?.role, refreshCart]);

  useEffect(() => {
    if (itemCount > 0) emptyToastShownRef.current = false;
  }, [itemCount]);

  return {
    preview,
    previewLoading,
    submitting,
    idempotencyKey,
    promotionCodes,
    promoInput,
    setPromoInput,
    promoLoading,
    loadPreview,
    applyPromoCode,
    removePromoCode,
    submitCheckout
  };
}
