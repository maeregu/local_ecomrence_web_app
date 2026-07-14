import { resolveIntlLocale } from '../i18n/config.js';

export function formatEtb(value, locale = 'en') {
  return new Intl.NumberFormat(resolveIntlLocale(locale), {
    style: 'currency',
    currency: 'ETB',
    maximumFractionDigits: 0
  }).format(Number(value || 0));
}

export function formatNumber(value, locale = 'en', options = {}) {
  return new Intl.NumberFormat(resolveIntlLocale(locale), options).format(Number(value || 0));
}

export function formatPercent(value, locale = 'en') {
  return new Intl.NumberFormat(resolveIntlLocale(locale), {
    style: 'percent',
    maximumFractionDigits: 1
  }).format(Number(value || 0) / 100);
}

export function formatDate(value, locale = 'en', options = {}) {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat(resolveIntlLocale(locale), {
    dateStyle: 'medium',
    ...options
  }).format(date);
}

export function formatDateTime(value, locale = 'en', options = {}) {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat(resolveIntlLocale(locale), {
    dateStyle: 'medium',
    timeStyle: 'short',
    ...options
  }).format(date);
}

export function formatRelativeTime(value, locale = 'en') {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const diffMs = date.getTime() - Date.now();
  const diffSec = Math.round(diffMs / 1000);
  const rtf = new Intl.RelativeTimeFormat(resolveIntlLocale(locale), { numeric: 'auto' });

  const units = [
    ['year', 60 * 60 * 24 * 365],
    ['month', 60 * 60 * 24 * 30],
    ['week', 60 * 60 * 24 * 7],
    ['day', 60 * 60 * 24],
    ['hour', 60 * 60],
    ['minute', 60],
    ['second', 1]
  ];

  for (const [unit, secondsInUnit] of units) {
    if (Math.abs(diffSec) >= secondsInUnit || unit === 'second') {
      return rtf.format(Math.round(diffSec / secondsInUnit), unit);
    }
  }
  return '';
}

export function formatMeasurement(value, unit, locale = 'en') {
  return new Intl.NumberFormat(resolveIntlLocale(locale), {
    style: 'unit',
    unit,
    unitDisplay: 'short',
    maximumFractionDigits: 2
  }).format(Number(value || 0));
}
