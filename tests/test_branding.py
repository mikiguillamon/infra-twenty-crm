import importlib.util
import re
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
            anchors = [
                old for old, _ in changes
                for _ in range(branding.replacement_count(relative, old))
            ]
            path.write_text("\n".join(anchors), encoding="utf-8")

    def test_server_identity_and_localized_invitation_are_installed_together(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            self.fixture(root)
            branding.apply(root)
            page = (root / branding.FRONT.parent / "index.html").read_text()
            self.assertIn("<title>CRM</title>", page)
            self.assertNotIn("social-card", page)
            service = (root / branding.WEB / "frontend.service.ts").read_text()
            self.assertIn("allowedFileFolders: [FileFolder.CorePicture]", service)
            self.assertIn("renderIdentity(template, workspace, origin)", service)
            self.assertIn("serveIdentity(response, request.path, workspace", service)
            invitation = (root / branding.INVITATION_SERVICE).read_text()
            self.assertIn("const subject = getInvitationTitle(", invitation)
            self.assertNotIn("via Twenty", invitation)
            self.assertNotIn("WhatIsTwenty", (root / branding.INVITE).read_text())
            self.assertEqual(branding.invitation_messages("es-ES")[0],
                             "Únete al workspace de {workspaceName}")

    def test_new_email_locale_requires_invitation_copy(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            self.fixture(root)
            catalogs = root / branding.EMAILS / "locales"
            (catalogs / "pseudo-en.po").touch()
            (catalogs / "new.po").touch()
            with self.assertRaisesRegex(ValueError, "invitation locales"):
                branding.apply(root)
            self.assertFalse((root / branding.COMPONENT).exists())

    def test_admin_navigation_uses_the_current_membership(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            self.fixture(root)
            branding.apply(root)
            service = (root / branding.METADATA / "permissions/permissions.service.ts").read_text()
            self.assertIn("flatRole.universalIdentifier === STANDARD_ROLE.admin.universalIdentifier", service)
            self.assertIn("isWorkspaceAdmin: false", service)
            generated = (root / branding.GENERATED_METADATA).read_text()
            self.assertEqual(generated.count('"value":"isWorkspaceAdmin"'), 2)
            for path in ("users/hooks/useLoadCurrentUser.ts",
                         "metadata-store/effect-components/UserMetadataProviderInitialEffect.tsx"):
                self.assertIn("currentUserWorkspace.isWorkspaceAdmin === true",
                              (root / branding.MODULES / path).read_text())
            modes = (root / branding.MODULES / "navigation/hooks/useNavigationDrawerModes.ts").read_text()
            self.assertIn("mode !== NAVIGATION_DRAWER_TABS.SETTINGS || isWorkspaceAdmin", modes)
            self.assertIn("mode !== NAVIGATION_DRAWER_TABS.AI_CHAT_HISTORY || hasAiPermission", modes)
            toggle = (root / branding.MODULES / "side-panel/components/SidePanelToggleButton.tsx").read_text()
            self.assertIn("!useIsWorkspaceAdmin() ||", toggle)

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

    def test_startup_uses_signed_in_route_and_exact_permissions(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            self.fixture(root)
            branding.apply(root)
            front = root / branding.FRONT
            selector = (front / "modules/object-metadata/states/objectPermissionsByObjectMetadataIdSelector.ts").read_text()
            self.assertIn("areEqual: fastDeepEqual,", selector)
            entry = (front / "index.tsx").read_text()
            self.assertIn("jotaiStore.get(isCookieAuthActiveState.atom)", entry)
            self.assertLess(entry.index("preloadWorkspaceRoute("), entry.index("const renderApp ="))
            bulk = (front / "modules/metadata-store/hooks/useLoadStaleMetadataEntities.ts").read_text()
            self.assertEqual(bulk.count("fetchPolicy: 'no-cache'"), 6)
            main = (root / "packages/twenty-server/src/main.ts").read_text()
            self.assertLess(main.index("app.useBodyParser('json'"), main.index("jff-http/responses.cjs"))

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

    def test_startup_takes_priority_over_shared_icons(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            self.fixture(root)
            branding.apply(root)
            config = (root / branding.FRONT.parent / "vite.config.ts").read_text()
            self.assertIn("name: 'startup', tags: ['$initial'], priority: 1", config)
            self.assertIn("name: 'shared-icons', test: /@tabler[/]icons-react[/].*[/]icons[/]Icon/, minShareCount: 2", config)
            self.assertIn("manifest: true", config)
            self.assertNotIn("manualChunks:", config)

    def test_widget_modules_are_deferred_without_replacing_the_dispatcher(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            self.fixture(root)
            widgets = root / branding.WIDGETS
            renderer = widgets / "WidgetContentRenderer.tsx"
            original = renderer.read_text()
            dispatcher = "\nexport const WidgetContentRenderer = ({ widget }) => <TestWidget widget={widget} />;"
            renderer.write_text(original + dispatcher)
            branding.apply(root)
            patched = renderer.read_text()
            self.assertTrue(patched.endswith(dispatcher))
            imports = r"import \{ (\w+) \} from '(@/page-layout/widgets/[^']+)';"
            modules = dict(re.findall(imports, original))
            eager = dict(re.findall(imports, patched))
            self.assertEqual(set(eager), {
                "FrontComponentWidgetRenderer", "FieldRichTextWidgetRenderer",
                "StandaloneRichTextWidgetRenderer", "IframeWidget",
            })
            self.assertEqual(len(modules), 22)
            routes = (root / branding.FRONT / "modules/app/routing/JffWorkspaceRoutes.ts").read_text()
            self.assertEqual(patched.count(" = lazy("), len(modules) - len(eager) - 1)
            for name, path in modules.items():
                if name == "GraphWidgetRenderer":
                    self.assertIn(f"import('{path}')", routes)
                    self.assertIn("import { GraphWidgetRenderer } from '@/app/routing/JffWorkspaceRoutes'", patched)
                elif name in eager:
                    self.assertEqual(eager[name], path)
                else:
                    self.assertIn(f"const {name} = lazy(() =>\n  import('{path}').then("
                                  f"(module) => ({{ default: module.{name} }})),", patched)
            shell = (widgets / "WidgetCardShell.tsx").read_text()
            self.assertIn("<Suspense fallback={<WidgetSkeletonLoader />}>", shell)
            self.assertLess(shell.index("<Suspense"), shell.index("<WidgetContentRenderer"))
            self.assertLess(shell.index("<WidgetContentRenderer"), shell.index("</Suspense>"))

    def test_unknown_widget_import_aborts_before_writing(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            self.fixture(root)
            renderer = root / branding.WIDGETS / "WidgetContentRenderer.tsx"
            renderer.write_text(renderer.read_text().replace("GraphWidgetRenderer", "NewGraph"))
            shell = root / branding.WIDGETS / "WidgetCardShell.tsx"
            original = shell.read_text()
            with self.assertRaisesRegex(ValueError, "WidgetContentRenderer.tsx"):
                branding.apply(root)
            self.assertEqual(shell.read_text(), original)
            self.assertFalse((root / branding.COMPONENT).exists())


if __name__ == "__main__":
    unittest.main()
