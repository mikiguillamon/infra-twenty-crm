import { useEffect, useState } from 'react';
import {
  DEFAULT_WORKSPACE_BRANDING,
  getWorkspaceBrandingLoadState,
  mobileNavigationSnapshot,
  normalizeBrandingHostname,
  normalizeBrandingWorkspaceId,
  parseBrandingDocument,
  resolveWorkspaceBranding,
  type ResolvedWorkspaceBranding,
  type WorkspaceBrandingConfig,
} from '@/auth/sign-in-up/components/WorkspaceBrandingConfig';
import {
  readBrandingDocument, UNAVAILABLE, type BrandingSurface,
} from '@/auth/sign-in-up/components/readBrandingDocument';

const CONFIG_ROOT = '/jff-branding';
const navigationKey = (id: string) => 'jff:mobile-navigation:v1:' + id.toLowerCase();

// Scoped by browser tab, origin and workspace. Never persist login copy,
// workspace data, navigation items or permissions. Revalidate on every mount.
export const rememberMobileNavigation = (id: string, config: WorkspaceBrandingConfig) => {
  try {
    window.sessionStorage.setItem(navigationKey(id), JSON.stringify(mobileNavigationSnapshot(config)));
  } catch { /* Storage can be disabled. */ }
};

const previousNavigation = (id: string): WorkspaceBrandingConfig | null => {
  try {
    const raw = window.sessionStorage.getItem(navigationKey(id));
    const saved = raw && parseBrandingDocument(JSON.parse(raw));
    if (saved && saved.mobileNavigation) {
      return resolveWorkspaceBranding(null, mobileNavigationSnapshot({ ...DEFAULT_WORKSPACE_BRANDING, ...saved }));
    }
  } catch { /* A missing or corrupt entry cannot block native navigation. */ }
  return null;
};

const loadBranding = async (
  hostname: string, id: string | null, signal: AbortSignal, surface: BrandingSurface,
) => {
  // Retries and both legacy files share one budget across the entire page.
  const deadline = Date.now() + (surface === 'navigation' ? 5000 : 2000);
  const read = (path: string) => readBrandingDocument(path, signal, surface, deadline);
  const managed = id ? read('/jff-branding-managed/' + id + '.json') : null;
  const defaultsPath = CONFIG_ROOT + '/defaults.json';
  const workspacePath = CONFIG_ROOT + '/workspaces/' + hostname + '.json';

  if (surface === 'login') {
    // Keep legacy reads parallel, but a slow hostname file cannot override a managed document.
    const workspace = read(workspacePath);
    const [defaults, document] = await Promise.all([read(defaultsPath), managed]);
    return resolveWorkspaceBranding(defaults, parseBrandingDocument(document) ? document : await workspace);
  }

  // The settings editor publishes all four navigation fields together.
  // Don't wait for two optional legacy files when this document is complete.
  const document = await managed;
  if (document === UNAVAILABLE || signal.aborted) return null;
  const published = parseBrandingDocument(document);
  if (published?.mobileNavigation === 'list' || (published?.mobileNavigation === 'cards'
      && published.mobileCardSize && published.mobileCardStyle && published.mobileColumns)) {
    return resolveWorkspaceBranding(null, document);
  }

  // A managed reset is a valid empty override and must bypass the hostname.
  const [defaults, override] = await Promise.all([
    read(defaultsPath), published ? document : read(workspacePath),
  ]);
  if (override === UNAVAILABLE || (defaults === UNAVAILABLE && !parseBrandingDocument(override)?.mobileNavigation)) {
    return null;
  }
  return resolveWorkspaceBranding(defaults, override);
};

export const useWorkspaceBrandingState = (
  enabled: boolean, workspaceId?: string, surface: BrandingSurface = 'navigation',
) => {
  const hostname = normalizeBrandingHostname(window.location.hostname);
  const id = normalizeBrandingWorkspaceId(workspaceId);
  const [resolved, setResolved] = useState<ResolvedWorkspaceBranding | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!enabled || !hostname || (surface === 'navigation' && !id)) {
      setResolved(null);
      return;
    }
    const controller = new AbortController();
    const { signal } = controller;
    const retry = () => setAttempt(n => n + 1);
    const previous = id && surface === 'navigation' ? previousNavigation(id) : null;
    // On slow reloads the last confirmed cards remain usable. A cached list
    // must never appear while a fresh cards configuration could still arrive.
    const fallback = previous?.mobileNavigation === 'cards'
      ? window.setTimeout(() => setResolved({ hostname, id, config: previous }), 150)
      : undefined;
    void loadBranding(hostname, id, signal, surface).catch(() => null).then(config => {
      window.clearTimeout(fallback);
      if (signal.aborted) return;
      if (id && surface === 'navigation') {
        if (config) rememberMobileNavigation(id, config);
        else window.addEventListener('online', retry, { once: true });
      }
      setResolved({
        hostname, id, config: config ?? previous ?? DEFAULT_WORKSPACE_BRANDING,
        unavailable: !config && !previous,
      });
    });
    return () => {
      window.clearTimeout(fallback);
      controller.abort();
      window.removeEventListener('online', retry);
    };
  }, [enabled, hostname, id, surface, attempt]);

  const state = getWorkspaceBrandingLoadState(enabled, hostname, id, resolved);
  return {
    ...state,
    retry: () => { setResolved(null); setAttempt(n => n + 1); },
    openList: () => setResolved(current => current?.unavailable
      ? { ...current, unavailable: false } : current),
  };
};

// Login always renders immediately and retains its two-second request limit.
export const useWorkspaceBranding = (enabled: boolean, workspaceId?: string): WorkspaceBrandingConfig =>
  useWorkspaceBrandingState(enabled, workspaceId, 'login').config;
