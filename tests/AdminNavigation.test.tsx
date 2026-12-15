import { i18n } from '@lingui/core';
import { I18nProvider } from '@lingui/react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { createStore, Provider } from 'jotai';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { print } from 'graphql';
import { SidePanelPages } from 'twenty-shared/types';

import { GotoHotkeysEffectsProvider } from '@/app/effect-components/GotoHotkeysEffectsProvider';
import { currentUserWorkspaceState } from '@/auth/states/currentUserWorkspaceState';
import { isCurrentUserLoadedState } from '@/auth/states/isCurrentUserLoadedState';
import { useCommandMenuHotKeys } from '@/command-menu/hooks/useCommandMenuHotKeys';
import { MainNavigationDrawerModeSwitcher } from '@/navigation/components/MainNavigationDrawerModeSwitcher';
import { SidePanelToggleButton } from '@/side-panel/components/SidePanelToggleButton';
import { useOpenRichTextInSidePanel } from '@/side-panel/hooks/useOpenRichTextInSidePanel';
import { sidePanelNavigationStackState } from '@/side-panel/states/sidePanelNavigationStackState';
import {
  GetCurrentUserDocument,
  PermissionFlagType,
} from '~/generated-metadata/graphql';

jest.mock('@/ai/hooks/useAgentChatOpenThreadsSummary', () => ({
  useAgentChatOpenThreadsSummary: () => ({ hasUnreadOpenThread: false }),
}));
jest.mock('@/navigation/hooks/useSwitchNavigationDrawerMode', () => ({
  useSwitchNavigationDrawerMode: () => ({
    switchNavigationDrawerMode: jest.fn(),
  }),
}));
jest.mock('@/side-panel/hooks/useOpenAskAiPageInSidePanel', () => ({
  useOpenAskAiPageInSidePanel: () => ({ openAskAiPage: jest.fn() }),
}));

const Navigation = () => {
  useCommandMenuHotKeys();
  const { pathname } = useLocation();
  const { openRichTextInSidePanel } = useOpenRichTextInSidePanel();
  return (
    <>
      <GotoHotkeysEffectsProvider />
      <output>{pathname}</output>
      <button onClick={() => openRichTextInSidePanel('id', 'note')}>
        Edit note
      </button>
      <MainNavigationDrawerModeSwitcher />
      <SidePanelToggleButton />
    </>
  );
};

const membership = {
  objectsPermissions: [],
  permissionFlags: [PermissionFlagType.AI, PermissionFlagType.WORKSPACE],
};

const renderNavigation = (isWorkspaceAdmin?: boolean, loaded = true) => {
  const store = createStore();
  store.set(currentUserWorkspaceState.atom, {
    ...membership,
    isWorkspaceAdmin,
  });
  store.set(isCurrentUserLoadedState.atom, loaded);
  render(
    <I18nProvider i18n={i18n}>
      <Provider store={store}>
        <MemoryRouter>
          <Navigation />
        </MemoryRouter>
      </Provider>
    </I18nProvider>,
  );
  return store;
};

const expectMemberNavigation = () => {
  expect(screen.getByRole('button', { name: 'Home' })).toBeVisible();
  expect(screen.getByRole('button', { name: 'AI' })).toBeVisible();
  expect(screen.queryByRole('button', { name: 'Settings' })).toBeNull();
  expect(screen.queryByTestId('page-header-side-panel-button')).toBeNull();
};

it('requests the membership flag in the compiled current-user query', () => {
  expect(print(GetCurrentUserDocument)).toMatch(
    /currentUserWorkspace\s*\{[^}]*isWorkspaceAdmin/,
  );
});

it.each([undefined, false])(
  'hides both controls with admin=%s even with delegated workspace permissions',
  (admin) => {
    const store = renderNavigation(admin);
    expectMemberNavigation();
    fireEvent.keyDown(document, { key: 'k', code: 'KeyK', ctrlKey: true });
    expect(store.get(sidePanelNavigationStackState.atom)).toMatchObject([
      { page: SidePanelPages.SearchRecords },
    ]);
  },
);

it('waits for the current session, then reacts to role changes', () => {
  const store = renderNavigation(true, false);
  expectMemberNavigation();
  act(() => store.set(isCurrentUserLoadedState.atom, true));
  expect(screen.getByRole('button', { name: 'Settings' })).toBeVisible();
  expect(screen.getByTestId('page-header-side-panel-button')).toBeVisible();
  act(() =>
    store.set(currentUserWorkspaceState.atom, {
      ...membership,
      isWorkspaceAdmin: false,
    }),
  );
  expectMemberNavigation();
});

it('keeps the command menu shortcut for admins', () => {
  const store = renderNavigation(true);
  fireEvent.keyDown(document, { key: 'k', code: 'KeyK', metaKey: true });
  expect(store.get(sidePanelNavigationStackState.atom)).toMatchObject([
    { page: SidePanelPages.CommandMenuDisplay },
  ]);
});

it.each([false, true])(
  'restricts the settings shortcut with admin=%s',
  (admin) => {
    renderNavigation(admin);
    fireEvent.keyDown(document, { key: 'g', code: 'KeyG' });
    fireEvent.keyUp(document, { key: 'g', code: 'KeyG' });
    fireEvent.keyDown(document, { key: 's', code: 'KeyS' });
    expect(screen.getByRole('status').textContent).toBe(
      admin ? '/settings/profile' : '/',
    );
  },
);

it('opens notes without leaving the command menu in the back stack for members', () => {
  const store = renderNavigation(false);
  fireEvent.click(screen.getByRole('button', { name: 'Edit note' }));
  expect(store.get(sidePanelNavigationStackState.atom)).toMatchObject([
    { page: SidePanelPages.EditRichText },
  ]);
});
