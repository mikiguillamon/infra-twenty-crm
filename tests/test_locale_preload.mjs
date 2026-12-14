import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runInNewContext } from 'node:vm';
import { createRequire } from 'node:module';

const { localeScript } = createRequire(import.meta.url)('../branding/http/locale.cjs');

test('preloads one built locale, honoring URL, storage and navigator in order', () => {
  const script = localeScript({
    'src/locales/generated/en.ts': { file: 'assets/en-12345678.js' },
    'src/locales/generated/es-ES.ts': { file: 'assets/es-ES-12345678.js' },
    'src/locales/generated/ca-ES.ts': { file: 'assets/ca-ES-12345678.js' },
    'other.ts': { file: 'assets/other-12345678.js' },
  });
  const simulate = (search, stored, language) => {
    const links = [];
    runInNewContext(script, {
      URLSearchParams, location: { search }, navigator: { language },
      localStorage: { getItem() { if (stored === false) throw Error(); return stored; } },
      document: { createElement: () => ({}), head: { appendChild: el => links.push(el) } },
    });
    assert.equal(links.length, 1);
    assert.equal(links[0].rel, 'modulepreload');
    return links[0].href;
  };
  assert.equal(simulate('?locale=ca', 'en', 'es'), '/assets/ca-ES-12345678.js');
  assert.equal(simulate('', 'es-ES', 'en-US'), '/assets/es-ES-12345678.js');
  assert.equal(simulate('', false, 'es-MX'), '/assets/es-ES-12345678.js');
  assert.equal(simulate('?locale=//other', 'es', 'ca'), '/assets/en-12345678.js');
});
