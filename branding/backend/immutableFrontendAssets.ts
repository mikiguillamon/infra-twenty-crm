import express, { type Request, type Response, type NextFunction } from 'express';
import { join } from 'node:path';

// Only content-addressed public build assets. Never HTML, uploads, branding
// documents, API data or source maps. Unmatched requests retain native routing.
export const isImmutableFrontendAsset = (path: string): boolean =>
  /^\/[A-Za-z0-9_][A-Za-z0-9_.-]*-[A-Za-z0-9_-]{8,}\.(?:js|css|woff2?|ttf|otf|png|jpe?g|webp|avif|gif|svg|ico|wasm)$/.test(path);

export const createImmutableFrontendAssets = (root: string) => {
  const serve = express.static(join(root, 'assets'), {
    index: false,
    redirect: false,
    dotfiles: 'deny',
    fallthrough: true,
    maxAge: '1y',
    immutable: true,
    setHeaders: (response) => {
      response.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      response.setHeader('X-Content-Type-Options', 'nosniff');
    },
  });
  return (req: Request, res: Response, next: NextFunction) => {
    if ((req.method !== 'GET' && req.method !== 'HEAD') ||
        !isImmutableFrontendAsset(req.path)) {
      next();
      return;
    }
    serve(req, res, next);
  };
};
