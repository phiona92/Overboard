/** Writes public/licenses.txt: the licence of Overboard and of everything that ends up in the build. */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const bundled = [
  'react', 'react-dom', 'scheduler', 'zustand', 'lucide-react', 'qrcode-generator',
  '@fontsource-variable/sofia-sans-semi-condensed', 'vite-plugin-pwa', 'workbox-window', 'workbox-core', 'workbox-precaching',
  'workbox-routing', 'workbox-strategies', 'workbox-expiration', 'workbox-cacheable-response', 'idb',
];
const mit = readFileSync('LICENSE', 'utf8').split('\n').slice(4).join('\n').trim();
// This package names its licence and author but ships no licence file.
const missing: Record<string, string> = {
  'qrcode-generator': `Copyright (c) 2009 Kazuhiko Arase\nThe word "QR Code" is a registered trademark of DENSO WAVE INCORPORATED.\n\n${mit}`,
};

const rule = '='.repeat(78);
const parts = [`Overboard\n${rule}\n\n${readFileSync('LICENSE', 'utf8').trim()}`];
for (const name of bundled) {
  const dir = `node_modules/${name}`;
  const { version, license } = JSON.parse(readFileSync(`${dir}/package.json`, 'utf8')) as { version: string; license: string };
  const file = `${dir}/LICENSE`;
  const text = existsSync(file) ? readFileSync(file, 'utf8') : missing[name];
  if (!text) throw new Error(`No licence text for ${name}`);
  parts.push(`${name} ${version} (${license})\n${rule}\n\n${text.trim()}`);
}
writeFileSync('public/licenses.txt', `${parts.join('\n\n\n')}\n`);
console.log(`${bundled.length} licences written`);
