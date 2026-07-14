'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import * as notificationService from '../services/notificationService.js';
import { AnalyticsEvents, trackEvent } from '../lib/analytics.js';
import { useError } from '../components/providers/ErrorProvider';

export function useNotifications({
  page = 1,
  limit = 20,
  category,
  q,
  archived = false,
  unreadOnly = false,
  enabled = true,
  infinite = false
} = {}) {
  const { handleError } = useError();
  const [items, setItems] = useState([]);
  const [meta, setMeta] = useState({ page, limit, unreadCount: 0 });
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const pageRef = useRef(page);

  const load = useCallback(async ({ append = false, nextPage = page } = {}) => {
    if (!enabled) return;
    if (append) setLoadingMore(true);
    else setLoading(true);
    try {
      const result = await notificationService.getNotifications({
        page: nextPage,
        limit,
        category,
        q,
        archived,
        unreadOnly
      });
      setItems((current) => (append ? [...current, ...result.items] : result.items));
      setMeta(result.meta);
      setHasMore(result.items.length >= limit);
      pageRef.current = nextPage;
    } catch (error) {
      handleError(error);
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  }, [enabled, page, limit, category, q, archived, unreadOnly, handleError]);

  useEffect(() => {
    if (!infinite) load();
  }, [load, infinite]);

  useEffect(() => {
    if (infinite) {
      setItems([]);
      setHasMore(true);
      load({ nextPage: 1 });
    }
  }, [category, q, archived, unreadOnly, infinite, load]);

  const loadMore = useCallback(async () => {
    if (!hasMore || loadingMore) return;
    await load({ append: true, nextPage: pageRef.current + 1 });
  }, [hasMore, loadingMore, load]);

  const markRead = useCallback(async (id) => {
    setItems((current) => current.map((item) => (item.id === id ? { ...item, is_read: true } : item)));
    setMeta((current) => ({ ...current, unreadCount: Math.max(0, (current.unreadCount || 0) - 1) }));
    try {
      await notificationService.markNotificationRead(id);
      trackEvent(AnalyticsEvents.NOTIFICATION_OPENED, { id });
    } catch (error) {
      handleError(error);
      load();
    }
  }, [handleError, load]);

  const markAllRead = useCallback(async () => {
    try {
      await notificationService.markAllNotificationsRead();
      setItems((current) => current.map((item) => ({ ...item, is_read: true })));
      setMeta((current) => ({ ...current, unreadCount: 0 }));
    } catch (error) {
      handleError(error);
    }
  }, [handleError]);

  const archive = useCallback(async (id) => {
    try {
      await notificationService.archiveNotification(id);
      setItems((current) => current.filter((item) => item.id !== id));
    } catch (error) {
      handleError(error);
    }
  }, [handleError]);

  const remove = useCallback(async (id) => {
    try {
      await notificationService.deleteNotification(id);
      setItems((current) => current.filter((item) => item.id !== id));
    } catch (error) {
      handleError(error);
    }
  }, [handleError]);

  return {
    items,
    meta,
    loading,
    loadingMore,
    hasMore,
    reload: load,
    loadMore,
    markRead,
    markAllRead,
    archive,
    remove
  };
}
