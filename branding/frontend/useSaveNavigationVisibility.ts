import { gql } from '@apollo/client';
import { useApolloClient } from '@apollo/client/react';
import { useStore } from 'jotai';
import { useCallback } from 'react';
import { isWorkspaceAdminSelector } from '@/auth/hooks/useIsWorkspaceAdmin';
import { currentWorkspaceState } from '@/auth/states/currentWorkspaceState';
import { currentUserWorkspaceState } from '@/auth/states/currentUserWorkspaceState';
import { visibilityChanges } from '@/navigation-menu-item/common/utils/navigationVisibility';
import { type NavigationMenuItem } from '~/generated-metadata/graphql';

const UPDATE = gql`
  mutation UpdateNavigationVisibility($workspaceId: String!, $restrict: [String!]!, $release: [String!]!) {
    updateNavigationVisibility(workspaceId: $workspaceId, restrict: $restrict, release: $release)
  }
`;

export const useSaveNavigationVisibility = () => {
  const store = useStore();
  const client = useApolloClient();
  return useCallback(async (workspaceId: string | undefined, original: NavigationMenuItem[], draft: NavigationMenuItem[]) => {
    const { restrict, release } = visibilityChanges(original, draft);
    if (!restrict.length && !release.length) return;
    if (!workspaceId || !store.get(isWorkspaceAdminSelector.atom) ||
        store.get(currentWorkspaceState.atom)?.id !== workspaceId) {
      throw new Error('Workspace or permissions changed');
    }
    const { data } = await client.mutate<{ updateNavigationVisibility: string[] }>({
      mutation: UPDATE,
      variables: { workspaceId, restrict, release },
    });
    if (!data?.updateNavigationVisibility) throw new Error('Could not save menu visibility');
    if (store.get(currentWorkspaceState.atom)?.id === workspaceId) {
      const ids = data.updateNavigationVisibility;
      store.set(currentUserWorkspaceState.atom, current => current && ({
        ...current, adminOnlyNavigationItemIds: ids,
      }));
    }
  }, [store, client]);
};
