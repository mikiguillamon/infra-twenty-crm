import { constants } from 'node:fs';
import { mkdir, lstat, open, rename, rm } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { parseBrandingDocument } from './WorkspaceBrandingConfig';

const MAX_BYTES = 16 * 1024;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export class WorkspaceBrandingStore {
  constructor(private readonly root: string) {}

  private path(workspaceId: string): string {
    if (!UUID.test(workspaceId)) throw new Error('Invalid workspace identifier');
    return join(this.root, workspaceId.toLowerCase() + '.json');
  }

  private async ensureRoot(): Promise<void> {
    await mkdir(this.root, { recursive: true, mode: 0o755 });
    const stat = await lstat(this.root);
    if (!stat.isDirectory() || stat.isSymbolicLink()) throw new Error('Unsafe branding directory');
  }

  async read(workspaceId: string): Promise<string | null> {
    const target = this.path(workspaceId);
    await this.ensureRoot();
    let file;
    try {
      file = await open(target, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
      const stat = await file.stat();
      if (!stat.isFile() || stat.size > MAX_BYTES) throw new Error('Invalid branding file');
      const buffer = Buffer.alloc(MAX_BYTES + 1);
      const { bytesRead } = await file.read(buffer, 0, buffer.length, 0);
      if (bytesRead > MAX_BYTES) throw new Error('Branding document too large');
      const parsed = parseBrandingDocument(JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(buffer.subarray(0, bytesRead))));
      if (parsed === null) throw new Error('Invalid branding document');
      return JSON.stringify({ schemaVersion: 1, ...parsed });
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
      throw error;
    } finally {
      await file?.close();
    }
  }

  async write(workspaceId: string, document: string): Promise<string> {
    const target = this.path(workspaceId);
    if (Buffer.byteLength(document, 'utf8') > MAX_BYTES) throw new Error('Branding document too large');
    const parsed = parseBrandingDocument(JSON.parse(document));
    if (parsed === null) throw new Error('Invalid branding document');
    const output = JSON.stringify({ schemaVersion: 1, ...parsed });
    await this.ensureRoot();
    const temporary = join(this.root, '.jff-' + randomUUID() + '.tmp');
    const file = await open(temporary, constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | constants.O_NOFOLLOW, 0o644);
    try {
      try {
        await file.writeFile(output, 'utf8');
        await file.sync();
      } finally {
        await file.close();
      }
      await rename(temporary, target);
    } finally {
      await rm(temporary, { force: true });
    }
    return output;
  }

  async reset(workspaceId: string): Promise<string> {
    // An empty managed document intentionally supersedes old hostname overrides.
    return this.write(workspaceId, '{"schemaVersion":1}');
  }
}
