'use strict';

const { createHash } = require('node:crypto');
const { readFileSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');

// This hint only starts a download. Twenty still chooses and activates the
// language. Never construct a URL from a user-controlled locale.
function preloadLocale(files, routes) {
  let stored;
  try { stored = localStorage.getItem('locale'); } catch { /* private browsing */ }
  const value = new URLSearchParams(location.search).get('locale') ?? stored ?? navigator.language ?? 'en';
  const locale = value.toLowerCase();
  const languages = Object.keys(files);
  const match = languages.find(key => key === locale) ??
    languages.find(key => key.split('-')[0] === locale.split('-')[0]) ?? 'en';
  function hint(href) {
    if (!href) return;
    const link = document.createElement('link');
    link.rel = 'modulepreload';
    link.crossOrigin = 'anonymous';
    link.href = href;
    document.head.appendChild(link);
  }
  hint(files[match]);

  // Overlap the three entry files with parsing the main bundle. Never turn
  // a pathname or storage value into an asset URL, or preload API data.
  if (navigator.connection?.saveData) return;
  try { if (localStorage.getItem('isCookieAuthActiveState') !== 'true') return; }
  catch { return; }
  const path = location.pathname;
  const page = /^\/page\/[^/]+\/?$/.test(path) ? routes.StandalonePageLayoutPage
    : /^\/objects\/[^/]+\/?$/.test(path) ? routes.RecordIndexPage
    : /^\/object\/[^/]+\/[^/]+\/?$/.test(path) ? routes.RecordShowPage
    : /^\/home\/?$/.test(path) ? routes.MobileHomePage : undefined;
  if (!page && path !== '/') return;
  hint(routes.DefaultLayout);
  hint(routes.MainAppLayoutWithSidePanel);
  hint(page);
}

function localeScript(manifest) {
  const files = {};
  const routes = {};
  for (const [key, { file }] of Object.entries(manifest)) {
    const route = /^src\/(?:modules\/app\/components\/(DefaultLayout|MainAppLayoutWithSidePanel)|pages\/(?:page-layout|object-record|mobile-home)\/(StandalonePageLayoutPage|RecordIndexPage|RecordShowPage|MobileHomePage))\.tsx$/.exec(key);
    if (route && /^assets\/[\w.-]+\.js$/.test(file)) routes[route[1] || route[2]] = '/' + file;
    const locale = /^src\/locales\/generated\/([a-zA-Z-]+)\.ts$/.exec(key)?.[1];
    if (locale && /^assets\/[\w.-]+\.js$/.test(file)) files[locale.toLowerCase()] = '/' + file;
  }
  if (!files.en) throw Error('Missing source locale in frontend manifest');
  return '(' + preloadLocale.toString() + ')(' + JSON.stringify(files) + ',' + JSON.stringify(routes) + ');';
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
