export type WorkspaceBrandingConfig = {
  mobileNavigation: 'list' | 'cards';
  mobileColumns: 2 | 3;
  mobileCardSize: 'small' | 'medium' | 'large';
  mobileCardStyle: 'neutral' | 'soft' | 'colored';
  enabled: boolean;
  layout: 'minimal' | 'split' | 'cover' | 'corporate';
  theme: 'system' | 'light' | 'dark';
  logoWidth: number;
  logoHeight: number;
  showWorkspaceLogo: boolean;
  accentColor: string | null;
  title: string | null;
  subtitle: string | null;
  panelTitle: string | null;
  panelSubtitle: string | null;
  backgroundImage: string | null;
};

export const DEFAULT_WORKSPACE_BRANDING: Readonly<WorkspaceBrandingConfig> = Object.freeze({
  mobileNavigation: 'list',
  mobileColumns: 2,
  mobileCardSize: 'large',
  mobileCardStyle: 'soft',
  enabled: true,
  layout: 'minimal',
  theme: 'system',
  logoWidth: 180,
  logoHeight: 96,
  showWorkspaceLogo: true,
  accentColor: null,
  title: null,
  subtitle: null,
  panelTitle: null,
  panelSubtitle: null,
  backgroundImage: null,
});

export const normalizeBrandingHostname = (value: string): string | null => {
  const hostname = value.toLowerCase();
  if (hostname.length === 0 || hostname.length > 253) return null;
  return hostname.split('.').every((part) =>
    /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(part),
  ) ? hostname : null;
};

const isColor = (value: unknown): value is string =>
  typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value);

const isAsset = (value: unknown): value is string =>
  typeof value === 'string' &&
  (/^\/jff-branding\/assets\/[a-z0-9][a-z0-9_-]{0,100}\.(?:png|jpe?g|webp|avif)$/i.test(value) ||
   /^\/jff-branding-managed\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.[0-9a-f]{64}\.png$/.test(value));

const isText = (value: unknown, limit: number): value is string =>
  typeof value === 'string' && value.trim().length > 0 &&
  value.length <= limit && !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(value);

const isBoundedInteger = (value: unknown, low: number, high: number): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= low && value <= high;

// Documents are public, declarative, versioned and fail closed as a whole.
// No arbitrary style rules, URLs, markup, scripts or object merging.
export const parseBrandingDocument = (input: unknown): Partial<WorkspaceBrandingConfig> | null => {
  if (input === null || typeof input !== 'object' || Array.isArray(input)) return null;
  const source = input as Record<string, unknown>;
  if (!Object.hasOwn(source, 'schemaVersion') || source.schemaVersion !== 1) return null;

  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(source)) {
    switch (key) {
      case 'schemaVersion':
        continue;
      case 'mobileNavigation':
        if (value !== 'list' && value !== 'cards') return null;
        break;
      case 'mobileColumns':
        if (value !== 2 && value !== 3) return null;
        break;
      case 'mobileCardSize':
        if (value !== 'small' && value !== 'medium' && value !== 'large') return null;
        break;
      case 'mobileCardStyle':
        if (value !== 'neutral' && value !== 'soft' && value !== 'colored') return null;
        break;
      case 'enabled':
      case 'showWorkspaceLogo':
        if (typeof value !== 'boolean') return null;
        break;
      case 'layout':
        if (value !== 'minimal' && value !== 'split' && value !== 'cover' && value !== 'corporate') return null;
        break;
      case 'theme':
        if (value !== 'system' && value !== 'light' && value !== 'dark') return null;
        break;
      case 'logoWidth':
        if (!isBoundedInteger(value, 96, 320)) return null;
        break;
      case 'logoHeight':
        if (!isBoundedInteger(value, 48, 160)) return null;
        break;
      case 'accentColor':
        if (value !== null && !isColor(value)) return null;
        break;
      case 'backgroundImage':
        if (value !== null && !isAsset(value)) return null;
        break;
      case 'title':
      case 'panelTitle':
        if (value !== null && !isText(value, 100)) return null;
        break;
      case 'subtitle':
      case 'panelSubtitle':
        if (value !== null && !isText(value, 300)) return null;
        break;
      default:
        return null;
    }
    result[key] = typeof value === 'string' ? value.trim() : value;
  }
  return result as Partial<WorkspaceBrandingConfig>;
};

export const resolveWorkspaceBranding = (
  defaults: unknown,
  workspace: unknown,
): WorkspaceBrandingConfig => ({
  ...DEFAULT_WORKSPACE_BRANDING,
  ...(parseBrandingDocument(defaults) ?? {}),
  ...(parseBrandingDocument(workspace) ?? {}),
});

// Select black or white using WCAG relative luminance, with at least 4.5:1
// contrast for the chosen foreground on any valid opaque sRGB hex colour.
export const brandingForeground = (hex: string): '#000000' | '#ffffff' => {
  if (!isColor(hex)) return '#ffffff';
  const rgb = [1, 3, 5].map((i) => {
    const channel = parseInt(hex.slice(i, i + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  const luminance = 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
  return (luminance + 0.05) / 0.05 >= 1.05 / (luminance + 0.05)
    ? '#000000' : '#ffffff';
};

export const brandingHover = (hex: string): string => {
  if (!isColor(hex)) return '#202020';
  const target = brandingForeground(hex) === '#ffffff' ? 0 : 255;
  const channels = [1, 3, 5].map((i) =>
    Math.round(parseInt(hex.slice(i, i + 2), 16) * 0.88 + target * 0.12)
      .toString(16).padStart(2, '0'),
  );
  return '#' + channels.join('');
};

// Keep a pending request distinct from a resolved configuration whose
// selected layout happens to be the default list.
export type ResolvedWorkspaceBranding = {
  hostname: string;
  id: string | null;
  config: WorkspaceBrandingConfig;
  unavailable?: boolean;
};

export type WorkspaceBrandingLoadState = {
  config: WorkspaceBrandingConfig;
  isLoading: boolean;
  unavailable?: boolean;
};

export const getWorkspaceBrandingLoadState = (
  enabled: boolean,
  hostname: string | null,
  id: string | null,
  resolved: ResolvedWorkspaceBranding | null,
  saved?: ResolvedWorkspaceBranding | null,
): WorkspaceBrandingLoadState => {
  if (!enabled || hostname === null) {
    return { config: DEFAULT_WORKSPACE_BRANDING, isLoading: false };
  }

  if (resolved?.hostname === hostname && resolved.id === id) {
    return { config: resolved.config, isLoading: false, unavailable: resolved.unavailable };
  }

  if (id && saved?.hostname === hostname && saved.id === id && saved.config.mobileNavigation === 'cards') {
    return { config: saved.config, isLoading: false };
  }
  return { config: DEFAULT_WORKSPACE_BRANDING, isLoading: true };
};

export const normalizeBrandingWorkspaceId = (id?: string | null): string | null =>
  id && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)
    ? id.toLowerCase() : null;

export const mobileNavigationSnapshot = ({
  mobileNavigation, mobileCardSize, mobileCardStyle, mobileColumns,
}: WorkspaceBrandingConfig) => ({
  schemaVersion: 1, mobileNavigation, mobileCardSize, mobileCardStyle, mobileColumns,
});

export const getMobileNavigationRenderMode = (
  workspaceId: string | null | undefined,
  editing: boolean,
  branding: WorkspaceBrandingLoadState,
): 'loading' | 'unavailable' | 'list' | 'cards' => {
  if (editing) return 'list';
  if (!normalizeBrandingWorkspaceId(workspaceId) || branding.isLoading) return 'loading';
  return branding.unavailable ? 'unavailable' : branding.config.mobileNavigation;
};

// Browser identity is scoped to the current workspace origin, not merely
// whichever workspace happens to remain in persisted frontend state.
export type BrowserIdentityWorkspace = {
  id: string;
  displayName?: string | null;
  logo?: string | null;
  workspaceUrls?: {
    subdomainUrl?: string | null;
    customUrl?: string | null;
  } | null;
};

const matchesBrowserOrigin = (
  workspace: BrowserIdentityWorkspace | null | undefined,
  origin: string,
): workspace is BrowserIdentityWorkspace => {
  if (!workspace?.id || workspace.id === 'default-workspace') return false;
  return [workspace.workspaceUrls?.subdomainUrl, workspace.workspaceUrls?.customUrl]
    .some((value) => {
      if (!value) return false;
      try {
        const url = new URL(value);
        return (url.protocol === 'https:' || url.protocol === 'http:') &&
          !url.username && !url.password && url.origin === origin;
      } catch {
        return false;
      }
    });
};

// Twenty restores currentWorkspaceState before GetCurrentUser completes.
// A verified current origin also works when that background refresh fails.
export const mobileBrandingWorkspaceId = (
  origin: string,
  workspace: BrowserIdentityWorkspace | null | undefined,
  currentUserLoaded: boolean,
): string | undefined =>
  currentUserLoaded || matchesBrowserOrigin(workspace, origin)
    ? normalizeBrandingWorkspaceId(workspace?.id) ?? undefined : undefined;

export const resolveWorkspaceBrowserIdentity = (
  enabled: boolean,
  origin: string,
  current: BrowserIdentityWorkspace | null | undefined,
  publicWorkspace: BrowserIdentityWorkspace | null | undefined,
): { name: string | null; logo: string | null } | null => {
  if (!enabled) return null;
  const authenticated = matchesBrowserOrigin(current, origin) ? current : null;
  const published = matchesBrowserOrigin(publicWorkspace, origin) ? publicWorkspace : null;
  // A freshly resolved public identity wins over a persisted identity of
  // a different workspace (e.g. after a custom domain was reassigned).
  const workspace = authenticated && (!published || authenticated.id === published.id)
    ? authenticated : published;
  if (!workspace) return null;
  return {
    name: workspace.displayName?.trim() || null,
    logo: workspace.logo?.trim() || null,
  };
};

// Do not use data/blob/other schemes or credential-bearing URLs for a tab
// icon. Normal workspace image paths are first resolved by Twenty's helper.
export const safeWorkspaceFaviconUrl = (
  value: string | null | undefined,
  origin: string,
): string | null => {
  if (!value) return null;
  try {
    const url = new URL(value, origin);
    return (url.protocol === 'https:' || url.protocol === 'http:') &&
      !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
};
