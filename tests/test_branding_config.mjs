import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_WORKSPACE_BRANDING,
  parseBrandingDocument,
  resolveWorkspaceBranding,
  normalizeBrandingHostname,
  brandingForeground,
  brandingHover,
  getWorkspaceBrandingLoadState,
  getMobileNavigationRenderMode,
  resolveWorkspaceBrowserIdentity,
  safeWorkspaceFaviconUrl,
} from '../branding/frontend/WorkspaceBrandingConfig.ts';

test('safe defaults and precedence, including explicit null and false', () => {
  assert.deepEqual(resolveWorkspaceBranding(null, null), DEFAULT_WORKSPACE_BRANDING);
  const config = resolveWorkspaceBranding(
    {schemaVersion: 1, layout: 'split', accentColor: '#16865f', subtitle: 'Welcome'},
    {schemaVersion: 1, accentColor: null, enabled: false, logoWidth: 240},
  );
  assert.equal(config.layout, 'split');
  assert.equal(config.accentColor, null);
  assert.equal(config.subtitle, 'Welcome');
  assert.equal(config.enabled, false);
  assert.equal(config.logoWidth, 240);
});

test('rejects invalid documents as a whole and preserves previous level', () => {
  const invalid = [
    null, [], {}, {schemaVersion: 2}, {schemaVersion: 1, layout: 'custom'},
    {schemaVersion: 1, logoWidth: 9999}, {schemaVersion: 1, logoHeight: 80.5},
    {schemaVersion: 1, enabled: 'true'}, {schemaVersion: 1, title: 'x'.repeat(101)},
    {schemaVersion: 1, subtitle: '\u0000'}, {schemaVersion: 1, accentColor: 'url(evil)'},
    {schemaVersion: 1, backgroundImage: 'https://evil.invalid/image.png'},
    {schemaVersion: 1, backgroundImage: '/jff-branding/assets/../../secret.png'},
    {schemaVersion: 1, backgroundImage: '/jff-branding/assets/payload.svg'},
    {schemaVersion: 1, script: 'alert(1)'},
    JSON.parse('{"schemaVersion":1,"__proto__":{"polluted":true}}'),
  ];
  for (const value of invalid) assert.equal(parseBrandingDocument(value), null);
  assert.equal(resolveWorkspaceBranding({schemaVersion: 1, layout: 'cover'}, invalid[4]).layout, 'cover');
  assert.equal({}.polluted, undefined);
});

test('accepts versioned bounded options and same-origin raster assets', () => {
  const document = {schemaVersion: 1, layout: 'corporate', theme: 'dark', title: '  My workspace  ',
    logoWidth: 320, logoHeight: 160, showWorkspaceLogo: false,
    backgroundImage: '/jff-branding/assets/photo-2026.webp'};
  const { schemaVersion, ...expected } = document;
  assert.deepEqual(parseBrandingDocument(document), {...expected, title: 'My workspace'});
});

test('validates exact hostnames without path traversal', () => {
  assert.equal(normalizeBrandingHostname('Egora-LaGarriga.Captia.io'), 'egora-lagarriga.captia.io');
  assert.equal(normalizeBrandingHostname('xn--caf-dma.example'), 'xn--caf-dma.example');
  for (const host of ['', '../secret', 'a/b', 'a..b', 'a:443', '-host.example', 'a'.repeat(64)]) {
    assert.equal(normalizeBrandingHostname(host), null);
  }
});

test('contrast selection and hover direction', () => {
  assert.equal(brandingForeground('#ffffff'), '#000000');
  assert.equal(brandingForeground('#000000'), '#ffffff');
  assert.equal(brandingForeground('#777777'), '#000000');
  assert.equal(brandingHover('#ffffff'), '#ffffff');
  assert.equal(brandingHover('#000000'), '#000000');
  assert.equal(brandingForeground('#16865f'), '#000000');
  assert.match(brandingHover('#16865f'), /^#[0-9a-f]{6}$/);
});

test('mobile navigation never selects the default list while workspace branding is pending', () => {
  const host = 'egora.example.invalid';
  const id = '12345678-1234-4234-8234-123456789abc';
  const otherId = '87654321-4321-4321-8321-cba987654321';
  const cards = resolveWorkspaceBranding(null, {schemaVersion: 1, mobileNavigation: 'cards'});
  const resolved = {hostname: host, id, config: cards};

  const initial = getWorkspaceBrandingLoadState(true, host, id, null);
  assert.equal(initial.isLoading, true);
  assert.equal(getMobileNavigationRenderMode(id, false, initial), 'loading');
  const ready = getWorkspaceBrandingLoadState(true, host, id, resolved);
  assert.equal(ready.isLoading, false);
  assert.equal(getMobileNavigationRenderMode(id, false, ready), 'cards');

  const list = getWorkspaceBrandingLoadState(true, host, id, {
    hostname: host, id, config: DEFAULT_WORKSPACE_BRANDING,
  });
  assert.equal(getMobileNavigationRenderMode(id, false, list), 'list');
  assert.equal(getMobileNavigationRenderMode(id, true, initial), 'list');

  // Do not display another workspace's resolved configuration during a switch.
  for (const [nextHost, nextId] of [[host, otherId], ['another.example.invalid', id]]) {
    const next = getWorkspaceBrandingLoadState(true, nextHost, nextId, resolved);
    assert.equal(next.isLoading, true);
    assert.equal(getMobileNavigationRenderMode(nextId, false, next), 'loading');
  }

  const disabled = getWorkspaceBrandingLoadState(false, host, id, resolved);
  assert.equal(disabled.isLoading, false);
  assert.equal(disabled.config, DEFAULT_WORKSPACE_BRANDING);
  assert.equal(getMobileNavigationRenderMode(undefined, false, disabled), 'loading');
  // Unsupported hostname: resolve immediately to the native list.
  assert.equal(getMobileNavigationRenderMode(id, false,
    getWorkspaceBrandingLoadState(true, null, id, null)), 'list');
});

test('workspace browser identity follows the current domain and prefers current authenticated branding', () => {
  const origin = 'https://egora.example.invalid';
  const published = {id:'a', displayName:'Old name', logo:'/old.png',
    workspaceUrls:{subdomainUrl:'https://egora.crm.example.invalid/',customUrl:origin+'/'}};
  const current = {...published, displayName:' Egora La Garriga ', logo:'/new.png'};
  assert.deepEqual(resolveWorkspaceBrowserIdentity(true, origin, current, published),
    {name:'Egora La Garriga',logo:'/new.png'});
  assert.deepEqual(resolveWorkspaceBrowserIdentity(true, origin, null, published),
    {name:'Old name',logo:'/old.png'});
  assert.deepEqual(resolveWorkspaceBrowserIdentity(true, origin, {...current,logo:null}, published),
    {name:'Egora La Garriga',logo:null});
  assert.deepEqual(resolveWorkspaceBrowserIdentity(true, origin, {...current,id:'stale'}, published),
    {name:'Old name',logo:'/old.png'});
  assert.deepEqual(resolveWorkspaceBrowserIdentity(true, 'https://egora.crm.example.invalid', current, null),
    {name:'Egora La Garriga',logo:'/new.png'});
  assert.equal(resolveWorkspaceBrowserIdentity(false, origin, current, published), null);
  assert.equal(resolveWorkspaceBrowserIdentity(true, 'https://other.example.invalid', current, published), null);
  assert.equal(resolveWorkspaceBrowserIdentity(true, origin, null, {...published,id:'default-workspace'}), null);
  assert.equal(resolveWorkspaceBrowserIdentity(true, origin+':8443', current, published), null);
});

test('favicon only accepts safe web URLs and preserves signed image query parameters', () => {
  const origin = 'https://egora.example.invalid';
  assert.equal(safeWorkspaceFaviconUrl('/files/logo.png?signature=abc', origin),
    origin+'/files/logo.png?signature=abc');
  assert.equal(safeWorkspaceFaviconUrl('https://cdn.example.invalid/logo.webp', origin),
    'https://cdn.example.invalid/logo.webp');
  for (const invalid of [null,'','javascript:alert(1)','data:image/svg+xml,<svg/>','blob:example','file:///tmp/logo','https://user:pass@example.invalid/logo.png']) {
    assert.equal(safeWorkspaceFaviconUrl(invalid,origin),null);
  }
});
