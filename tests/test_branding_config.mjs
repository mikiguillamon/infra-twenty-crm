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
  mobileNavigationSnapshot,
  mobileBrandingWorkspaceId,
} from '../branding/frontend/WorkspaceBrandingConfig.ts';
import { readBrandingDocument, UNAVAILABLE } from '../branding/frontend/readBrandingDocument.ts';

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

test('temporary or malformed workspace ids cannot select the native list during hydration', () => {
  const state = getWorkspaceBrandingLoadState(false, 'example.org', null, null);
  for (const id of ['default-workspace', 'pending', '../other', '']) {
    assert.equal(getMobileNavigationRenderMode(id, false, state), 'loading');
  }
});

test('mobile branding retries a transient response without turning it into a missing document', async t => {
  const controller = new AbortController();
  const cards = {schemaVersion: 1, mobileNavigation: 'cards'};
  const path = '/jff-branding-managed/12345678-1234-4234-8234-123456789abc.json';
  let calls = 0;
  t.mock.method(globalThis, 'fetch', async () => ++calls === 1
    ? new Response(null, {status: 503})
    : Response.json(cards));
  assert.deepEqual(await readBrandingDocument(path, controller.signal, 'navigation'), cards);
  assert.equal(calls, 2);
});

test('missing documents and login failures do not trigger retries', async t => {
  const signal = new AbortController().signal;
  let calls = 0;
  t.mock.method(globalThis, 'fetch', async path => {
    ++calls;
    return new Response(null, {status: path === '/missing' ? 404 : 503});
  });
  assert.equal(await readBrandingDocument('/missing', signal, 'navigation'), null);
  assert.equal(await readBrandingDocument('/login', signal, 'login'), UNAVAILABLE);
  assert.equal(calls, 2);
});

test('an aborted navigation cannot retry or publish a stale request', async t => {
  const controller = new AbortController();
  let calls = 0;
  t.mock.method(globalThis, 'fetch', async () => {
    ++calls;
    controller.abort();
    throw new Error('interrupted');
  });
  assert.equal(await readBrandingDocument('/interrupted', controller.signal, 'navigation'), UNAVAILABLE);
  assert.equal(calls, 1);
});

test('the per-tab fallback stores only validated public navigation fields', () => {
  const config = resolveWorkspaceBranding(null, {
    schemaVersion: 1, title: 'Private to the login screen', mobileNavigation: 'cards',
    mobileCardSize: 'small', mobileCardStyle: 'colored', mobileColumns: 3,
  });
  const expected = {
    schemaVersion: 1, mobileNavigation: 'cards', mobileCardSize: 'small',
    mobileCardStyle: 'colored', mobileColumns: 3,
  };
  assert.deepEqual(mobileNavigationSnapshot(config), expected);
  assert.deepEqual(resolveWorkspaceBranding(null, expected), {...config, title: null});
  assert.equal(parseBrandingDocument({...expected, mobileCardStyle: 'unsupported'}), null);
});

test('invalid or oversized branding cannot shadow a valid lower level', async t => {
  const signal = new AbortController().signal;
  t.mock.method(globalThis, 'fetch', async path =>
    new Response(path === '/invalid' ? '{' : ' '.repeat(16384) + '{}', {
      headers: {'Content-Type': 'application/json'},
    }));
  for (const path of ['/invalid', '/too-large']) {
    assert.equal(await readBrandingDocument(path, signal, 'navigation'), null);
  }
});

test('persistent network failure is bounded independently of a missing document', async t => {
  const controller = new AbortController();
  let calls = 0;
  t.mock.method(globalThis, 'fetch', async () => {
    ++calls;
    throw new TypeError('network connection lost');
  });
  assert.equal(await readBrandingDocument('/offline', controller.signal, 'navigation'), UNAVAILABLE);
  assert.equal(calls, 2);
});

test('an HTML response during application startup cannot select or persist the list', async t => {
  const expected = {schemaVersion: 1, mobileNavigation: 'cards'};
  let calls = 0;
  t.mock.method(globalThis, 'fetch', async () => ++calls === 1
    ? new Response('<!doctype html>', {headers: {'Content-Type': 'text/html'}})
    : Response.json(expected));
  assert.deepEqual(await readBrandingDocument('/managed', new AbortController().signal, 'navigation'), expected);
});

test('legacy lookups cannot extend an exhausted navigation deadline', async t => {
  t.mock.method(globalThis, 'fetch', async () => Response.json({schemaVersion: 1}));
  assert.equal(await readBrandingDocument('/defaults.json', new AbortController().signal, 'navigation', Date.now() - 10), UNAVAILABLE);
});

test('a persisted workspace may resolve mobile branding early only for its own origin', () => {
  const id = '12345678-1234-4234-8234-123456789abc';
  const origin = 'https://one.example.org';
  const workspace = {id, workspaceUrls: {customUrl: origin}};
  const other = 'https://two.example.org';
  assert.equal(mobileBrandingWorkspaceId(origin, workspace, false), id);
  assert.equal(mobileBrandingWorkspaceId(other, workspace, false), undefined);
  assert.equal(mobileBrandingWorkspaceId(other, workspace, true), id);
  assert.equal(mobileBrandingWorkspaceId(origin, null, false), undefined);
  assert.equal(mobileBrandingWorkspaceId(origin, {id:'default-workspace'}, true), undefined);
});

test('a cold outage cannot silently commit the default list before connectivity returns', () => {
  const id = '12345678-1234-4234-8234-123456789abc';
  const hostname = 'workspace.example.org';
  const failed = getWorkspaceBrandingLoadState(true, hostname, id, {
    hostname, id, config: DEFAULT_WORKSPACE_BRANDING, unavailable: true,
  });
  assert.equal(getMobileNavigationRenderMode(id, false, failed), 'unavailable');
  assert.equal(getMobileNavigationRenderMode(id, true, failed), 'list');
  assert.equal(getMobileNavigationRenderMode(id, false,
    getWorkspaceBrandingLoadState(true, 'another.example.org', id, {
      hostname, id, config: DEFAULT_WORKSPACE_BRANDING, unavailable: true,
    })), 'loading');
});

test('confirmed cards render immediately for the same workspace during revalidation', () => {
  const hostname = 'a.example.org';
  const id = '12345678-1234-4234-8234-123456789abc';
  const saved = { hostname, id, config: resolveWorkspaceBranding(null, {schemaVersion: 1, mobileNavigation:'cards'}) };
  const render = (snapshot, resolved = null) => getMobileNavigationRenderMode(id, false,
    getWorkspaceBrandingLoadState(true, hostname, id, resolved, snapshot));
  assert.equal(render(saved), 'cards');
  assert.equal(render({...saved, id:'other'}), 'loading');
  assert.equal(render({...saved, hostname:'other.example.org'}), 'loading');
  const list = {...saved, config:DEFAULT_WORKSPACE_BRANDING};
  assert.equal(render(list), 'loading');
  assert.equal(render(saved, list), 'list');
});

test('workspace restrictions follow IDs and folders, keeping unrelated favorites and order', async () => {
  const { visibleNavigationItems } = await import('../branding/frontend/navigationVisibility.ts');
  const items = [
    {id:'dash'}, {id:'child',folderId:'folder'}, {id:'folder'}, {id:'admin',name:'Renamed'},
    {id:'other',name:'Admin [TEMP]'}, {id:'star',userWorkspaceId:'member'},
  ];
  const ids = ['folder','admin'];
  const member = visibleNavigationItems(items, false, ids);
  assert.deepEqual(member.map(item => item.id), ['dash','other','star']);
  const admin = visibleNavigationItems(items, true, ids);
  assert.deepEqual(admin.map(item => item.id), items.map(item => item.id));
  assert.deepEqual(admin.filter(item => item.adminOnly).map(item => item.id), ids);
  assert.equal(items[2].adminOnly, undefined);
  assert.deepEqual(visibleNavigationItems(items, false, undefined), []);
  assert.deepEqual(visibleNavigationItems(items, false, []), items);
});

test('saving visibility only sends changes, including removals and new entries', async () => {
  const { visibilityChanges } = await import('../branding/frontend/navigationVisibility.ts');
  const before = [{id:'first', adminOnly:true}, {id:'deleted', adminOnly:true}, {id:'uncheck', adminOnly:true}];
  const draft = [{...before[0],name:'renamed'}, {id:'uncheck',adminOnly:false}, {id:'new',adminOnly:true}];
  assert.deepEqual(visibilityChanges(before,draft), {restrict:['new'],release:['deleted','uncheck']});
  assert.deepEqual(visibilityChanges(before,before), {restrict:[],release:[]});
});
