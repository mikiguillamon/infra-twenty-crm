'use strict';

const sharp = require('sharp');

// Resolve the tenant before looking up any bytes. URL parameters are cache
// busters only, never workspace or file selectors.
const sizes = [48, 180, 192, 512];
const manifests = new Set(['/manifest.json', '/manifest.webmanifest', '/site.webmanifest']);

function iconSize(path) {
  if (path === '/favicon.ico' || path === '/favicon.png') return 48;
  if (/^\/apple-touch-icon(?:-\d+x\d+)?(?:-precomposed)?\.png$/.test(path)) return 180;
  if (path === '/images/integrations/twenty-logo.svg') return 192;
  if (/^\/images\/icons\/(android|ios|windows11)\/[\w.-]+\.png$/.test(path)) {
    return path.includes('48-48') ? 48 : path.includes('512') ? 512 : 192;
  }
  return sizes.find(size => path === '/workspace-icon-' + size + '.png');
}

function isIdentityPath(path) {
  return manifests.has(path) || Boolean(iconSize(path));
}

const nameOf = workspace => workspace?.displayName?.trim() || 'CRM';
const version = workspace => encodeURIComponent(workspace?.logoFileId || 'default');
const icon = (size, workspace) => '/workspace-icon-' + size + '.png?v=' + version(workspace);
const escape = text => text.replaceAll('&', '&amp;').replaceAll('"', '&quot;')
  .replaceAll('<', '&lt;').replaceAll('>', '&gt;');

function renderIdentity(html, workspace, origin) {
  const name = escape(nameOf(workspace));
  const image = escape(new URL(icon(512, workspace), origin).href);
  const tags = [
    '<title>' + name + '</title>',
    '<link rel="icon" data-rh="true" href="' + icon(48, workspace) + '">',
    '<link rel="apple-touch-icon" href="' + icon(180, workspace) + '">',
    '<link rel="manifest" href="/manifest.json?v=' + version(workspace) + '">',
    '<meta name="apple-mobile-web-app-title" content="' + name + '">',
    '<meta property="og:site_name" content="' + name + '">',
    '<meta property="og:title" content="' + name + '">',
    '<meta property="og:image" content="' + image + '">',
    '<meta name="twitter:card" content="summary">',
    '<meta name="twitter:title" content="' + name + '">',
    '<meta name="twitter:image" content="' + image + '">',
  ];
  return html.replace('<title>CRM</title>', () => tags.join('\n'));
}

const cache = new Map();
const pending = new Map();
const resize = (input, size) => sharp(input, { limitInputPixels: 16777216 })
  .rotate().resize(size, size, { fit: 'contain', background: '#00000000' }).png().toBuffer();

// A generic grid for the instance domain and workspaces without a logo.
const neutral = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512"><rect width="512" height="512" rx="110" fill="#334155"/><path fill="white" d="M104 104h132v132H104zm172 0h132v132H276zM104 276h132v132H104zm172 0h132v132H276z"/></svg>');

async function serveIdentity(response, path, workspace, readLogo) {
  if (manifests.has(path)) {
    const name = nameOf(workspace);
    response.type('application/manifest+json').send(JSON.stringify({
      name, short_name: name, start_url: '/', display: 'standalone',
      theme_color: '#000000', background_color: '#ffffff',
      icons: [192, 512].map(size => ({
        src: icon(size, workspace), sizes: size + 'x' + size, type: 'image/png',
      })),
    }));
    return;
  }
  const size = iconSize(path);
  const key = workspace?.logoFileId ? [workspace.id, workspace.logoFileId, size].join('/') : 'default/' + size;
  if (!cache.has(key) && !pending.has(key)) {
    if (pending.size >= 8) { response.status(503).end(); return; }
    pending.set(key, (async () => {
      const input = workspace?.logoFileId ? await readLogo(workspace.id, workspace.logoFileId) : neutral;
      const png = await resize(input, size);
      if (cache.size >= 48) cache.delete(cache.keys().next().value);
      cache.set(key, png);
      return png;
    })().finally(() => pending.delete(key)));
  }
  const png = cache.get(key) ?? await pending.get(key).catch(() => resize(neutral, size));
  response.type('image/png').send(png);
}

module.exports = { isIdentityPath, renderIdentity, serveIdentity };
