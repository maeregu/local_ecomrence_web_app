'use client';

import { useCallback, useEffect, useState } from 'react';
import * as paymentService from '../services/paymentService.js';
import { useError } from '../components/providers/ErrorProvider';

export function usePayments({ paymentId, parentOrderId, enabled = true } = {}) {
  const { handleError } = useError();
  const [payment, setPayment] = useState(null);
  const [status, setStatus] = useState(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!enabled) return;
    setLoading(true);
    try {
      if (paymentId) {
        const result = await paymentService.getPaymentStatus(paymentId);
        setPayment(result.payment);
        setStatus(result);
      } else if (parentOrderId) {
        const result = await paymentService.getPaymentByOrder(parentOrderId);
        setPayment(result);
      }
    } catch (error) {
      handleError(error);
    } finally {
      setLoading(false);
    }
  }, [enabled, paymentId, parentOrderId, handleError]);

  useEffect(() => { load(); }, [load]);

  const verify = useCallback(async () => {
    if (!payment?.id) return;
    const result = await paymentService.verifyPayment(payment.id);
    setPayment(result.payment || result.verification);
    return result;
  }, [payment?.id]);

  const retry = useCallback(async (idempotencyKey) => {
    if (!payment?.id) return;
    const result = await paymentService.retryPayment(payment.id, idempotencyKey);
    setPayment(result.payment);
    return result;
  }, [payment?.id]);

  return { payment, status, loading, reload: load, verify, retry };
}

export function usePaymentProviders() {
  const { handleError } = useError();
  const [providers, setProviders] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    paymentService.getPaymentProviders()
      .then(setProviders)
      .catch(handleError)
      .finally(() => setLoading(false));
  }, [handleError]);

  return { providers, loading };
}

export function useCodEligibility({ deliveryZone, amountEtb, enabled = true }) {
  const { handleError } = useError();
  const [eligibility, setEligibility] = useState(null);
  const [loading, setLoading] = useState(false);

  const check = useCallback(async () => {
    if (!enabled || !deliveryZone || !amountEtb) return;
    setLoading(true);
    try {
      const result = await paymentService.checkCodEligibility({ deliveryZone, amountEtb });
      setEligibility(result);
    } catch (error) {
      handleError(error);
    } finally {
      setLoading(false);
    }
  }, [enabled, deliveryZone, amountEtb, handleError]);

  useEffect(() => { check(); }, [check]);

  return { eligibility, loading, check };
}
