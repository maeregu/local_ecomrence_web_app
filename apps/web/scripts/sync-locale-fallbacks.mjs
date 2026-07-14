import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const messagesDir = path.join(__dirname, '..', 'messages');
const enDir = path.join(messagesDir, 'en');

for (const locale of ['ti', 'am']) {
  const localeDir = path.join(messagesDir, locale);
  fs.mkdirSync(localeDir, { recursive: true });
  for (const file of fs.readdirSync(enDir)) {
    const target = path.join(localeDir, file);
    if (!fs.existsSync(target)) {
      fs.copyFileSync(path.join(enDir, file), target);
    }
  }
}

console.log('Locale files synced from en fallback.');
