import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdtemp, mkdir, writeFile, rm, symlink, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { deflateSync } from 'node:zlib';

const require = createRequire(import.meta.url);
const root = '/app/packages/twenty-server/dist/engine/core-modules/workspace';
const { WorkspaceBrandingStore } = require(root + '/WorkspaceBrandingStore.js');
const { sanitizeBrandingPng } = require(root + '/sanitizeBrandingPng.js');
const { parseBrandingDocument } = require(root + '/WorkspaceBrandingConfig.js');
const A = '12345678-1234-4234-8234-123456789abc';
const B = '87654321-4321-4321-8321-cba987654321';
const crc = bytes => {
  let n = 0xffffffff;
  for (const byte of bytes) {
    n ^= byte;
    for (let i = 0; i < 8; i++) n = (n >>> 1) ^ ((n & 1) ? 0xedb88320 : 0);
  }
  return (n ^ 0xffffffff) >>> 0;
};
const chunk = (type, data) => {
  const result = Buffer.alloc(data.length + 12);
  result.writeUInt32BE(data.length, 0);
  result.write(type, 4, 4, 'ascii');
  data.copy(result, 8);
  result.writeUInt32BE(crc(result.subarray(4, -4)), result.length - 4);
  return result;
};
const png = ({width = 1, height = 1, raw = Buffer.from([0, 100, 120, 140, 255]), extra = true} = {}) => {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8; header[9] = 6;
  return Buffer.concat([
    Buffer.from([137,80,78,71,13,10,26,10]),
    chunk('IHDR', header),
    ...(extra ? [chunk('tEXt', Buffer.from('Comment\0private metadata'))] : []),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
};
const doc = data => JSON.stringify({schemaVersion: 1, ...data});
const fixture = async t => {
  const folder = await mkdtemp(join(tmpdir(), 'jff-branding-'));
  t.after(() => rm(folder, {recursive: true, force: true}));
  const legacy = join(folder, 'legacy');
  const managed = join(folder, 'managed');
  await mkdir(join(legacy, 'workspaces'), {recursive: true});
  await writeFile(join(legacy, 'defaults.json'), doc({layout:'split',accentColor:'#123456'}));
  await writeFile(join(legacy, 'workspaces', 'a.example.json'), doc({title:'Workspace A'}));
  return {folder, legacy, managed, store: new WorkspaceBrandingStore(managed, legacy)};
};

test('legacy defaults, managed precedence, workspace isolation and reset', async t => {
  const {store} = await fixture(t);
  assert.equal(await store.read(A), null);
  const a = JSON.parse(await store.effective(A, ['https://a.example']));
  assert.equal(a.title, 'Workspace A');
  assert.equal(a.layout, 'split');
  assert.equal(a.mobileNavigation, 'list');
  await store.write(A, doc({title:'Updated',mobileNavigation:'cards',mobileColumns:3,mobileCardSize:'medium',mobileCardStyle:'colored'}));
  const updated = JSON.parse(await store.effective(A, ['https://a.example']));
  assert.equal(updated.title, 'Updated');
  assert.equal(updated.mobileColumns, 3);
  assert.equal(updated.mobileNavigation, 'cards');
  assert.equal(await store.read(B), null);
  await store.reset(A);
  const reset = JSON.parse(await store.effective(A, ['https://a.example']));
  assert.equal(reset.title, null);
  assert.equal(reset.layout, 'split');
  assert.equal(reset.mobileNavigation, 'list');
});

test('reject invalid documents, identifiers and cross-workspace managed image references', async t => {
  const {store} = await fixture(t);
  await assert.rejects(store.write('../secret', doc({})));
  await assert.rejects(store.write(A, doc({mobileColumns:4})));
  await assert.rejects(store.write(A, doc({title:'x'.repeat(17000)})));
  await assert.rejects(store.write(A, doc({backgroundImage:'https://example.invalid/x.png'})));
  const result = JSON.parse(await store.write(A, doc({}), png().toString('base64')));
  assert.match(result.backgroundImage, /^\/jff-branding-managed\//);
  await assert.rejects(store.write(B, doc({backgroundImage:result.backgroundImage})));
  const hash = result.backgroundImage.split('.')[1];
  assert.ok(await store.readImage(A, hash));
  assert.equal(await store.readImage(B, hash), null);
  await store.write(A, doc({backgroundImage:result.backgroundImage,title:'Keep image'}));
  assert.ok(await store.readImage(A, hash));
  await store.reset(A);
  assert.equal(await store.readImage(A, hash), null);
});

test('PNG reconstruction strips metadata and rejects malformed or oversized rasters', () => {
  const output = sanitizeBrandingPng(png().toString('base64'));
  assert.ok(!output.includes(Buffer.from('private metadata')));
  assert.deepEqual(sanitizeBrandingPng(output.toString('base64')), output);
  for (const value of [
    'not a png',
    Buffer.from('<svg></svg>').toString('base64'),
    png({width:2000}).toString('base64'),
    png({raw:Buffer.from([5,1,2,3,4])}).toString('base64'),
    Buffer.concat([png(), Buffer.from('trailing')]).toString('base64'),
    Buffer.alloc(2 * 1024 * 1024 + 1).toString('base64'),
  ]) assert.throws(() => sanitizeBrandingPng(value));
});

test('rejects symlinks, never follows path traversal and leaves no partial writes', async t => {
  const {store,folder,managed} = await fixture(t);
  await mkdir(managed);
  const secret = join(folder, 'secret');
  await writeFile(secret, 'unchanged');
  await symlink(secret, join(managed, A + '.json'));
  await assert.rejects(store.read(A));
  await store.write(A, doc({title:'Safe replacement'}));
  assert.equal(await readFile(secret, 'utf8'), 'unchanged');
  assert.equal(JSON.parse(await store.read(A)).title, 'Safe replacement');
  assert.equal(parseBrandingDocument({schemaVersion:1,mobileCardStyle:'url(evil)'}),null);
});
