#!/usr/bin/env python3
"""Apply a checked, presentation-only workspace branding overlay to Twenty."""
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
    "WorkspaceLoginFrame.tsx",
)

SERVER = Path("packages/twenty-server/src/engine/core-modules/workspace")
RESOLVER = SERVER / "workspace.resolver.ts"

REPLACEMENTS = {
    RESOLVER: [
        (
            "import assert from 'assert';",
            "import assert from 'assert';\n"
            "import { WorkspaceBrandingStore } from './WorkspaceBrandingStore';",
        ),
        (
            "export class WorkspaceResolver {\n",
            "export class WorkspaceResolver {\n  private readonly jffBrandingStore = new WorkspaceBrandingStore('/app/packages/twenty-server/dist/front/jff-branding-managed');\n\n  @Query(() => String, { nullable: true })\n  @UseGuards(\n    AuthPrincipalGuard({\n      userSession: { standard: true, impersonated: false, playground: false, workspaceAgnostic: false },\n      apiKey: false, oauthClient: false, application: false,\n    }),\n    SettingsPermissionGuard(PermissionFlagType.WORKSPACE),\n  )\n  async getWorkspaceBranding(@AuthWorkspace() workspace: WorkspaceEntity) {\n    return await this.jffBrandingStore.read(workspace.id);\n  }\n\n  @Mutation(() => String)\n  @UseGuards(\n    AuthPrincipalGuard({\n      userSession: { standard: true, impersonated: false, playground: false, workspaceAgnostic: false },\n      apiKey: false, oauthClient: false, application: false,\n    }),\n    SettingsPermissionGuard(PermissionFlagType.WORKSPACE),\n  )\n  async updateWorkspaceBranding(\n    @AuthWorkspace() workspace: WorkspaceEntity,\n    @Args('document', { type: () => String }) document: string,\n  ) {\n    return await this.jffBrandingStore.write(workspace.id, document);\n  }\n\n  @Mutation(() => String)\n  @UseGuards(\n    AuthPrincipalGuard({\n      userSession: { standard: true, impersonated: false, playground: false, workspaceAgnostic: false },\n      apiKey: false, oauthClient: false, application: false,\n    }),\n    SettingsPermissionGuard(PermissionFlagType.WORKSPACE),\n  )\n  async resetWorkspaceBranding(@AuthWorkspace() workspace: WorkspaceEntity) {\n    return await this.jffBrandingStore.reset(workspace.id);\n  }\n\n",
        ),
    ],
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

    for path, content in planned.items():
        path.write_text(content, encoding="utf-8")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    args = parser.parse_args()
    apply(args.source.resolve())
    print("Workspace login branding overlay applied.")
