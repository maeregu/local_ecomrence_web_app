import { describe, it, expect } from 'vitest';
import { formatEtb, formatDate, formatNumber, formatRelativeTime } from '../lib/format.js';
import { isValidEthiopianPhone, normalizeEthiopianPhone, validateEthiopianAddress } from '../lib/ethiopia.js';
import { isValidLocale, resolveIntlLocale } from '../i18n/config.js';
import { loadMessages } from '../i18n/loadMessages.js';

describe('locale config', () => {
  it('validates supported locales', () => {
    expect(isValidLocale('en')).toBe(true);
    expect(isValidLocale('ti')).toBe(true);
    expect(isValidLocale('am')).toBe(true);
    expect(isValidLocale('fr')).toBe(false);
  });

  it('maps app locales to Intl locales', () => {
    expect(resolveIntlLocale('en')).toBe('en-ET');
    expect(resolveIntlLocale('ti')).toBe('ti-ET');
    expect(resolveIntlLocale('am')).toBe('am-ET');
  });
});

describe('formatting', () => {
  it('formats ETB per locale', () => {
    expect(formatEtb(1500, 'en')).toContain('1');
    expect(formatEtb(1500, 'am')).toBeTruthy();
  });

  it('formats dates and numbers', () => {
    const date = new Date('2026-01-15T10:00:00Z');
    expect(formatDate(date, 'en')).toBeTruthy();
    expect(formatNumber(1200, 'en')).toContain('1');
    expect(formatRelativeTime(new Date(Date.now() - 3600000), 'en')).toBeTruthy();
  });
});

describe('ethiopia helpers', () => {
  it('validates Ethiopian phone numbers', () => {
    expect(isValidEthiopianPhone('0912345678')).toBe(true);
    expect(isValidEthiopianPhone('+251912345678')).toBe(true);
    expect(isValidEthiopianPhone('123')).toBe(false);
  });

  it('normalizes phone numbers', () => {
    expect(normalizeEthiopianPhone('0912345678')).toBe('+251912345678');
  });

  it('validates address hierarchy', () => {
    const errors = validateEthiopianAddress({ region: '', zone: 'Central', woreda: '01', kebele: '03' });
    expect(errors.region).toBe('regionRequired');
  });
});

describe('messages', () => {
  it('loads all namespaces for English', async () => {
    const messages = await loadMessages('en');
    expect(messages.common.appName).toBe('Mekelle Market');
    expect(messages.navigation.shop).toBeTruthy();
    expect(messages.products.heroTitle).toBeTruthy();
  });

  it('loads Tigrinya navigation labels', async () => {
    const messages = await loadMessages('ti');
    expect(messages.navigation.shop).toBe('ግዝያ');
  });
});
