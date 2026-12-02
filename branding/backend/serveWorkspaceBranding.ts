import { type Request, type Response } from 'express';
import { workspaceBrandingStore } from './WorkspaceBrandingStore';

const UUID_PATTERN = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const DOCUMENT = new RegExp('^/(' + UUID_PATTERN + ')\\.json$');
const IMAGE = new RegExp('^/(' + UUID_PATTERN + ')\\.([0-9a-f]{64})\\.png$');
let inFlight = 0;

// The only public data served here is deliberately published branding.
// Never expose the storage directory through a generic static-file handler.
export const serveWorkspaceBranding = async (request: Request, response: Response): Promise<void> => {
  response.setHeader('X-Content-Type-Options', 'nosniff');
  response.setHeader('Cache-Control', 'no-store');
  response.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    response.setHeader('Allow', 'GET, HEAD');
    response.status(405).end();
    return;
  }
  const doc = DOCUMENT.exec(request.path);
  const image = IMAGE.exec(request.path);
  if (!doc && !image) { response.status(404).end(); return; }
  if (inFlight >= 24) { response.status(503).end(); return; }
  inFlight++;
  try {
    if (doc) {
      const data = await workspaceBrandingStore.read(doc[1]!);
      if (data === null) { response.status(404).end(); return; }
      response.type('application/json').send(data);
      return;
    }
    const data = await workspaceBrandingStore.readImage(image![1]!, image![2]!);
    if (data === null) { response.status(404).end(); return; }
    response.type('image/png').send(data);
  } catch {
    // Preserve native login on corrupt, missing or unavailable config storage.
    response.status(404).end();
  } finally { inFlight--; }
};
