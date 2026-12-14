#!/usr/bin/env python3
"""Apply the version-pinned workspace branding and navigation overlay to Twenty."""
import argparse
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
FRONT = Path("packages/twenty-front/src")
CONTENT = FRONT / "modules/auth/sign-in-up/components/SignInUpStandardContent.tsx"
PAGE = FRONT / "pages/auth/SignInUp.tsx"
COMPONENT = FRONT / "modules/auth/sign-in-up/components/WorkspaceLoginLogo.tsx"
OVERLAYS = (
    "WorkspaceLoginLogo.tsx",
    "WorkspaceBrandingConfig.ts",
    "useWorkspaceBranding.ts",
    "readBrandingDocument.ts",
    "WorkspaceLoginFrame.tsx",
)

SERVER = Path("packages/twenty-server/src/engine/core-modules/workspace")
RESOLVER = SERVER / "workspace.resolver.ts"

REPLACEMENTS = {
    CONTENT: [
        (
            "import { Logo } from '@/auth/components/Logo';",
            "import { Logo } from '@/auth/components/Logo';\n"
            "import { WorkspaceLoginLogo } from '@/auth/sign-in-up/components/WorkspaceLoginLogo';\n"
            "import { WorkspaceLoginFrame, WorkspaceLoginSubtitle } from '@/auth/sign-in-up/components/WorkspaceLoginFrame';\n"
            "import { useWorkspaceBranding } from '@/auth/sign-in-up/components/useWorkspaceBranding';",
        ),
        (
            "  workspacePublicData: PublicWorkspaceData | null;",
            "  workspacePublicData: PublicWorkspaceData | null;\n"
            "  isWorkspaceScope?: boolean;\n"
            "  isInvitation?: boolean;",
        ),
        (
            "  workspacePublicData,\n  signInUpForm,",
            "  workspacePublicData,\n  isWorkspaceScope = false,\n  isInvitation = false,\n  signInUpForm,",
        ),
        (
            """  return (
    <StyledAuthContent>""",
            """  const branding = useWorkspaceBranding(isWorkspaceScope && workspacePublicData !== null, workspacePublicData?.id);
  const useBranding = isWorkspaceScope && branding.enabled;
  const showWelcomeCopy = useBranding && !isInvitation && [
    SignInUpStep.Init,
    SignInUpStep.Email,
    SignInUpStep.Password,
  ].includes(signInUpStep);

  return (
    <WorkspaceLoginFrame
      active={isWorkspaceScope}
      config={branding}
      workspaceName={workspacePublicData?.displayName}
    >
    <StyledAuthContent>""",
        ),
        (
            """        <Logo
          secondaryLogo={workspacePublicData?.logo}
          placeholder={workspacePublicData?.displayName}
          onClick={onClickOnLogo}
          to={AppPath.SignInUp}
        />""",
            """        {useBranding ? (
          branding.showWorkspaceLogo ? (
            <WorkspaceLoginLogo
              logo={workspacePublicData?.logo}
              name={workspacePublicData?.displayName}
              width={branding.logoWidth}
              height={branding.logoHeight}
              onClick={onClickOnLogo}
            />
          ) : null
        ) : (
          <Logo
            secondaryLogo={workspacePublicData?.logo}
            placeholder={workspacePublicData?.displayName}
            onClick={onClickOnLogo}
            to={AppPath.SignInUp}
          />
        )}""",
        ),
        (
            "        <Title animate>{title}</Title>",
            """        <Title animate>{showWelcomeCopy ? branding.title ?? title : title}</Title>
        {showWelcomeCopy && branding.subtitle ? (
          <WorkspaceLoginSubtitle>{branding.subtitle}</WorkspaceLoginSubtitle>
        ) : null}""",
        ),
        (
            """    </StyledAuthContent>
  );""",
            """    </StyledAuthContent>
    </WorkspaceLoginFrame>
  );""",
        ),
    ],
    PAGE: [
        (
            "          workspacePublicData={workspacePublicData}\n          signInUpForm={signInUpForm}",
            "          workspacePublicData={workspacePublicData}\n"
            "          isWorkspaceScope={isOnAWorkspace && !isGlobalScope}\n"
            "          isInvitation={isDefined(workspaceInviteHash)}\n"
            "          signInUpForm={signInUpForm}",
        ),
    ],
}


# JFF navigation appearance: reuse native draft and permission handling.
REPLACEMENTS.update({Path(path): changes for path, changes in {
    "packages/twenty-front/src/modules/navigation-menu-item/edit/components/NavigationMenuItemEditable.tsx": [
        [
            "import { NavigationMenuItemObjectColorEditor } from '@/navigation-menu-item/edit/components/NavigationMenuItemObjectColorEditor';",
            "import { JffNavigationItemAppearanceEditor } from '@/navigation-menu-item/edit/components/JffNavigationItemAppearanceEditor';"
        ],
        [
            "  const canPickObjectColor =\n    canOrganize && item.type === NavigationMenuItemType.OBJECT;",
            "  const canPickAppearance = canOrganize && item.type !== NavigationMenuItemType.FOLDER;"
        ],
        [
            "    if (canPickObjectColor) {\n      return (\n        <NavigationMenuItemObjectColorEditor item={item}>\n          {children}\n        </NavigationMenuItemObjectColorEditor>\n      );\n    }",
            "    if (canPickAppearance) {\n      return (\n        <JffNavigationItemAppearanceEditor item={item} onEditLink={() => open('edit')}>\n          {children}\n        </JffNavigationItemAppearanceEditor>\n      );\n    }"
        ]
    ],
    "packages/twenty-front/src/modules/navigation-menu-item/edit/utils/buildUpdateInputsFromDraft.ts": [
        [
            "    const iconChanged =\n      isNavigationMenuItemFolder(draftItem) &&\n      (original.icon ?? null) !== (draftItem.icon ?? null);\n    const colorChanged =\n      isNavigationMenuItemFolder(draftItem) &&\n      (original.color ?? null) !== (draftItem.color ?? null);",
            "    const iconChanged = (original.icon ?? null) !== (draftItem.icon ?? null);\n    const colorChanged = (original.color ?? null) !== (draftItem.color ?? null);"
        ],
        [
            "    if (iconChanged && isNavigationMenuItemFolder(draftItem)) {",
            "    if (iconChanged) {"
        ]
    ],
    "packages/twenty-front/src/modules/navigation-menu-item/common/utils/buildCreateNavigationMenuItemInput.ts": [
        [
            "  if (isDefined(draftItem.color)) {",
            "  if (isDefined(draftItem.icon)) input.icon = draftItem.icon;\n\n  if (isDefined(draftItem.color)) {"
        ]
    ],
    "packages/twenty-front/src/modules/navigation-menu-item/edit/hooks/useSaveNavigationMenuItemsDraft.ts": [
        [
            "import { getObjectMetadataColorUpdates } from '@/navigation-menu-item/edit/utils/getObjectMetadataColorUpdates';\nimport { useUpdateOneObjectMetadataItem } from '@/object-metadata/hooks/useUpdateOneObjectMetadataItem';\n",
            "// JFF: appearance is saved on the navigation item (1).\n"
        ],
        [
            "  const { updateOneObjectMetadataItem } = useUpdateOneObjectMetadataItem();\n",
            "// JFF: appearance is saved on the navigation item (2).\n"
        ],
        [
            "    const colorUpdates = getObjectMetadataColorUpdates({\n      draft,\n      currentItems,\n    });\n\n    for (const { idToUpdate, color } of colorUpdates) {\n      await updateOneObjectMetadataItem({\n        idToUpdate,\n        updatePayload: { color },\n      });\n    }\n\n",
            "// JFF: appearance is saved on the navigation item (3).\n"
        ],
        [
            "    updateOneObjectMetadataItem,\n",
            "// JFF: appearance is saved on the navigation item (4).\n"
        ]
    ],
    "packages/twenty-front/src/modules/navigation-menu-item/common/utils/getNavigationMenuItemColor.ts": [
        [
            "import { isNonEmptyString } from '@sniptt/guards';",
            "import { isNonEmptyString } from '@sniptt/guards';\nimport { parseThemeColor } from 'twenty-ui/utilities';"
        ],
        [
            "): ThemeColor => {\n  if (navigationMenuItem.type === NavigationMenuItemType.FOLDER)",
            "): ThemeColor => {\n  if (isNonEmptyString(navigationMenuItem.color)) return parseThemeColor(navigationMenuItem.color);\n  if (navigationMenuItem.type === NavigationMenuItemType.FOLDER)"
        ]
    ],
    "packages/twenty-front/src/modules/navigation-menu-item/display/components/NavigationMenuItemIcon.tsx": [
        [
            "  if (canShowViewOverlay) {",
            "  if (navigationMenuItem.icon && navigationMenuItem.type !== NavigationMenuItemType.PAGE_LAYOUT) {\n    return <ColoredIcon Icon={getIcon(navigationMenuItem.icon)} color={getNavigationMenuItemColor(navigationMenuItem, objectMetadataItem)} />;\n  }\n  if (navigationMenuItem.color && navigationMenuItem.type !== NavigationMenuItemType.PAGE_LAYOUT && navigationMenuItem.type !== NavigationMenuItemType.RECORD) {\n    return <ColoredIcon Icon={navigationMenuItem.type === NavigationMenuItemType.LINK ? IconLink : navigationMenuItem.type === NavigationMenuItemType.VIEW ? getIcon(view?.icon ?? objectMetadataItem?.icon) : getIcon(objectMetadataItem?.icon)} color={getNavigationMenuItemColor(navigationMenuItem, objectMetadataItem)} />;\n  }\n\n  if (canShowViewOverlay) {"
        ]
    ],
    "packages/twenty-front/src/modules/navigation-menu-item/display/object/components/NavigationDrawerItemForObjectMetadataItem.tsx": [
        [
            "import { t } from '@lingui/core/macro';",
            "import { t } from '@lingui/core/macro';\nimport { NavigationMenuItemIcon } from '@/navigation-menu-item/display/components/NavigationMenuItemIcon';"
        ],
        [
            "  const Icon = isRecord",
            "  const Icon = navigationMenuItem && (navigationMenuItem.icon || (navigationMenuItem.color && !isRecord))\n    ? () => <NavigationMenuItemIcon navigationMenuItem={navigationMenuItem} />\n    : isRecord"
        ]
    ]
}.items()})

# Integrated server endpoints, administration and mobile home.
REPLACEMENTS.update({Path(path): changes for path, changes in {
    "packages/twenty-server/src/engine/core-modules/workspace/workspace.resolver.ts": [
        [
            "import assert from 'assert';",
            "import assert from 'assert';\nimport { workspaceBrandingStore } from './WorkspaceBrandingStore';"
        ],
        [
            "export class WorkspaceResolver {\n",
            "export class WorkspaceResolver {\n  @Query(() => String)\n  @UseGuards(\n    AuthPrincipalGuard({\n      userSession: { standard: true, impersonated: false, playground: false, workspaceAgnostic: false },\n      apiKey: false, oauthClient: false, application: false,\n    }),\n    SettingsPermissionGuard(PermissionFlagType.WORKSPACE),\n  )\n  async getWorkspaceBranding(@AuthWorkspace() workspace: WorkspaceEntity): Promise<string> {\n    const { customUrl, subdomainUrl } = this.workspaceDomainsService.getWorkspaceUrls(workspace);\n    return workspaceBrandingStore.effective(workspace.id, [customUrl, subdomainUrl]);\n  }\n\n  @Mutation(() => String)\n  @UseGuards(\n    AuthPrincipalGuard({\n      userSession: { standard: true, impersonated: false, playground: false, workspaceAgnostic: false },\n      apiKey: false, oauthClient: false, application: false,\n    }),\n    SettingsPermissionGuard(PermissionFlagType.WORKSPACE),\n  )\n  async updateWorkspaceBranding(\n    @AuthWorkspace() workspace: WorkspaceEntity,\n    @Args('workspaceId', { type: () => String }) workspaceId: string,\n    @Args('document', { type: () => String }) document: string,\n    @Args('png', { type: () => String, nullable: true }) png?: string,\n  ): Promise<string> {\n    if (workspace.id !== workspaceId) throw new Error('Workspace changed; reload settings');\n    await workspaceBrandingStore.write(workspace.id, document, png);\n    const { customUrl, subdomainUrl } = this.workspaceDomainsService.getWorkspaceUrls(workspace);\n    return workspaceBrandingStore.effective(workspace.id, [customUrl, subdomainUrl]);\n  }\n\n  @Mutation(() => String)\n  @UseGuards(\n    AuthPrincipalGuard({\n      userSession: { standard: true, impersonated: false, playground: false, workspaceAgnostic: false },\n      apiKey: false, oauthClient: false, application: false,\n    }),\n    SettingsPermissionGuard(PermissionFlagType.WORKSPACE),\n  )\n  async resetWorkspaceBranding(\n    @AuthWorkspace() workspace: WorkspaceEntity,\n    @Args('workspaceId', { type: () => String }) workspaceId: string,\n  ): Promise<string> {\n    if (workspace.id !== workspaceId) throw new Error('Workspace changed; reload settings');\n    await workspaceBrandingStore.reset(workspace.id);\n    const { customUrl, subdomainUrl } = this.workspaceDomainsService.getWorkspaceUrls(workspace);\n    return workspaceBrandingStore.effective(workspace.id, [customUrl, subdomainUrl]);\n  }\n\n"
        ]
    ],
    "packages/twenty-server/src/main.ts": [
        [
            "import { AppModule } from './app.module';",
            "import { AppModule } from './app.module';\nimport { serveWorkspaceBranding } from './engine/core-modules/workspace/serveWorkspaceBranding';\nimport { createImmutableFrontendAssets } from './engine/core-modules/workspace/immutableFrontendAssets';\nimport { join } from 'node:path';"
        ],
        [
            "  applyCredentialedCors(app, twentyConfigService);",
            "  applyCredentialedCors(app, twentyConfigService);\n  app.use('/jff-branding-managed', serveWorkspaceBranding);\n  app.use('/assets', createImmutableFrontendAssets(join(__dirname, 'front')));"
        ]
    ],
    "packages/twenty-shared/src/types/SettingsPath.ts": [
        [
            "  General = 'general',",
            "  General = 'general',\n  WorkspaceBranding = 'workspace-branding',"
        ]
    ],
    "packages/twenty-front/src/modules/app/components/SettingsRoutes.tsx": [
        [
            "const SettingsGeneral = lazy(() =>",
            "const SettingsWorkspaceBranding = lazy(() =>\n  import('~/pages/settings/general/SettingsWorkspaceBranding').then((module) => ({\n    default: module.SettingsWorkspaceBranding,\n  })),\n);\n\nconst SettingsGeneral = lazy(() =>"
        ],
        [
            "      <Route path={SettingsPath.General} element={<SettingsGeneral />} />",
            "      <Route path={SettingsPath.General} element={<SettingsGeneral />} />\n      <Route path={SettingsPath.WorkspaceBranding} element={<SettingsWorkspaceBranding />} />"
        ]
    ],
    "packages/twenty-front/src/modules/settings/hooks/useSettingsNavigationItems.tsx": [
        [
            "          path: SettingsPath.General,\n          Icon: IconSettings2,\n          isHidden: !permissionFlagMap[PermissionFlagType.WORKSPACE],\n        },",
            "          path: SettingsPath.General,\n          Icon: IconSettings2,\n          isHidden: !permissionFlagMap[PermissionFlagType.WORKSPACE],\n        },\n        {\n          label: t`Branding`,\n          path: SettingsPath.WorkspaceBranding,\n          Icon: IconColorSwatch,\n          isHidden: !permissionFlagMap[PermissionFlagType.WORKSPACE],\n        },"
        ]
    ],
    "packages/twenty-front/src/pages/mobile-home/MobileHomePage.tsx": [
        [
            "import { MobileHomeAiChatSection }",
            """import { JffMobileNavigation } from '@/navigation/components/JffMobileNavigation';
import { isCurrentUserLoadedState } from '@/auth/states/isCurrentUserLoadedState';
import { currentWorkspaceState } from '@/auth/states/currentWorkspaceState';
import { useAtomStateValue } from '@/ui/utilities/state/jotai/hooks/useAtomStateValue';
import { useWorkspaceBrandingState } from '@/auth/sign-in-up/components/useWorkspaceBranding';
import { getMobileNavigationRenderMode, mobileBrandingWorkspaceId } from '@/auth/sign-in-up/components/WorkspaceBrandingConfig';
import { isLayoutCustomizationModeEnabledState } from '@/layout-customization/states/isLayoutCustomizationModeEnabledState';
import { Loader } from 'twenty-ui/primitives/feedback';
import { Button } from 'twenty-ui/primitives/input';
import { IconList, IconRefresh } from 'twenty-ui/icon';
import { useLingui } from '@lingui/react/macro';
import { MobileHomeAiChatSection }"""
        ],
        [
            "export const MobileHomePage = () => {",
            """const StyledNavigationLoading = styled.div`
  align-items: center;
  display: flex;
  justify-content: center;
  min-height: 120px;
  width: 100%;
`;

const StyledNavigationFallback = styled.div`
  align-items: center;
  display: flex;
  flex-wrap: wrap;
  gap: ${themeCssVariables.spacing[3]};
  justify-content: center;
  padding: ${themeCssVariables.spacing[4]};
  text-align: center;
  & > span { width: 100%; }
  & > button { min-height: 44px; }
`;

export const MobileHomePage = () => {"""
        ],
        [
            "  const isMobile = useIsMobile();",
            """  const isMobile = useIsMobile();
  const { t } = useLingui();
  const workspace = useAtomStateValue(currentWorkspaceState);
  const currentUserLoaded = useAtomStateValue(isCurrentUserLoadedState);
  const workspaceId = mobileBrandingWorkspaceId(window.location.origin, workspace, currentUserLoaded);
  const editing = useAtomStateValue(isLayoutCustomizationModeEnabledState);
  const brandingState = useWorkspaceBrandingState(isMobile && !!workspaceId && !editing, workspaceId);
  const navigationMode = getMobileNavigationRenderMode(workspaceId, editing, brandingState);"""
        ],
        [
            "          <MainNavigationDrawerNavigationContent />",
            """          {navigationMode === 'loading' ? (
            <StyledNavigationLoading role="status" aria-label={t`Loading navigation`} data-jff-mobile-navigation-loading="true">
              <Loader color="gray" />
            </StyledNavigationLoading>
          ) : navigationMode === 'unavailable' ? (
            <StyledNavigationFallback role="status" aria-label={t`Navigation`}>
              <span>{t`Something went wrong`}</span>
              <Button variant="outline" startIcon={<IconRefresh />} onClick={brandingState.retry}>{t`Retry`}</Button>
              <Button variant="outline" startIcon={<IconList />} onClick={brandingState.openList}>{t`List`}</Button>
            </StyledNavigationFallback>
          ) : navigationMode === 'cards' && workspaceId ? (
            <JffMobileNavigation key={workspaceId} config={brandingState.config} />
          ) : <MainNavigationDrawerNavigationContent />}"""
        ],
        [
            "          {hasAiPermission && <MobileHomeAiChatSection />}",
            "          {navigationMode !== 'loading' && hasAiPermission && <MobileHomeAiChatSection />}"
        ]
    ]
}.items()})

# Workspace tab identity and spacious desktop main navigation.
REPLACEMENTS.update({Path(path): changes for path, changes in {
    "packages/twenty-front/src/modules/app/components/PageFavicon.tsx": [
        [
            "import { workspacePublicDataState } from '@/auth/states/workspacePublicDataState';\nimport { DEFAULT_WORKSPACE_LOGO } from '@/ui/navigation/navigation-drawer/constants/DefaultWorkspaceLogo';\nimport { Helmet } from '@dr.pogodin/react-helmet';\nimport { useAtomStateValue } from '@/ui/utilities/state/jotai/hooks/useAtomStateValue';\nimport { getImageAbsoluteURI } from 'twenty-shared/utils';\nimport { REACT_APP_SERVER_BASE_URL } from '~/config';",
            "import { Helmet } from '@dr.pogodin/react-helmet';\nimport { useWorkspaceBrowserIdentity } from '@/app/hooks/useWorkspaceBrowserIdentity';\n\nconst DEFAULT_BROWSER_FAVICON = '/images/icons/android/android-launchericon-48-48.png';"
        ],
        [
            "  const workspacePublicData = useAtomStateValue(workspacePublicDataState);\n  return (\n    <Helmet>\n      <link\n        rel=\"icon\"\n        type=\"image/x-icon\"\n        href={\n          workspacePublicData?.logo\n            ? (getImageAbsoluteURI({\n                imageUrl: workspacePublicData.logo,\n                baseUrl: REACT_APP_SERVER_BASE_URL,\n              }) ?? DEFAULT_WORKSPACE_LOGO)\n            : DEFAULT_WORKSPACE_LOGO\n        }\n      />\n    </Helmet>\n  );",
            "  const { favicon } = useWorkspaceBrowserIdentity();\n  return (\n    <Helmet>\n      <link rel=\"icon\" href={favicon ?? DEFAULT_BROWSER_FAVICON} />\n    </Helmet>\n  );"
        ]
    ],
    "packages/twenty-front/src/modules/ui/utilities/page-title/components/PageTitle.tsx": [
        [
            "import { Helmet } from '@dr.pogodin/react-helmet';",
            "import { Helmet } from '@dr.pogodin/react-helmet';\nimport { useWorkspaceBrowserIdentity } from '@/app/hooks/useWorkspaceBrowserIdentity';"
        ],
        [
            "  const workspaceSurface = useWorkspaceSurface();",
            "  const workspaceSurface = useWorkspaceSurface();\n  const { name: workspaceName } = useWorkspaceBrowserIdentity();"
        ],
        [
            "      <title>{props.title}</title>",
            "      <title>{workspaceName ?? props.title}</title>"
        ]
    ],
    "packages/twenty-front/src/modules/navigation/components/MainNavigationDrawerContent.tsx": [
        [
            "import { MainNavigationDrawerNavigationContent }",
            "import { useIsNavigationDrawerContentExpanded } from '@/ui/navigation/navigation-drawer/hooks/useIsNavigationDrawerContentExpanded';\nimport { useIsMobile } from 'twenty-ui/utilities';\nimport { MainNavigationDrawerNavigationContent }"
        ],
        [
            "  const activeNavigationDrawerMode = useActiveNavigationDrawerMode();",
            "  const activeNavigationDrawerMode = useActiveNavigationDrawerMode();\n  const isMobile = useIsMobile();\n  const isExpanded = useIsNavigationDrawerContentExpanded();\n  const spaciousDesktopNavigation = !isMobile && isExpanded;"
        ],
        [
            "        navigationContent={<MainNavigationDrawerNavigationContent />}",
            "        navigationContent={\n          <div\n            data-jff-desktop-sidebar={spaciousDesktopNavigation ? 'true' : undefined}\n            style={{ display: 'contents' }}\n          >\n            <MainNavigationDrawerNavigationContent />\n          </div>\n        }"
        ]
    ],
    "packages/twenty-front/src/modules/ui/navigation/navigation-drawer/components/NavigationDrawerItem.tsx": [
        [
            "  @media (max-width: ${MOBILE_VIEWPORT}px) {\n    height: ${NAVIGATION_DRAWER_COLLAPSED_BUTTON_SIZE}px;\n  }",
            "  [data-jff-desktop-sidebar='true'] & {\n    border-radius: 8px;\n    height: 38px;\n    margin-block: 2px;\n    padding: 6px 8px;\n    width: 100%;\n\n    &[data-jff-subitem='true'] {\n      height: 34px;\n      margin-block: 2px 0;\n    }\n\n    &:focus-visible {\n      outline: 2px solid ${themeCssVariables.color.blue};\n      outline-offset: -2px;\n    }\n  }\n\n  @media (max-width: ${MOBILE_VIEWPORT}px) {\n    height: ${NAVIGATION_DRAWER_COLLAPSED_BUTTON_SIZE}px;\n  }"
        ],
        [
            "  margin-right: ${themeCssVariables.spacing[2]};\n  position: relative;\n`;",
            "  margin-right: ${themeCssVariables.spacing[2]};\n  position: relative;\n\n  [data-jff-desktop-sidebar='true'] & {\n    margin-right: 0;\n    margin-inline-end: 10px;\n    min-width: 20px;\n    min-height: 20px;\n\n    /* Resize the primary glyph only. Keep avatar and overlay badges intact. */\n    & > svg {\n      width: 18px;\n      height: 18px;\n    }\n  }\n`;"
        ],
        [
            "          indentationLevel={indentationLevel}",
            "          indentationLevel={indentationLevel}\n          data-jff-subitem={indentationLevel === 2 ? 'true' : undefined}"
        ]
    ],
    "packages/twenty-front/src/modules/ui/navigation/navigation-drawer/components/NavigationDrawerSectionTitle.tsx": [
        [
            "  &:hover {\n    background-color:",
            "  [data-jff-desktop-sidebar='true'] & {\n    padding-inline: 8px 4px;\n    padding-block: 4px;\n    border-radius: 8px;\n  }\n\n  &:hover {\n    background-color:"
        ],
        [
            "  font-size: 11px;\n  font-weight: var(--t-font-weight-semi-bold);",
            "  font-size: 11px;\n  font-weight: var(--t-font-weight-semi-bold);\n\n  [data-jff-desktop-sidebar='true'] & {\n    font-size: 12px;\n  }"
        ]
    ],
    "packages/twenty-front/src/modules/navigation/components/MainNavigationDrawerScrollableItems.tsx": [
        [
            "  gap: ${themeCssVariables.spacing[3]};",
            "  gap: ${themeCssVariables.spacing[3]};\n\n  [data-jff-desktop-sidebar='true'] & {\n    gap: ${themeCssVariables.spacing[5]};\n  }"
        ]
    ],
    "packages/twenty-front/src/modules/ui/navigation/navigation-drawer/components/NavigationDrawerItemBreadcrumb.tsx": [
        [
            "  [data-dnd-dragging] & {",
            "  [data-jff-desktop-sidebar='true'] & {\n    height: 34px;\n    margin-inline-start: 10px;\n  }\n\n  [data-dnd-dragging] & {"
        ],
        [
            "  height: 14px;\n\n  position: absolute;",
            "  height: 14px;\n\n  [data-jff-desktop-sidebar='true'] & {\n    height: 17px;\n  }\n\n  position: absolute;"
        ]
    ]
}.items()})

# Independent navigation labels use existing metadata permissions and drafts.
REPLACEMENTS.setdefault(Path("packages/twenty-front/src/modules/navigation-menu-item/display/utils/getNavigationMenuItemLabel.ts"), []).extend([
    [
        "  switch (item.type) {",
        "  if (item.name?.trim()) return item.name.trim();\n  switch (item.type) {"
    ]
])
REPLACEMENTS.setdefault(Path("packages/twenty-front/src/modules/navigation-menu-item/display/object/components/NavigationDrawerItemForObjectMetadataItem.tsx"), []).extend([
    [
        "    isRecord || isViewWithResolvedView\n      ? itemLabel",
        "    navigationMenuItem?.name?.trim() || isRecord || isViewWithResolvedView\n      ? itemLabel"
    ]
])
REPLACEMENTS.setdefault(Path("packages/twenty-front/src/modules/navigation-menu-item/edit/utils/buildUpdateInputsFromDraft.ts"), []).extend([
    [
        "    const nameChanged =\n      (isNavigationMenuItemFolder(draftItem) ||\n        isNavigationMenuItemLink(draftItem)) &&\n      (original.name ?? null) !== (draftItem.name ?? null);",
        "    const nameChanged = (original.name ?? null) !== (draftItem.name ?? null);"
    ],
    [
        "    if (nameChanged && isNavigationMenuItemFolder(draftItem)) {\n      updatePayload.name = draftItem.name;\n    }\n    if (nameChanged && isNavigationMenuItemLink(draftItem)) {\n      updatePayload.name = draftItem.name;\n    }",
        "    if (nameChanged) {\n      updatePayload.name = draftItem.name ?? null;\n    }"
    ]
])
REPLACEMENTS.setdefault(Path("packages/twenty-front/src/modules/navigation-menu-item/common/utils/buildCreateNavigationMenuItemInput.ts"), []).extend([
    [
        "  if (isDefined(draftItem.folderId)) {",
        "  if (isDefined(draftItem.name)) input.name = draftItem.name;\n\n  if (isDefined(draftItem.folderId)) {"
    ]
])

# Defer unused route payload and emit a bundle manifest for CI.
REPLACEMENTS.setdefault(Path("packages/twenty-front/src/modules/app/hooks/useCreateWorkspaceAppRouter.tsx"), []).extend([
    [
        "import { DefaultLayout } from '@/app/components/DefaultLayout';\nimport { MainAppLayoutWithSidePanel } from '@/app/components/MainAppLayoutWithSidePanel';",
        "import { UserOrMetadataLoader } from '~/loading/components/UserOrMetadataLoader';"
    ],
    [
        "const SignInUp = lazy(() =>",
        "import { DefaultLayout, MainAppLayoutWithSidePanel } from '@/app/routing/JffWorkspaceRoutes';\n\nconst SignInUp = lazy(() =>"
    ],
    [
        "                  element: <DefaultLayout />,",
        "                  element: <LazyRoute fallback={<UserOrMetadataLoader />}><DefaultLayout /></LazyRoute>,"
    ],
    [
        "                      element: <MainAppLayoutWithSidePanel />,",
        "                      element: <LazyRoute><MainAppLayoutWithSidePanel /></LazyRoute>,"
    ],
    [
        "                  element: <OnboardingTransitionOutlet />,\n                  loader: preloadOnboardingPages,",
        "                  element: <OnboardingTransitionOutlet />,\n                  // Avoid loading six onboarding pages for returning users on /welcome."
    ]
])
REPLACEMENTS[Path("packages/twenty-server/src/main.ts")].append((
    "  app.useBodyParser('json', { limit: settings.maxRequestBodySize });",
    "  app.useBodyParser('json', { limit: settings.maxRequestBodySize });\n"
    "  app.use(require('./jff-http/responses.cjs'));",
))
# This selector returns a plain map of GraphQL data. Keep comparing the whole
# snapshot, including restricted fields and row predicates.
REPLACEMENTS[FRONT / "modules/object-metadata/states/objectPermissionsByObjectMetadataIdSelector.ts"] = [
    ("import { isDeeplyEqual } from '~/utils/isDeeplyEqual';",
     "import { fastDeepEqual } from 'twenty-shared/utils';"),
    ("    areEqual: isDeeplyEqual,", "    areEqual: fastDeepEqual,"),
]
# Only the bulk loaders consumed by split* and replaceDraft. The metadata
# store owns these snapshots. Keep the network reads and single-item watches.
REPLACEMENTS[FRONT / "modules/metadata-store/hooks/useLoadStaleMetadataEntities.ts"] = [
    (f"{query}\n              fetchPolicy: 'network-only',",
     f"{query}\n              fetchPolicy: 'no-cache',")
    for query in (
        "query: FIND_MANY_OBJECT_METADATA_ITEMS,",
        "query: FindAllRecordPageLayoutsDocument,",
        "query: FindAllRecordFormPageLayoutsDocument,",
        "query: FindAllViewsDocument,\n              variables: { viewTypes: INDEX_VIEW_TYPES },",
        "query: FindFieldsWidgetViewsDocument,\n              variables: { viewTypes: FIELDS_WIDGET_VIEW_TYPES },",
        "query: FindTableWidgetViewsDocument,\n              variables: { viewTypes: WIDGET_VIEW_TYPES },",
    )
]
REPLACEMENTS[FRONT / "index.tsx"] = [
    (
        "const renderApp = () => {",
        "import { preloadWorkspaceRoute } from '@/app/routing/JffWorkspaceRoutes';\n"
        "import { isCookieAuthActiveState } from '@/auth/states/isCookieAuthActiveState';\n"
        "import { jotaiStore } from '@/ui/utilities/state/jotai/jotaiStore';\n\n"
        "if (jotaiStore.get(isCookieAuthActiveState.atom)) {\n"
        "  preloadWorkspaceRoute(window.location.pathname);\n"
        "}\n\nconst renderApp = () => {",
    ),
]
# Share the preloaded components with the lazy outlets. No eager import of
# page code or application credentials in the public login bundle.
REPLACEMENTS[FRONT / "modules/metadata-store/components/MinimalMetadataGate.tsx"] = [
    (
        "export const MinimalMetadataGate = () => {",
        "import { JffWatchedLayoutId, useJffWorkspacePreload } from '@/app/routing/JffWorkspaceRoutes';\n\n"
        "export const MinimalMetadataGate = () => {\n  const watchedId = useJffWorkspacePreload();",
    ),
    (
        "      <Outlet />",
        "      <JffWatchedLayoutId.Provider value={watchedId}>\n"
        "        <Outlet />\n"
        "      </JffWatchedLayoutId.Provider>",
    ),
]
REPLACEMENTS[FRONT / "modules/page-layout/hooks/useBasePageLayout.ts"] = [
    (
        "import { useQuery } from '@apollo/client/react';",
        "import { useQuery } from '@apollo/client/react';\n"
        "import { useContext } from 'react';\n"
        "import { JffWatchedLayoutId } from '@/app/routing/JffWorkspaceRoutes';",
    ),
    (
        "  const shouldSkipQuery = isDefined(cachedRecordPageLayout);",
        "  const watchedId = useContext(JffWatchedLayoutId);\n"
        "  const shouldSkipQuery = isDefined(cachedRecordPageLayout);",
    ),
    (
        "    skip: shouldSkipQuery,",
        "    skip: shouldSkipQuery,\n"
        "    fetchPolicy: watchedId === pageLayoutId ? 'cache-only' : 'cache-and-network',",
    ),
]
ROUTE_PAGES = (
    ("object-record", "RecordIndexPage"),
    ("object-record", "RecordShowPage"),
    ("page-layout", "StandalonePageLayoutPage"),
)
REPLACEMENTS[FRONT / "modules/app/routing/utils/createWorkspaceRouteObjects.tsx"] = [
    (
        "\n\n".join(
            f"const {name} = lazy(() =>\n"
            f"  import('~/pages/{folder}/{name}').then((module) => ({{\n"
            f"    default: module.{name},\n  }})),\n);"
            for folder, name in ROUTE_PAGES
        ),
        "import { RecordIndexPage, RecordShowPage, StandalonePageLayoutPage } from '@/app/routing/JffWorkspaceRoutes';",
    ),
]
REPLACEMENTS[FRONT / "modules/page-layout/widgets/front-component/components/FrontComponentWidgetRenderer.tsx"] = [
    ("import { Suspense, lazy } from 'react';", "import { Suspense } from 'react';"),
    (
        """const FrontComponentRenderer = lazy(() =>
  import('@/front-components/components/FrontComponentRenderer').then(
    (module) => ({ default: module.FrontComponentRenderer }),
  ),
);""",
        "import { FrontComponentRenderer } from '@/app/routing/JffWorkspaceRoutes';",
    ),
]

# Revalidate the SDK alongside a known component on repeat navigation. Apollo
# keys the query by application. The fresh component is still required to mount.
REPLACEMENTS[FRONT / "modules/front-components/components/FrontComponentRenderer.tsx"] = [
    (
        "  frontComponent: ResolvedFrontComponent;",
        "  frontComponent: ResolvedFrontComponent;\n"
        "  sdkClientChecksums: Parameters<typeof getSdkClientUrls>[1];\n"
        "  sdkClientChecksumsLoading: boolean;",
    ),
    (
        "  const frontComponent = data?.frontComponent;",
        """  const frontComponent = data?.frontComponent;
  const { data: checksums, loading: checksumsLoading } = useQuery(
    GetApplicationSdkClientChecksumsDocument,
    {
      variables: { applicationId: frontComponent?.applicationId ?? '' },
      skip: !frontComponent?.usesSdkClient,
    },
  );""",
    ),
    (
        "          frontComponent={frontComponent}",
        "          frontComponent={frontComponent}\n"
        "          sdkClientChecksums={checksums?.applicationSdkClientChecksums}\n"
        "          sdkClientChecksumsLoading={checksumsLoading}",
    ),
    (
        "const FrontComponentRendererContent = ({\n  frontComponent,",
        "const FrontComponentRendererContent = ({\n  frontComponent,\n"
        "  sdkClientChecksums,\n  sdkClientChecksumsLoading,",
    ),
    (
        """  const { data: sdkClientChecksumsData, loading: sdkClientChecksumsLoading } =
    useQuery(GetApplicationSdkClientChecksumsDocument, {
      variables: { applicationId },
      skip: !usesSdkClient,
    });

  useOnApplicationSdkClientChecksumsUpdated({
    applicationId,
    skip: !usesSdkClient,
  });

  const sdkClientChecksums =
    sdkClientChecksumsData?.applicationSdkClientChecksums;

  const sdkClientUrls = useMemo(""",
        """  useOnApplicationSdkClientChecksumsUpdated({
    applicationId,
    skip: !usesSdkClient,
  });

  const sdkClientUrls = useMemo(""",
    ),
]

# The worker rewrites import specifiers with this same matcher. An unused
# module needs no network read. Preserve the two-string worker message format.
RENDERER = Path("packages/twenty-front-component-renderer/src")
REPLACEMENTS[RENDERER / "host/effect-components/FrontComponentWorkerEffect.tsx"] = [
    ("? fetchSdkClientSources({\n                sdkClientUrls,",
     "? fetchSdkClientSources({\n                componentSource,\n                sdkClientUrls,"),
]
REPLACEMENTS[RENDERER / "host/component-source/utils/fetchSdkClientSources.ts"] = [
    ("export const fetchSdkClientSources = async ({",
     "import { buildModuleImportContextPattern } from '@/utils/module-imports/buildModuleImportContextPattern';\n\n"
     "export const fetchSdkClientSources = async ({\n  componentSource,"),
    ("  sdkClientUrls: SdkClientUrls;", "  componentSource: string;\n  sdkClientUrls: SdkClientUrls;"),
    *[
        (f"    fetchJavaScriptModuleSourceText(sdkClientUrls.{key}, headers),",
         f"    buildModuleImportContextPattern('twenty-client-sdk/{key}').test(componentSource)\n"
         f"      ? fetchJavaScriptModuleSourceText(sdkClientUrls.{key}, headers) : '',")
        for key in ("core", "metadata")
    ],
]

REPLACEMENTS.setdefault(Path("packages/twenty-front/vite.config.ts"), []).extend([
    (
        "        output: {\n          plugins: [",
        '''        output: {
          // Collapse only the dependencies already required by index.html.
          // Keep routes, the side panel and optional widgets outside this group.
          codeSplitting: {
            groups: [{ name: 'startup', tags: ['$initial'] }],
          },
          plugins: [''',
    ),
    [
        "      outDir: 'build',",
        "      outDir: 'build',\n      // Record the real static/dynamic graph for reproducible CI comparisons.\n      manifest: true,"
    ]
])

# Both side-panel shells already render their content only when the panel opens.
# Keep the shells synchronous and defer the router and its page registry until then.
for panel, content in (
    ("side-panel/components/SidePanelForDesktop.tsx", "{shouldShowContent && <SidePanelRouter />}"),
    ("command-menu/components/CommandMenuForMobile.tsx", "<SidePanelRouter />"),
):
    REPLACEMENTS.setdefault(FRONT / "modules" / panel, []).extend([
        [
            "import { SidePanelRouter } from '@/side-panel/components/SidePanelRouter';",
            "import { LazySidePanelRouter } from '@/side-panel/components/LazySidePanelRouter';",
        ],
        [content, content.replace("<SidePanelRouter />", "<LazySidePanelRouter />")],
    ])
REPLACEMENTS.setdefault(FRONT / "modules/side-panel/components/__tests__/SidePanelForDesktop.test.tsx", []).append([
    "jest.mock('@/side-panel/components/SidePanelRouter', () => ({\n  SidePanelRouter:",
    "jest.mock('@/side-panel/components/LazySidePanelRouter', () => ({\n  LazySidePanelRouter:",
])

# Twenty 2.50 imports every widget before it knows which ones a page uses.
# Keep the switch, props, permissions and error boundary from upstream. Each
# native widget gets one shared lazy component, not a new one per render.
WIDGETS = FRONT / "modules/page-layout/widgets/components"
WIDGET_MODULES = (
    ("calendar", "CalendarWidget"),
    ("call-recording", "CallRecordingWidget"),
    ("chat", "ChatWidget"),
    ("chat-threads", "ChatThreadsWidget"),
    ("email-thread", "EmailThreadWidget"),
    ("emails", "EmailWidget"),
    ("field-rich-text", "FieldRichTextWidgetRenderer"),
    ("field", "FieldWidget"),
    ("fields", "FieldsWidget"),
    ("files", "FileWidget"),
    ("front-component", "FrontComponentWidgetRenderer"),
    ("graph", "GraphWidgetRenderer"),
    ("iframe", "IframeWidget"),
    ("message-campaign", "MessageCampaignBodyWidget"),
    ("notes", "NoteWidget"),
    ("standalone-rich-text", "StandaloneRichTextWidgetRenderer"),
    ("tasks", "TaskWidget"),
    ("timeline", "TimelineWidget"),
    ("workflow", "WorkflowRunWidget"),
    ("workflow", "WorkflowVersionWidget"),
    ("record-table", "RecordTableWidgetRenderer"),
    ("workflow", "WorkflowWidget"),
)


def widget_imports():
    original, eager, deferred = [], [], []
    for folder, name in WIDGET_MODULES:
        module = f"@/page-layout/widgets/{folder}/components/{name}"
        statement = f"import {{ {name} }} from '{module}';"
        original.append(statement)
        # Front components and rich text already load their content lazily.
        # An iframe has no heavy dependencies to defer.
        if folder in ("front-component", "field-rich-text", "standalone-rich-text", "iframe"):
            eager.append(statement)
        elif folder == "graph":
            eager.append("import { GraphWidgetRenderer } from '@/app/routing/JffWorkspaceRoutes';")
        else:
            deferred.append(
                f"const {name} = lazy(() =>\n"
                f"  import('{module}').then((module) => ({{ default: module.{name} }})),\n"
                ");"
            )
    widget_type = "import { WidgetType } from '~/generated-metadata/graphql';"
    return (
        "\n".join([*original, widget_type]),
        "\n".join(["import { lazy } from 'react';", *eager, widget_type, "", *deferred]),
    )


REPLACEMENTS[WIDGETS / "WidgetContentRenderer.tsx"] = [widget_imports()]
REPLACEMENTS[WIDGETS / "WidgetCardShell.tsx"] = [
    (
        "import { type MouseEvent } from 'react';",
        "import { Suspense, type MouseEvent } from 'react';\n"
        "import { WidgetSkeletonLoader } from '@/page-layout/widgets/components/WidgetSkeletonLoader';",
    ),
    (
        "              <WidgetContentRenderer widget={widget} />",
        "              <Suspense fallback={<WidgetSkeletonLoader />}>\n"
        "                <WidgetContentRenderer widget={widget} />\n"
        "              </Suspense>",
    ),
]


def replace_once(text: str, old: str, new: str, path: Path) -> str:
    if text.count(new) == 1:
        return text
    if text.count(old) != 1:
        raise ValueError(f"{path}: incompatible upstream anchor: {old[:100]!r}")
    return text.replace(old, new, 1)


def apply(source: Path) -> None:
    planned = {}
    for relative, replacements in REPLACEMENTS.items():
        path = source / relative
        original = path.read_text(encoding="utf-8")
        modified = original
        for old, new in replacements:
            modified = replace_once(modified, old, new, relative)
        planned[path] = modified

    for filename in OVERLAYS:
        overlay = (ROOT / "branding/frontend" / filename).read_text(encoding="utf-8")
        target = source / COMPONENT.parent / filename
        if target.exists() and target.read_text(encoding="utf-8") != overlay:
            raise ValueError(f"{target}: refusing to overwrite an existing component")
        planned[target] = overlay

    for folder, filename in (
        ("backend", "WorkspaceBrandingStore.ts"),
        ("frontend", "WorkspaceBrandingConfig.ts"),
        ("backend", "sanitizeBrandingPng.ts"),
        ("backend", "serveWorkspaceBranding.ts"),
        ("backend", "immutableFrontendAssets.ts"),
    ):
        overlay = (ROOT / "branding" / folder / filename).read_text(encoding="utf-8")
        target = source / SERVER / filename
        if target.exists() and target.read_text(encoding="utf-8") != overlay:
            raise ValueError(f"{target}: refusing to overwrite an existing component")
        planned[target] = overlay

    target = source / FRONT / "modules/navigation-menu-item/edit/components/JffNavigationItemAppearanceEditor.tsx"
    overlay = (ROOT / "branding/frontend/JffNavigationItemAppearanceEditor.tsx").read_text(encoding="utf-8")
    if target.exists() and target.read_text(encoding="utf-8") != overlay:
        raise ValueError(f"{target}: refusing to overwrite an existing component")
    planned[target] = overlay

    for filename, relative in (
        ("useWorkspaceBrowserIdentity.ts", FRONT / "modules/app/hooks"),
        ("SettingsWorkspaceBranding.tsx", FRONT / "pages/settings/general"),
        ("JffMobileNavigation.tsx", FRONT / "modules/navigation/components"),
        ("JffWorkspaceRoutes.ts", FRONT / "modules/app/routing"),
        ("LazySidePanelRouter.tsx", FRONT / "modules/side-panel/components"),
    ):
        target = source / relative / filename
        overlay = (ROOT / "branding/frontend" / filename).read_text(encoding="utf-8")
        if target.exists() and target.read_text(encoding="utf-8") != overlay:
            raise ValueError(f"{target}: refusing to overwrite an existing component")
        planned[target] = overlay

    for path, content in planned.items():
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(content, encoding="utf-8")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    args = parser.parse_args()
    apply(args.source.resolve())
    print("Workspace login branding overlay applied.")
