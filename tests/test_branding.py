import importlib.util
import tempfile
import unittest
from pathlib import Path

MODULE = Path(__file__).resolve().parents[1] / "scripts/apply_branding.py"
spec = importlib.util.spec_from_file_location("apply_branding", MODULE)
branding = importlib.util.module_from_spec(spec)
spec.loader.exec_module(branding)


class BrandingOverlayTests(unittest.TestCase):
    def fixture(self, root):
        for relative, changes in branding.REPLACEMENTS.items():
            path = root / relative
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text("\n".join(old for old, _ in changes), encoding="utf-8")

    def test_overlay_is_scoped_and_idempotent(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            self.fixture(root)
            branding.apply(root)
            content = (root / branding.CONTENT).read_text()
            page = (root / branding.PAGE).read_text()
            self.assertIn("useBranding ? (", content)
            self.assertIn("<WorkspaceLoginFrame", content)
            self.assertIn("!isInvitation", content)
            for filename in branding.OVERLAYS:
                self.assertTrue((root / branding.COMPONENT.parent / filename).exists())
            self.assertIn("<WorkspaceLoginLogo", content)
            self.assertIn("<Logo", content)
            self.assertIn("isOnAWorkspace && !isGlobalScope", page)
            mobile = (root / branding.FRONT / "pages/mobile-home/MobileHomePage.tsx").read_text()
            self.assertIn("useWorkspaceBrandingState", mobile)
            self.assertIn('data-jff-mobile-navigation-loading="true"', mobile)
            self.assertLess(mobile.index("navigationMode === 'loading'"),
                            mobile.index("navigationMode === 'cards'"))
            self.assertIn("navigationMode !== 'loading' && hasAiPermission", mobile)
            favicon = (root / branding.FRONT / "modules/app/components/PageFavicon.tsx").read_text()
            title = (root / branding.FRONT / "modules/ui/utilities/page-title/components/PageTitle.tsx").read_text()
            drawer = (root / branding.FRONT / "modules/navigation/components/MainNavigationDrawerContent.tsx").read_text()
            item = (root / branding.FRONT / "modules/ui/navigation/navigation-drawer/components/NavigationDrawerItem.tsx").read_text()
            self.assertIn("useWorkspaceBrowserIdentity()", favicon)
            self.assertIn("workspaceName ?? props.title", title)
            self.assertIn("spaciousDesktopNavigation = !isMobile && isExpanded", drawer)
            self.assertIn("data-jff-desktop-sidebar", drawer)
            self.assertIn("[data-jff-desktop-sidebar='true'] &", item)
            self.assertTrue((root / branding.FRONT / "modules/app/hooks/useWorkspaceBrowserIdentity.ts").exists())
            labels = (root / branding.FRONT / "modules/navigation-menu-item/display/utils/getNavigationMenuItemLabel.ts").read_text()
            self.assertIn("if (item.name?.trim()) return item.name.trim();", labels)
            before = {p: p.read_bytes() for p in root.rglob("*") if p.is_file()}
            branding.apply(root)
            self.assertEqual(before, {p: p.read_bytes() for p in before})

    def test_incompatible_source_does_not_modify_other_files(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            self.fixture(root)
            content = root / branding.CONTENT
            original = content.read_bytes()
            (root / branding.PAGE).write_text("upstream changed")
            with self.assertRaises(ValueError):
                branding.apply(root)
            self.assertEqual(content.read_bytes(), original)
            self.assertFalse((root / branding.COMPONENT).exists())

    def test_refuses_to_overwrite_unrelated_component(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            self.fixture(root)
            (root / branding.COMPONENT).write_text("existing upstream component")
            with self.assertRaises(ValueError):
                branding.apply(root)
            self.assertEqual(
                (root / branding.COMPONENT).read_text(), "existing upstream component"
            )

    def test_side_panel_content_loads_only_when_its_shell_requests_it(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            self.fixture(root)
            branding.apply(root)
            modules = root / branding.FRONT / "modules"
            desktop = (modules / "side-panel/components/SidePanelForDesktop.tsx").read_text()
            mobile = (modules / "command-menu/components/CommandMenuForMobile.tsx").read_text()
            lazy_router = (modules / "side-panel/components/LazySidePanelRouter.tsx").read_text()
            self.assertIn("{shouldShowContent && <LazySidePanelRouter />}", desktop)
            self.assertIn("<LazySidePanelRouter />", mobile)
            self.assertNotIn("import { SidePanelRouter }", desktop + mobile)
            self.assertIn("import('@/side-panel/components/SidePanelRouter')", lazy_router)
            self.assertIn("<LazyRoute>", lazy_router)


if __name__ == "__main__":
    unittest.main()
