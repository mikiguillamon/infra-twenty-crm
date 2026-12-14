'use strict';

const { createHash } = require('node:crypto');
const { readFileSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');

// This hint only starts a download. Twenty still chooses and activates the
// language. Never construct a URL from a user-controlled locale.
function preloadLocale(files) {
  let stored;
  try { stored = localStorage.getItem('locale'); } catch { /* private browsing */ }
  const value = new URLSearchParams(location.search).get('locale') ?? stored ?? navigator.language ?? 'en';
  const locale = value.toLowerCase();
  const languages = Object.keys(files);
  const match = languages.find(key => key === locale) ??
    languages.find(key => key.split('-')[0] === locale.split('-')[0]) ?? 'en';
  const link = document.createElement('link');
  link.rel = 'modulepreload';
  link.crossOrigin = 'anonymous';
  link.href = files[match];
  document.head.appendChild(link);
}

function localeScript(manifest) {
  const files = {};
  for (const [key, { file }] of Object.entries(manifest)) {
    const locale = /^src\/locales\/generated\/([a-zA-Z-]+)\.ts$/.exec(key)?.[1];
    if (locale && /^assets\/[\w.-]+\.js$/.test(file)) files[locale.toLowerCase()] = '/' + file;
  }
  if (!files.en) throw Error('Missing source locale in frontend manifest');
  return '(' + preloadLocale.toString() + ')(' + JSON.stringify(files) + ');';
}

if (require.main === module) {
  const root = process.argv[2];
  const script = localeScript(JSON.parse(readFileSync(join(root, '.vite/manifest.json'), 'utf8')));
  const name = 'locale-' + createHash('sha256').update(script).digest('hex').slice(0, 16) + '.js';
  const page = join(root, 'index.html');
  const html = readFileSync(page, 'utf8');
  if (!html.includes('</head>')) throw Error('Missing frontend head');
  writeFileSync(join(root, 'assets', name), script);
  writeFileSync(page, html.replace('</head>', '<script async src="/assets/' + name + '"></script>\n</head>'));
}

module.exports = { localeScript };
