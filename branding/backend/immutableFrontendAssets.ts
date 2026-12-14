import express, { type Request, type Response, type NextFunction } from 'express';
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

// Only content-addressed public build assets. Never HTML, uploads, branding
// documents, API data or source maps. Unmatched requests retain native routing.
export const isImmutableFrontendAsset = (path: string): boolean =>
  /^\/[A-Za-z0-9_][A-Za-z0-9_.-]*-[A-Za-z0-9_-]{8,}\.(?:js|css|woff2?|ttf|otf|png|jpe?g|webp|avif|gif|svg|ico|wasm)$/.test(path);

export const createImmutableFrontendAssets = (root: string) => {
  const serve = (dir: string, encoding?: string) => express.static(dir, {
    index: false,
    redirect: false,
    dotfiles: 'deny',
    fallthrough: true,
    maxAge: '1y',
    immutable: true,
    setHeaders: (response) => {
      if (encoding) response.setHeader('Content-Encoding', encoding);
      response.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      response.setHeader('X-Content-Type-Options', 'nosniff');
    },
  });
  const identity = serve(join(root, 'assets'));
  const variants = ['br', 'gzip'].map(encoding => {
    const dir = join(root, '..', 'jff-encoded', encoding);
    const files = new Set(existsSync(dir) ? readdirSync(dir).map(name => '/' + name) : []);
    return { encoding, files, send: serve(dir, encoding) };
  });
  return (req: Request, res: Response, next: NextFunction) => {
    if ((req.method !== 'GET' && req.method !== 'HEAD') ||
        !isImmutableFrontendAsset(req.path)) {
      next();
      return;
    }
    const available = variants.filter(variant => variant.files.has(req.path));
    if (available.length) {
      res.vary('Accept-Encoding');
      if (!req.headers.range && req.headers['accept-encoding']) {
        // Express breaks ties by client order (Chrome lists gzip first).
        // Prefer Brotli for unweighted offers, honor explicit q values.
        const offers = req.headers['accept-encoding'];
        const preferred = !offers.includes(';') && offers.split(',').some(s => s.trim() === 'br')
          && available.some(v => v.encoding === 'br')
          ? 'br' : req.acceptsEncodings(...available.map(v => v.encoding), 'identity');
        const selected = available.find(v => v.encoding === preferred);
        if (selected) {
          selected.send(req, res, error => error ? next(error) : identity(req, res, next));
          return;
        }
      }
    }
    identity(req, res, next);
  };
};
