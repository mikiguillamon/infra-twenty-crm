import { currentUserWorkspaceState } from '@/auth/states/currentUserWorkspaceState';
import { isCurrentUserLoadedState } from '@/auth/states/isCurrentUserLoadedState';
import { createAtomSelector } from '@/ui/utilities/state/jotai/utils/createAtomSelector';
import { useAtomStateValue } from '@/ui/utilities/state/jotai/hooks/useAtomStateValue';

// The persisted membership can belong to a previous session or role.
export const isWorkspaceAdminSelector = createAtomSelector<boolean>({
  key: 'isWorkspaceAdminSelector',
  get: ({ get }) =>
    get(isCurrentUserLoadedState) &&
    get(currentUserWorkspaceState)?.isWorkspaceAdmin === true,
});

export const useIsWorkspaceAdmin = () =>
  useAtomStateValue(isWorkspaceAdminSelector);
