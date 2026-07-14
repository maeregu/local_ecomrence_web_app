const ETHIOPIAN_PHONE_REGEX = /^(\+251|0)(9|7)\d{8}$/;

export const ETHIOPIAN_REGIONS = [
  'Tigray',
  'Afar',
  'Amhara',
  'Oromia',
  'Somali',
  'Benishangul-Gumuz',
  'SNNPR',
  'Sidama',
  'Gambela',
  'Harari',
  'Addis Ababa',
  'Dire Dawa'
];

export const TIGRAY_ZONES = [
  'Central Tigray',
  'Eastern Tigray',
  'North Western Tigray',
  'Southern Tigray',
  'South Eastern Tigray',
  'Western Tigray'
];

export function normalizeEthiopianPhone(input) {
  const digits = String(input || '').replace(/\D/g, '');
  if (digits.startsWith('251') && digits.length === 12) return `+${digits}`;
  if (digits.startsWith('0') && digits.length === 10) return `+251${digits.slice(1)}`;
  if (digits.length === 9 && (digits.startsWith('9') || digits.startsWith('7'))) return `+251${digits}`;
  return String(input || '').trim();
}

export function isValidEthiopianPhone(input) {
  const normalized = normalizeEthiopianPhone(input);
  return ETHIOPIAN_PHONE_REGEX.test(normalized.replace(/\s/g, ''));
}

export function formatEthiopianPhone(input) {
  const normalized = normalizeEthiopianPhone(input);
  if (!normalized.startsWith('+251')) return normalized;
  const local = normalized.slice(4);
  return `+251 ${local.slice(0, 2)} ${local.slice(2, 5)} ${local.slice(5)}`;
}

export function formatEthiopianAddress({
  region,
  zone,
  woreda,
  kebele,
  city,
  landmark,
  line1,
  line2
}) {
  const parts = [line1, line2, kebele, woreda, zone, city, region, landmark].filter(Boolean);
  return parts.join(', ');
}

export function validateEthiopianAddress({ region, zone, woreda, kebele }) {
  const errors = {};
  if (!region?.trim()) errors.region = 'regionRequired';
  if (!zone?.trim()) errors.zone = 'zoneRequired';
  if (!woreda?.trim()) errors.woreda = 'woredaRequired';
  if (!kebele?.trim()) errors.kebele = 'kebeleRequired';
  return errors;
}

export function getDeliveryTerminology(locale = 'en') {
  const terms = {
    en: { region: 'Region', zone: 'Zone', woreda: 'Woreda', kebele: 'Kebele', landmark: 'Landmark' },
    ti: { region: 'ክልል', zone: 'ዞን', woreda: 'ወረዳ', kebele: 'ጣብያ', landmark: 'ምልክት' },
    am: { region: 'ክልል', zone: 'ዞን', woreda: 'ወረዳ', kebele: 'ቀበሌ', landmark: 'ምልክት' }
  };
  return terms[locale] || terms.en;
}

// Extension point for Ethiopian calendar (EC) formatting
export function formatEthiopianCalendarDate(_gregorianDate, _locale = 'en') {
  return null;
}
