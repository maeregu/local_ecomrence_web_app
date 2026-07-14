import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'app', '[locale]');

function walk(dir, files = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, files);
    else if (/\.(jsx|js)$/.test(entry.name)) files.push(full);
  }
  return files;
}

for (const file of walk(root)) {
  const rel = path.relative(root, file);
  const relDir = path.dirname(rel);
  const depth = relDir === '.' ? 0 : relDir.split(path.sep).length;
  const prefix = '../'.repeat(depth + 2);
  let content = fs.readFileSync(file, 'utf8');
  const updated = content.replace(
    /from ['"](\.\.\/)+(lib|components|context|hooks|services)(\/[^'"]*)?['"]/g,
    `from '${prefix}$2$3'`
  );
  if (updated !== content) fs.writeFileSync(file, updated);
}

console.log('Fixed imports in locale routes');
