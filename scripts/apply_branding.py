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
            """  const branding = useWorkspaceBranding(isWorkspaceScope && workspacePublicData !== null);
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

    for path, content in planned.items():
        path.write_text(content, encoding="utf-8")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    args = parser.parse_args()
    apply(args.source.resolve())
    print("Workspace login branding overlay applied.")
