import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_WORKSPACE_BRANDING,
  parseBrandingDocument,
  resolveWorkspaceBranding,
  normalizeBrandingHostname,
  brandingForeground,
  brandingHover,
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
