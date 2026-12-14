import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { request } from 'node:http';
import { once } from 'node:events';
import { brotliDecompressSync, gunzipSync } from 'node:zlib';

const root = process.env.JFF_HTTP_DIR ?? '/app/packages/twenty-server/dist/jff-http';
const require = createRequire(root + '/responses.cjs');
const express = require('express');
const responses = require('./responses.cjs');

test('only large metadata reads and component scripts negotiate compression', async t => {
  const app = express();
  app.use(express.json(), responses);
  const payload = JSON.stringify({ data: 'workspace'.repeat(1000) });
  app.use((req, res) => {
    if (req.query.private) res.set('Cache-Control', 'private, no-transform');
    if (req.query.error) res.status(403);
    res.type(req.query.gql ? 'application/graphql-response+json' : req.query.events ? 'text/event-stream' : req.method === 'POST' || req.query.link ? 'json' : 'js');
    res.send(req.query.small ? '{}' : payload);
  });
  const server = app.listen(0, '127.0.0.1');
  t.after(() => server.close());
  await once(server, 'listening');
  async function check(path, expected, query, encoding = 'br, gzip') {
    const req = request({
      host: '127.0.0.1', port: server.address().port, path, method: query ? 'POST' : 'GET',
      headers: { 'accept-encoding': encoding, 'content-type': 'application/json' },
    });
    req.end(query ? JSON.stringify({ operationName: 'ObjectMetadataItems', query }) : undefined);
    const [res] = await once(req, 'response');
    const chunks = [];
    for await (const chunk of res) chunks.push(chunk);
    const bytes = Buffer.concat(chunks);
    assert.equal(res.headers['content-encoding'], expected, path);
    if (expected) assert.match(res.headers.vary, /Accept-Encoding/);
    const decode = expected === 'br' ? brotliDecompressSync : expected === 'gzip' ? gunzipSync : b => b;
    assert.equal(decode(bytes).toString(), path.includes('small') ? '{}' : payload);
  }
  const query = 'query ObjectMetadataItems { objects { edges { node { id } } } }';
  await check('/metadata', 'br', query);
  await check('/metadata?gql=1', 'br', query);
  await check('/metadata', 'gzip', query, 'gzip');
  await check('/metadata', undefined, query, 'identity');
  for (const flag of ['small', 'private', 'error', 'events']) {
    await check('/metadata?' + flag + '=1', undefined, query);
  }
  for (const unsafe of ['mutation ObjectMetadataItems { objects }', 'query ObjectMetadataItems { objects: login }',
    'query ObjectMetadataItems { objects other }', 'broken', 'query Other { objects }']) {
    await check('/metadata', undefined, unsafe);
  }
  for (const path of ['sdk-client', 'front-components', 'front-component-shared-dependencies']) {
    await check('/rest/' + path + '/bundle', 'br');
  }
  await check('/rest/front-components/file?link=1', undefined);
  await check('/graphql', undefined, query);
  await check('/rest/users', undefined);
});

test('precompressed files preserve source content, validators and range fallback', async t => {
  const { mkdtempSync, mkdirSync, writeFileSync, rmSync } = await import('node:fs');
  const { execFileSync } = await import('node:child_process');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const dir = mkdtempSync(join(tmpdir(), 'jff-transfer-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const front = join(dir, 'front');
  const assets = join(front, 'assets');
  mkdirSync(assets, { recursive: true });
  const source = 'export const x = 1;\n'.repeat(500);
  writeFileSync(join(assets, 'bundle-AbCd1234.js'), source);
  execFileSync(process.execPath, [root + '/precompress.cjs', assets, join(dir, 'jff-encoded')]);
  const { createImmutableFrontendAssets } = require(process.env.JFF_STATIC ??
    '../engine/core-modules/workspace/immutableFrontendAssets.js');
  const app = express();
  app.use('/assets', createImmutableFrontendAssets(front));
  const server = app.listen(0, '127.0.0.1');
  t.after(() => server.close());
  await once(server, 'listening');
  const url = 'http://127.0.0.1:' + server.address().port + '/assets/bundle-AbCd1234.js';
  const tags = new Set();
  for (const encoding of ['br', 'gzip, deflate, br', 'gzip', 'identity', 'br;q=0, gzip']) {
    const res = await fetch(url, { headers: { 'accept-encoding': encoding } });
    assert.equal(res.headers.get('content-encoding'), encoding === 'identity' ? null : encoding.endsWith('br') ? 'br' : 'gzip');
    assert.match(res.headers.get('vary'), /Accept-Encoding/);
    assert.match(res.headers.get('content-type'), /javascript/);
    assert.equal(await res.text(), source);
    tags.add(res.headers.get('etag'));
  }
  assert.equal(tags.size, 3);
  const partial = await fetch(url, { headers: { range: 'bytes=0-5', 'accept-encoding': 'br' } });
  assert.equal(partial.status, 206);
  assert.equal(await partial.text(), 'export');
});
