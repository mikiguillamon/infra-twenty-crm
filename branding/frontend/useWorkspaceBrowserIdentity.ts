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

  let favicon: string | null = null;
  if (identity?.logo) {
    try {
      favicon = safeWorkspaceFaviconUrl(getAbsoluteImageUrl(identity.logo), origin);
    } catch {
      // Invalid or unavailable logo URLs must not interrupt app rendering.
    }
  }

  return { name: identity?.name ?? null, favicon };
};
