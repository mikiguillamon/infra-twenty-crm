import { constants } from 'node:fs';
import { mkdir, lstat, open, rename, rm } from 'node:fs/promises';
import { createHash, randomUUID } from 'node:crypto';
import { join } from 'node:path';
import {
  normalizeBrandingHostname,
  parseBrandingDocument,
  resolveWorkspaceBranding,
} from './WorkspaceBrandingConfig';
import { sanitizeBrandingPng, MAX_BRANDING_PNG_BYTES } from './sanitizeBrandingPng';

const MAX_BYTES = 16 * 1024;
const MAX_RECORD_BYTES = MAX_BYTES + Math.ceil(MAX_BRANDING_PNG_BYTES / 3) * 4 + 1024;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const MANAGED_BRANDING_PREFIX = '/jff-branding-managed';
const LEGACY_ROOT = '/app/packages/twenty-server/dist/front/jff-branding';

type RecordData = { document: string; png: string | null };
const imagePath = (id: string, png: Buffer) =>
  MANAGED_BRANDING_PREFIX + '/' + id.toLowerCase() + '.' +
  createHash('sha256').update(png).digest('hex') + '.png';

const readBounded = async (target: string, limit: number): Promise<string | null> => {
  let file;
  try {
    file = await open(target, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
    const stat = await file.stat();
    if (!stat.isFile() || stat.size > limit) throw new Error('Invalid branding file');
    const buffer = Buffer.alloc(stat.size + 1);
    let offset = 0;
    while (offset < buffer.length) {
      const { bytesRead } = await file.read(buffer, offset, buffer.length - offset, offset);
      if (bytesRead === 0) break;
      offset += bytesRead;
    }
    if (offset !== stat.size) throw new Error('Branding file changed while reading');
    return new TextDecoder('utf-8', { fatal: true }).decode(buffer.subarray(0, offset));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw error;
  } finally {
    await file?.close();
  }
};

const legacyDocument = async (target: string): Promise<unknown> => {
  try {
    const raw = await readBounded(target, MAX_BYTES);
    return raw === null ? null : JSON.parse(raw);
  } catch {
    return null;
  }
};

const navigationIds = (ids: unknown): string[] => {
  if (!Array.isArray(ids) || ids.length > 1000 ||
      !ids.every(id => typeof id === 'string' && UUID.test(id))) {
    throw new Error('Invalid menu item identifiers');
  }
  return ids.map(id => id.toLowerCase());
};

export class WorkspaceBrandingStore {
  // The deployment has one web process. Serialize admin edits per workspace
  // and apply only the changed IDs, preserving concurrent edits to other rows.
  private readonly visibilityWrites = new Map<string, Promise<string[]>>();

  constructor(private readonly root: string, private readonly legacyRoot = LEGACY_ROOT) {}

  private path(workspaceId: string): string {
    if (!UUID.test(workspaceId)) throw new Error('Invalid workspace identifier');
    return join(this.root, workspaceId.toLowerCase() + '.json');
  }

  private async ensureRoot(): Promise<void> {
    await mkdir(this.root, { recursive: true, mode: 0o700 });
    const stat = await lstat(this.root);
    if (!stat.isDirectory() || stat.isSymbolicLink()) throw new Error('Unsafe branding directory');
  }

  private async readRecord(workspaceId: string): Promise<RecordData | null> {
    const target = this.path(workspaceId);
    await this.ensureRoot();
    const raw = await readBounded(target, MAX_RECORD_BYTES);
    if (raw === null) return null;
    const record = JSON.parse(raw) as RecordData;
    if (typeof record.document !== 'string' || Buffer.byteLength(record.document) > MAX_BYTES ||
        (record.png !== null && typeof record.png !== 'string')) throw new Error('Invalid branding record');
    const parsed = parseBrandingDocument(JSON.parse(record.document));
    if (parsed === null) throw new Error('Invalid branding document');
    if (record.png !== null) {
      const png = Buffer.from(record.png, 'base64');
      if (png.length > MAX_BRANDING_PNG_BYTES || png.toString('base64') !== record.png ||
          parsed.backgroundImage !== imagePath(workspaceId, png)) throw new Error('Invalid branding image');
    } else if (parsed.backgroundImage?.startsWith(MANAGED_BRANDING_PREFIX + '/')) {
      throw new Error('Missing branding image');
    }
    return { document: JSON.stringify({ schemaVersion: 1, ...parsed }), png: record.png };
  }

  async read(workspaceId: string): Promise<string | null> {
    return (await this.readRecord(workspaceId))?.document ?? null;
  }

  async readImage(workspaceId: string, hash: string): Promise<Buffer | null> {
    if (!/^[0-9a-f]{64}$/.test(hash)) return null;
    const record = await this.readRecord(workspaceId);
    if (!record?.png) return null;
    const png = Buffer.from(record.png, 'base64');
    if (imagePath(workspaceId, png) !== MANAGED_BRANDING_PREFIX + '/' + workspaceId.toLowerCase() + '.' + hash + '.png') return null;
    return png;
  }

  async effective(workspaceId: string, origins: readonly (string | undefined)[]): Promise<string> {
    const managed = await this.read(workspaceId);
    const defaults = await legacyDocument(join(this.legacyRoot, 'defaults.json'));
    let override: unknown = managed === null ? null : JSON.parse(managed);
    if (managed === null) {
      for (const origin of origins) {
        if (!origin) continue;
        let hostname: string | null;
        try { hostname = normalizeBrandingHostname(new URL(origin).hostname); } catch { continue; }
        if (!hostname) continue;
        const candidate = await legacyDocument(join(this.legacyRoot, 'workspaces', hostname + '.json'));
        if (parseBrandingDocument(candidate) !== null) { override = candidate; break; }
      }
    }
    return JSON.stringify({ schemaVersion: 1, ...resolveWorkspaceBranding(defaults, override) });
  }

  async write(workspaceId: string, document: string, encodedPng?: string | null): Promise<string> {
    const target = this.path(workspaceId);
    if (Buffer.byteLength(document, 'utf8') > MAX_BYTES) throw new Error('Branding document too large');
    const parsed = parseBrandingDocument(JSON.parse(document));
    if (parsed === null) throw new Error('Invalid branding document');
    let png: string | null = null;
    if (encodedPng != null) {
      const sanitized = sanitizeBrandingPng(encodedPng);
      parsed.backgroundImage = imagePath(workspaceId, sanitized);
      png = sanitized.toString('base64');
    } else if (parsed.backgroundImage?.startsWith(MANAGED_BRANDING_PREFIX + '/')) {
      const previous = await this.readRecord(workspaceId);
      if (!previous?.png || parseBrandingDocument(JSON.parse(previous.document))?.backgroundImage !== parsed.backgroundImage) {
        throw new Error('Branding image does not belong to this workspace');
      }
      png = previous.png;
    }
    const output = JSON.stringify({ schemaVersion: 1, ...parsed });
    const record = JSON.stringify({ document: output, png });
    if (Buffer.byteLength(record, 'utf8') > MAX_RECORD_BYTES) throw new Error('Branding record too large');
    await this.writeAtomic(target, record);
    return output;
  }

  private async writeAtomic(target: string, record: string): Promise<void> {
    await this.ensureRoot();
    const temporary = join(this.root, '.jff-' + randomUUID() + '.tmp');
    const file = await open(temporary, constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | constants.O_NOFOLLOW, 0o600);
    try {
      try {
        await file.writeFile(record, 'utf8');
        await file.sync();
      } finally {
        await file.close();
      }
      await rename(temporary, target);
    } finally {
      await rm(temporary, { force: true });
    }
  }

  async readNavigationVisibility(workspaceId: string): Promise<string[]> {
    const target = this.path(workspaceId) + '.visibility';
    await this.ensureRoot();
    const raw = await readBounded(target, 48 * 1024);
    return raw === null ? [] : navigationIds(JSON.parse(raw));
  }

  async updateNavigationVisibility(workspaceId: string, restrict: string[], release: string[]): Promise<string[]> {
    const target = this.path(workspaceId) + '.visibility';
    const add = navigationIds(restrict);
    const remove = navigationIds(release);
    const update = async () => {
      const ids = new Set(await this.readNavigationVisibility(workspaceId));
      for (const id of remove) ids.delete(id);
      for (const id of add) ids.add(id);
      const result = navigationIds([...ids]);
      await this.writeAtomic(target, JSON.stringify(result));
      return result;
    };
    const previous = this.visibilityWrites.get(target);
    const pending = previous ? previous.then(update, update) : update();
    this.visibilityWrites.set(target, pending);
    try {
      return await pending;
    } finally {
      if (this.visibilityWrites.get(target) === pending) this.visibilityWrites.delete(target);
    }
  }

  async reset(workspaceId: string): Promise<string> {
    return this.write(workspaceId, '{"schemaVersion":1}');
  }
}

export const workspaceBrandingStore = new WorkspaceBrandingStore(
  '/app/packages/twenty-server/.local-storage/jff-branding-managed',
);
