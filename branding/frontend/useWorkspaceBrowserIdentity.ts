import { currentUserState } from '@/auth/states/currentUserState';
import { currentWorkspaceState } from '@/auth/states/currentWorkspaceState';
import { workspacePublicDataState } from '@/auth/states/workspacePublicDataState';
import { clientConfigApiStatusState } from '@/client-config/states/clientConfigApiStatusState';
import { isMultiWorkspaceEnabledState } from '@/client-config/states/isMultiWorkspaceEnabledState';
import { useIsCurrentLocationOnDefaultDomain } from '@/domain-manager/hooks/useIsCurrentLocationOnDefaultDomain';
import { useAtomStateValue } from '@/ui/utilities/state/jotai/hooks/useAtomStateValue';
import { resolveWorkspaceBrowserIdentity, safeWorkspaceFaviconUrl } from '@/auth/sign-in-up/components/WorkspaceBrandingConfig';
import { getAbsoluteImageUrl } from '~/utils/image/getAbsoluteImageUrl';

export const useWorkspaceBrowserIdentity = () => {
  const { isLoadedOnce } = useAtomStateValue(clientConfigApiStatusState);
  const multiWorkspace = useAtomStateValue(isMultiWorkspaceEnabledState);
  const { isDefaultDomain } = useIsCurrentLocationOnDefaultDomain();
  const user = useAtomStateValue(currentUserState);
  const workspace = useAtomStateValue(currentWorkspaceState);
  const publicWorkspace = useAtomStateValue(workspacePublicDataState);
  const origin = window.location.origin;
  const identity = resolveWorkspaceBrowserIdentity(
    isLoadedOnce && (!multiWorkspace || !isDefaultDomain),
    origin,
    user ? workspace : null,
    publicWorkspace,
  );

  // Only the file ID versions the URL. The server always selects the logo
  // from the request host, including during hydration and after a domain move.
  let favicon = identity ? '/workspace-icon-48.png?v=default' : null;
  if (identity?.logo) {
    try {
      const url = safeWorkspaceFaviconUrl(getAbsoluteImageUrl(identity.logo), origin);
      const fileId = url && new URL(url).pathname.split('/').pop();
      if (fileId && /^[a-f0-9-]{36}$/i.test(fileId)) {
        favicon = '/workspace-icon-48.png?v=' + fileId;
      }
    } catch {
      // Invalid or unavailable logo URLs must not interrupt app rendering.
    }
  }

  return { name: identity?.name ?? null, favicon };
};
