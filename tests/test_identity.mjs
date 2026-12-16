import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
const { isIdentityPath, renderIdentity, serveIdentity } = require(
  process.env.IDENTITY_MODULE ?? '/app/packages/twenty-server/dist/jff-http/identity.cjs',
);
const { SendInviteLinkEmail, renderEmail, getInvitationTitle } = require(
  process.env.MAIL_MODULE ?? '/app/packages/twenty-emails',
);
const translations = JSON.parse(readFileSync(new URL('../branding/emails/invitations.json', import.meta.url)));
const tenant = { id: 'alpha', displayName: 'A & B', logoFileId: 'one' };
const template = '<html><head><title>CRM</title></head></html>';

test('initial HTML uses only the workspace name and public versioned images', () => {
  const html = renderIdentity(template, tenant, 'https://a.example');
  assert.match(html, /<title>A &amp; B<\/title>/);
  assert.match(html, /rel="icon".*workspace-icon-48.png\?v=one/);
  assert.match(html, /apple-touch-icon.*workspace-icon-180.png\?v=one/);
  for (const tag of ['og:image', 'twitter:image']) {
    assert.ok(html.includes('"' + tag + '" content="https://a.example/workspace-icon-512.png?v=one"'));
  }
  const malicious = renderIdentity(template, { displayName: '$&"><script>1</script>' }, 'https://b.example');
  assert.doesNotMatch(malicious, /<script>|a\.example|Twenty/);
  assert.ok(malicious.includes('$&amp;&quot;&gt;&lt;script&gt;'));
  const root = renderIdentity(template, undefined, 'https://example.org');
  assert.match(root, /<title>CRM<\/title>/);
  assert.doesNotMatch(root, /Twenty|a\.example|one/);
});

async function request(path, workspace, readLogo) {
  const response = {
    type(value) { this.contentType = value; return this; },
    send(value) { this.body = value; },
  };
  await serveIdentity(response, path, workspace, readLogo);
  return response;
}

test('legacy paths, PWA sizes, logo rotation, failed reads and tenant isolation', async () => {
  for (const path of ['/favicon.ico', '/apple-touch-icon.png', '/images/icons/android/android-launchericon-48-48.png',
    '/images/icons/ios/192.png', '/images/icons/windows11/SmallTile.scale-125.png', '/images/integrations/twenty-logo.svg']) {
    assert.equal(isIdentityPath(path), true, path);
  }
  for (const path of ['/home', '/graphql', '/assets/index.js', '/workspace-icon-6000.png']) {
    assert.equal(isIdentityPath(path), false, path);
  }
  const manifest = JSON.parse((await request('/manifest.json', tenant)).body);
  assert.equal(manifest.name, 'A & B');
  assert.equal(manifest.start_url, '/');
  const reads = [];
  const load = async (id, file) => {
    reads.push([id, file]);
    const fill = id === 'beta' ? 'green' : file === 'one' ? 'red' : 'blue';
    return Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="100" height="60"><rect width="100" height="60" fill="' + fill + '"/></svg>');
  };
  for (const item of manifest.icons) {
    const { body, contentType } = await request(item.src.split('?')[0], tenant, load);
    assert.equal(contentType, 'image/png');
    assert.equal(body.readUInt32BE(16) + 'x' + body.readUInt32BE(20), item.sizes);
  }
  const favicon = async (workspace, reader = load) => (await request('/favicon.ico', workspace, reader)).body;
  const [a, b] = await Promise.all([favicon(tenant), favicon(tenant)]);
  assert.deepEqual(a, b);
  assert.equal(a.readUInt32BE(16), 48);
  assert.equal(reads.length, 3);
  assert.notDeepEqual(await favicon({ ...tenant, id: 'beta' }), a);
  const updated = { ...tenant, logoFileId: 'two' };
  const neutral = await favicon(undefined);
  assert.deepEqual(await favicon(updated, async () => { throw Error('missing'); }), neutral);
  const changed = await favicon(updated);
  assert.notDeepEqual(changed, neutral);
  assert.notDeepEqual(changed, a);
  assert.deepEqual(reads.slice(-2), [['beta', 'one'], ['alpha', 'two']]);
});

const props = {
  link: 'https://a.example/invite/abc?inviteToken=example&email=user%40example.org',
  workspace: { name: 'Cercle Sabadellès', logo: 'https://a.example/logo.png' },
  sender: { email: 'miki@example.org', firstName: 'Miki', lastName: 'G' },
  serverUrl: 'https://a.example',
};

test('localized subject, heading, card and plain text for every invitation language', async () => {
  for (const [locale, [title, body]] of Object.entries(translations)) {
    const message = SendInviteLinkEmail({ ...props, locale });
    const html = await renderEmail(message);
    const text = await renderEmail(message, { plainText: true });
    const expected = title.replace('{workspaceName}', props.workspace.name);
    assert.equal(getInvitationTitle(locale, props.workspace.name), expected, locale);
    assert.ok(html.includes('<title>' + expected + '</title>'), locale);
    assert.ok(html.includes('>' + expected + '</h1>'), locale);
    assert.ok(text.includes(body.replace('{sender}', 'Miki (miki@example.org)').replace('{workspace}', props.workspace.name)), locale);
    assert.equal(html.match(/<img /g)?.length, 1, locale);
    assert.ok(html.includes(props.workspace.logo), locale);
    assert.ok(html.includes(props.link.replace('&', '&amp;')), locale);
    assert.ok(text.trim().endsWith(props.link), locale);
    assert.doesNotMatch(html + text, /twenty|github|\{workspaceName\}|\{senderEmail\}/i, locale);
  }
});

test('missing logo and special characters never introduce a product logo or HTML', async () => {
  const name = 'R&D <script>test</script>';
  const html = await renderEmail(SendInviteLinkEmail({ ...props, locale: 'es-ES', workspace: { name } }));
  assert.doesNotMatch(html, /<img |<script>|twenty/i);
  assert.ok(html.includes('R&amp;D &lt;script&gt;test&lt;/script&gt;'));
  assert.ok(html.includes('Aceptar invitación'));
  assert.equal(getInvitationTitle('es-ES', 'A\r\nB'), 'Únete al workspace de A B');
});

test('other account emails have no default product logo or footer', async () => {
  const mail = require(process.env.MAIL_MODULE ?? '/app/packages/twenty-emails');
  for (const locale of ['es-ES', 'ca-ES', 'en']) {
    assert.doesNotMatch(mail.getVerificationTitle(locale), /twenty/i);
    for (const component of [
      mail.SendEmailVerificationLinkEmail, mail.SendApprovedAccessDomainValidation,
      mail.PasswordResetLinkEmail, mail.PasswordUpdateNotifyEmail,
      mail.CleanSuspendedWorkspaceEmail, mail.BillingTrialConvertingEmail,
    ]) {
      const element = component({ ...component.PreviewProps, ...props, locale, workspace: { name: 'Acme' } });
      const html = await renderEmail(element);
      assert.doesNotMatch(html, /twenty|github|<img /i, component.name + ' ' + locale);
    }
  }
});
