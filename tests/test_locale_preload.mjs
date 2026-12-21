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

test('only signed-in workspace paths get fixed module hints, even with hostile URLs', () => {
  const script = localeScript({
    'src/locales/generated/en.ts': { file: 'assets/en-12345678.js' },
    'src/modules/app/components/DefaultLayout.tsx': { file: 'assets/base.js' },
    'src/modules/app/components/MainAppLayoutWithSidePanel.tsx': { file: 'assets/main.js' },
    'src/pages/page-layout/StandalonePageLayoutPage.tsx': { file: 'assets/page.js' },
    'src/pages/object-record/RecordIndexPage.tsx': { file: 'assets/list.js' },
    'src/pages/object-record/RecordShowPage.tsx': { file: 'assets/record.js' },
    'src/pages/mobile-home/MobileHomePage.tsx': { file: '//external.invalid/mobile.js' },
  });
  const hints = (pathname, session = 'true', saveData = false) => {
    const links = [];
    runInNewContext(script, {
      URLSearchParams, location: { pathname, search: '?locale=//invalid' },
      navigator: { language: 'en', connection: { saveData } },
      localStorage: { getItem(key) { return key === 'isCookieAuthActiveState' ? session : null; } },
      document: { createElement: () => ({}), head: { appendChild: el => links.push(el.href) } },
    });
    assert.equal(links.shift(), '/assets/en-12345678.js');
    return links;
  };
  const layouts = ['/assets/base.js', '/assets/main.js'];
  assert.deepEqual(hints('/'), layouts);
  assert.deepEqual(hints('/page/id'), [...layouts, '/assets/page.js']);
  assert.deepEqual(hints('/objects/people'), [...layouts, '/assets/list.js']);
  assert.deepEqual(hints('/object/person/id'), [...layouts, '/assets/record.js']);
  assert.deepEqual(hints('/object/person/id', 'true', true), []);
  for (const path of ['/welcome', '/home', '/page/a/b', '//external.invalid', '/settings']) {
    assert.deepEqual(hints(path), []);
  }
  for (const session of ['false', null, '1']) assert.deepEqual(hints('/page/id', session), []);
});
