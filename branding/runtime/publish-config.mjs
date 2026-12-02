import { constants } from 'node:fs';
import { lstat, mkdir, open, rename, rm } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import {
  normalizeBrandingHostname,
  parseBrandingDocument,
} from './WorkspaceBrandingConfig.ts';

const ROOT = '/config';
const MAX_BYTES = 16 * 1024;
const [scope, action] = process.argv.slice(2);
if (!scope || process.argv.length > 4 || (action && action !== '--remove')) {
  throw new Error('Usage: publish-config.mjs defaults|hostname [--remove]');
}
const hostname = scope === 'defaults' ? null : normalizeBrandingHostname(scope);
if (scope !== 'defaults' && !hostname) throw new Error('Invalid hostname');

const ensureDirectory = async (dir) => {
  await mkdir(dir, { recursive: true, mode: 0o755 });
  const stat = await lstat(dir);
  if (!stat.isDirectory() || stat.isSymbolicLink()) throw new Error('Unsafe config directory');
};

await ensureDirectory(ROOT);
const dir = hostname ? join(ROOT, 'workspaces') : ROOT;
await ensureDirectory(dir);
const target = join(dir, hostname ? hostname + '.json' : 'defaults.json');

if (action === '--remove') {
  await rm(target, { force: true });
  console.log('Removed public branding document:', scope);
} else {
  let size = 0;
  const chunks = [];
  for await (const chunk of process.stdin) {
    size += chunk.length;
    if (size > MAX_BYTES) throw new Error('Branding document exceeds 16 KiB');
    chunks.push(chunk);
  }
  const input = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks)));
  const parsed = parseBrandingDocument(input);
  if (parsed === null) throw new Error('Invalid public branding configuration');
  const output = JSON.stringify({ schemaVersion: 1, ...parsed }, null, 2) + '\n';
  const tmp = join(dir, '.jff-' + randomUUID() + '.tmp');
  let file;
  try {
    file = await open(tmp, constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | constants.O_NOFOLLOW, 0o644);
    await file.writeFile(output, 'utf8');
    await file.sync();
    await file.close();
    file = undefined;
    await rename(tmp, target);
  } finally {
    await file?.close();
    await rm(tmp, { force: true });
  }
  console.log('Published public branding document:', scope);
}
