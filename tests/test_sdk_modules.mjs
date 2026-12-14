// Run from the patched packages/twenty-front-component-renderer with node --import tsx --test.
import assert from 'node:assert/strict';
import test from 'node:test';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const { fetchSdkClientSources } = await import(pathToFileURL(
  resolve('src/host/component-source/utils/fetchSdkClientSources.ts'),
));

const sdkClientUrls = { core: 'https://sdk.invalid/core', metadata: 'https://sdk.invalid/metadata' };
const headers = { Authorization: 'Bearer test' };
const cases = [
  ['metadata only', 'import{M}from"twenty-client-sdk/metadata";', ['metadata']],
  ['dynamic core', "const c=import('twenty-client-sdk/core')", ['core']],
  ['both', "export * from 'twenty-client-sdk/core'; import 'twenty-client-sdk/metadata';", ['core','metadata']],
  ['unrelated strings', "const doc='twenty-client-sdk/core'; import 'twenty-client-sdk/metadata-utils';", []],
];

for (const [label, componentSource, modules] of cases) {
  test(label, async t => {
    const requested = [];
    t.mock.method(globalThis, 'fetch', async (url, options) => {
      requested.push(url);
      assert.deepEqual(options.headers, headers);
      assert.equal(options.credentials, 'omit');
      return new Response('source ' + url);
    });
    const sources = await fetchSdkClientSources({ componentSource, sdkClientUrls, headers });
    assert.deepEqual(requested.sort(), modules.map(key => sdkClientUrls[key]).sort());
    for (const [name,url] of Object.entries(sdkClientUrls)) {
      assert.equal(sources[name], modules.includes(name) ? 'source ' + url : '');
    }
  });
}
