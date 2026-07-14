import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const messagesDir = path.join(root, 'messages');
const locales = ['en', 'ti', 'am'];

function flatten(obj, prefix = '') {
  const out = {};
  for (const [key, value] of Object.entries(obj)) {
    const next = prefix ? `${prefix}.${key}` : key;
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      Object.assign(out, flatten(value, next));
    } else {
      out[next] = String(value);
    }
  }
  return out;
}

function loadNamespace(locale, namespace) {
  const file = path.join(messagesDir, locale, `${namespace}.json`);
  if (!fs.existsSync(file)) return {};
  return flatten(JSON.parse(fs.readFileSync(file, 'utf8')));
}

function listNamespaces(locale) {
  const dir = path.join(messagesDir, locale);
  return fs.readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => f.replace('.json', ''));
}

function extractPlaceholders(text) {
  return [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(',');
}

const enKeys = {};
for (const ns of listNamespaces('en')) {
  for (const [key, value] of Object.entries(loadNamespace('en', ns))) {
    enKeys[`${ns}.${key}`] = value;
  }
}

const report = {
  locales,
  totalEnglishKeys: Object.keys(enKeys).length,
  missingByLocale: {},
  identicalToEnglish: {},
  placeholderMismatches: [],
  unusedCandidates: []
};

const ALLOWED_IDENTICAL = new Set([
  'Telebirr', 'CBE Birr', 'Chapa', 'PayPal', 'Stripe', 'SKU', 'JWT', 'ETB', 'OTP', 'SMS', 'HTML'
]);

for (const locale of locales.filter((l) => l !== 'en')) {
  const localeKeys = {};
  for (const ns of listNamespaces(locale)) {
    for (const [key, value] of Object.entries(loadNamespace(locale, ns))) {
      localeKeys[`${ns}.${key}`] = value;
    }
  }
  report.missingByLocale[locale] = Object.keys(enKeys).filter((k) => !localeKeys[k]);
  report.identicalToEnglish[locale] = Object.keys(enKeys).filter((k) => {
    if (!localeKeys[k] || localeKeys[k] !== enKeys[k]) return false;
    if (ALLOWED_IDENTICAL.has(localeKeys[k])) return false;
    // allow pure placeholders like {{title}}
    if (/^\{\{[\w]+\}\}$/.test(localeKeys[k].trim()) || /^\{[\w]+\}$/.test(localeKeys[k].trim())) return false;
    return true;
  });

  for (const key of Object.keys(enKeys)) {
    if (localeKeys[key] && extractPlaceholders(enKeys[key]) !== extractPlaceholders(localeKeys[key])) {
      report.placeholderMismatches.push({ key, locale, en: enKeys[key], target: localeKeys[key] });
    }
  }
}

const sourceFiles = [];
function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory() && !['node_modules', '.next', 'messages'].includes(entry.name)) walk(full);
    else if (/\.(jsx|js)$/.test(entry.name)) sourceFiles.push(full);
  }
}
walk(root);

const usedPatterns = sourceFiles.flatMap((file) => {
  const content = fs.readFileSync(file, 'utf8');
  const matches = [...content.matchAll(/useTranslations\(['"]([\w.]+)['"]\)|getTranslations\(['"]([\w.]+)['"]\)|t\(['"]([\w.]+)['"]\)/g)];
  return matches.map((m) => m[1] || m[2] || m[3]).filter(Boolean);
});

const coverage = {};
for (const locale of locales) {
  const total = Object.keys(enKeys).length;
  const missing = report.missingByLocale[locale]?.length || 0;
  const identical = report.identicalToEnglish[locale]?.length || 0;
  coverage[locale] = {
    translated: total - missing,
    fullyLocalized: total - missing - identical,
    total,
    missing,
    identicalToEnglish: identical,
    percent: Number((((total - missing) / total) * 100).toFixed(1)),
    localizedPercent: Number((((total - missing - identical) / total) * 100).toFixed(1))
  };
}

report.coverage = coverage;
report.generatedAt = new Date().toISOString();

const outFile = path.join(messagesDir, 'translation-report.json');
fs.writeFileSync(outFile, JSON.stringify(report, null, 2));

console.log(`Translation QA report: ${outFile}`);
for (const locale of locales) {
  const c = coverage[locale];
  console.log(`  ${locale}: keys=${c.percent}% localized=${c.localizedPercent}% (identical-untranslated=${c.identicalToEnglish})`);
}
if (report.placeholderMismatches.length) {
  console.warn(`  Placeholder mismatches: ${report.placeholderMismatches.length}`);
}

const hardFail = report.placeholderMismatches.length > 0
  || (report.missingByLocale.ti?.length || 0) > 0
  || (report.missingByLocale.am?.length || 0) > 0
  || (report.identicalToEnglish.ti?.length || 0) > 20
  || (report.identicalToEnglish.am?.length || 0) > 20;

if (hardFail) {
  console.error('Translation QA failed DoD thresholds.');
  process.exit(1);
}
