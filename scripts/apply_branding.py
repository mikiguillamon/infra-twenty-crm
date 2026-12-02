#!/usr/bin/env python3
"""Apply a small, deliberately checked presentation-only overlay to Twenty."""
import argparse
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
FRONT = Path("packages/twenty-front/src")
CONTENT = FRONT / "modules/auth/sign-in-up/components/SignInUpStandardContent.tsx"
PAGE = FRONT / "pages/auth/SignInUp.tsx"
COMPONENT = FRONT / "modules/auth/sign-in-up/components/WorkspaceLoginLogo.tsx"

REPLACEMENTS = {
    CONTENT: [
        (
            "import { Logo } from '@/auth/components/Logo';",
            "import { Logo } from '@/auth/components/Logo';\n"
            "import { WorkspaceLoginLogo } from '@/auth/sign-in-up/components/WorkspaceLoginLogo';",
        ),
        (
            "  workspacePublicData: PublicWorkspaceData | null;",
            "  workspacePublicData: PublicWorkspaceData | null;\n"
            "  isWorkspaceScope?: boolean;",
        ),
        (
            "  workspacePublicData,\n  signInUpForm,",
            "  workspacePublicData,\n  isWorkspaceScope = false,\n  signInUpForm,",
        ),
        (
            """        <Logo
          secondaryLogo={workspacePublicData?.logo}
          placeholder={workspacePublicData?.displayName}
          onClick={onClickOnLogo}
          to={AppPath.SignInUp}
        />""",
            """        {isWorkspaceScope ? (
          <WorkspaceLoginLogo
            logo={workspacePublicData?.logo}
            name={workspacePublicData?.displayName}
            onClick={onClickOnLogo}
          />
        ) : (
          <Logo
            secondaryLogo={workspacePublicData?.logo}
            placeholder={workspacePublicData?.displayName}
            onClick={onClickOnLogo}
            to={AppPath.SignInUp}
          />
        )}""",
        ),
    ],
    PAGE: [
        (
            "          workspacePublicData={workspacePublicData}\n          signInUpForm={signInUpForm}",
            "          workspacePublicData={workspacePublicData}\n"
            "          isWorkspaceScope={isOnAWorkspace && !isGlobalScope}\n"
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
    # Validate all inputs before changing any file. Unexpected upstream changes
    # fail the build instead of silently publishing an unbranded image.
    planned = {}
    for relative, replacements in REPLACEMENTS.items():
        path = source / relative
        original = path.read_text(encoding="utf-8")
        modified = original
        for old, new in replacements:
            modified = replace_once(modified, old, new, relative)
        planned[path] = modified

    overlay = (ROOT / "branding/frontend/WorkspaceLoginLogo.tsx").read_text(
        encoding="utf-8"
    )
    target = source / COMPONENT
    if target.exists() and target.read_text(encoding="utf-8") != overlay:
        raise ValueError(f"{COMPONENT}: refusing to overwrite an existing component")
    planned[target] = overlay

    for path, content in planned.items():
        path.write_text(content, encoding="utf-8")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    args = parser.parse_args()
    apply(args.source.resolve())
    print("Workspace login branding overlay applied.")
