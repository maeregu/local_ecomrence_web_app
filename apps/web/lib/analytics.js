const listeners = new Set();

export function trackEvent(name, payload = {}) {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('analytics:event', { detail: { name, payload, at: Date.now() } }));
  }
  listeners.forEach((listener) => listener(name, payload));
}

export function onAnalyticsEvent(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export const AnalyticsEvents = {
  PROFILE_UPDATED: 'profile_updated',
  ADDRESS_ADDED: 'address_added',
  ADDRESS_UPDATED: 'address_updated',
  ADDRESS_DELETED: 'address_deleted',
  WISHLIST_UPDATED: 'wishlist_updated',
  ORDER_VIEWED: 'order_viewed',
  NOTIFICATION_OPENED: 'notification_opened',
  PASSWORD_CHANGED: 'password_changed',
  SETTINGS_UPDATED: 'settings_updated',
  SEARCH_PERFORMED: 'search_performed',
  PRODUCT_VIEWED: 'product_viewed',
  PRODUCT_CLICKED: 'product_clicked',
  RECOMMENDATION_CLICKED: 'recommendation_clicked',
  COLLECTION_VIEWED: 'collection_viewed',
  PROMOTION_APPLIED: 'promotion_applied',
  REVIEW_SUBMITTED: 'review_submitted',
  REFERRAL_APPLIED: 'referral_applied'
};
