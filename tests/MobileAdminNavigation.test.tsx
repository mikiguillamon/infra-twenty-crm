import { i18n } from '@lingui/core';
import { I18nProvider } from '@lingui/react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createStore, Provider } from 'jotai';
import { MemoryRouter } from 'react-router-dom';
import { currentUserWorkspaceState } from '@/auth/states/currentUserWorkspaceState';
import { isCurrentUserLoadedState } from '@/auth/states/isCurrentUserLoadedState';
import { MultiWorkspaceDropdownButton } from '@/navigation/components/MultiWorkspaceDropdown/MultiWorkspaceDropdownButton';

jest.mock('twenty-ui/utilities', () => ({
  ...jest.requireActual('twenty-ui/utilities'),
  useIsMobile: () => true,
}));
jest.mock('@/auth/hooks/useAuth', () => ({
  useAuth: () => ({ signOut: jest.fn() }),
}));
jest.mock('@/workspace-member/hooks/useUpdateWorkspaceMemberSettings', () => ({
  useUpdateWorkspaceMemberSettings: () => ({
    updateWorkspaceMemberSettings: jest.fn(),
  }),
}));
jest.mock('@/workspace-member/hooks/useColorScheme', () => ({
  useColorScheme: () => ({ colorScheme: 'System', colorSchemeList: [] }),
}));
jest.mock('~/hooks/useNavigateSettings', () => ({
  useNavigateSettings: () => jest.fn(),
}));
it.each([false, true])('mobile admin=%s', async (isWorkspaceAdmin) => {
  const store = createStore();
  store.set(currentUserWorkspaceState.atom, {
    objectsPermissions: [],
    isWorkspaceAdmin,
  });
  store.set(isCurrentUserLoadedState.atom, true);
  render(
    <I18nProvider i18n={i18n}>
      <Provider store={store}>
        <MemoryRouter>
          <MultiWorkspaceDropdownButton />
        </MemoryRouter>
      </Provider>
    </I18nProvider>,
  );
  await userEvent.click(screen.getByTestId('workspace-dropdown'));
  expect(await screen.findByText('Theme')).toBeVisible();
  expect(!!screen.queryByText('Settings')).toBe(isWorkspaceAdmin);
  expect(!!screen.queryByText('Invite user')).toBe(isWorkspaceAdmin);
});
