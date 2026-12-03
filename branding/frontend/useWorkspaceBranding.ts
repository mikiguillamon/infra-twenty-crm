import { useEffect, useState } from 'react';
import {
  DEFAULT_WORKSPACE_BRANDING,
  getWorkspaceBrandingLoadState,
  type ResolvedWorkspaceBranding,
  type WorkspaceBrandingLoadState,
  normalizeBrandingHostname,
  resolveWorkspaceBranding,
  parseBrandingDocument,
  type WorkspaceBrandingConfig,
} from '@/auth/sign-in-up/components/WorkspaceBrandingConfig';

const MAX_CONFIG_BYTES = 16 * 1024;
const CONFIG_ROOT = '/jff-branding';

const readConfig = async (path: string, signal: AbortSignal): Promise<unknown> => {
  try {
    const response = await fetch(path, {
      method: 'GET',
      credentials: 'omit',
      cache: 'no-store',
      redirect: 'error',
      referrerPolicy: 'no-referrer',
      signal,
      headers: { Accept: 'application/json' },
    });
    if (!response.ok || !response.headers.get('content-type')?.toLowerCase().includes('application/json')) {
      await response.body?.cancel();
      return null;
    }
    const reader = response.body?.getReader();
    if (!reader) return null;
    const decoder = new TextDecoder('utf-8', { fatal: true });
    let text = '';
    let bytes = 0;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        bytes += value.byteLength;
        if (bytes > MAX_CONFIG_BYTES) {
          await reader.cancel();
          return null;
        }
        text += decoder.decode(value, { stream: true });
      }
      text += decoder.decode();
      return JSON.parse(text);
    } finally {
      reader.releaseLock();
    }
  } catch {
    return null;
  }
};

// Twenty must have already resolved the workspace. A missing, invalid,
// unavailable or slow branding file must never block the native login.
export const useWorkspaceBrandingState = (enabled: boolean, workspaceId?: string): WorkspaceBrandingLoadState => {
  const hostname = normalizeBrandingHostname(window.location.hostname);
  const id = workspaceId && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(workspaceId) ? workspaceId.toLowerCase() : null;
  const [resolved, setResolved] = useState<ResolvedWorkspaceBranding | null>(null);

  useEffect(() => {
    if (!enabled || !hostname) {
      setResolved(null);
      return;
    }
    const controller = new AbortController();
    let current = true;
    const timer = window.setTimeout(() => controller.abort(), 2000);
    void Promise.all([
      readConfig(CONFIG_ROOT + '/defaults.json', controller.signal),
      readConfig(CONFIG_ROOT + '/workspaces/' + hostname + '.json', controller.signal),
      id ? readConfig('/jff-branding-managed/' + id + '.json', controller.signal) : Promise.resolve(null),
    ]).then(([defaults, workspace, managed]) => {
      if (current) setResolved({ hostname, id, config: resolveWorkspaceBranding(defaults, parseBrandingDocument(managed) !== null ? managed : workspace) });
    }).catch(() => {
      if (current) setResolved({ hostname, id, config: DEFAULT_WORKSPACE_BRANDING });
    }).finally(() => window.clearTimeout(timer));
    return () => {
      current = false;
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [enabled, hostname, id]);

  return getWorkspaceBrandingLoadState(enabled, hostname, id, resolved);
};

// Login keeps its existing non-blocking behaviour. Only the mobile home
// needs to defer choosing between two incompatible navigation layouts.
export const useWorkspaceBranding = (enabled: boolean, workspaceId?: string): WorkspaceBrandingConfig =>
  useWorkspaceBrandingState(enabled, workspaceId).config;
