import { useQuery } from '@apollo/client/react';
import { type ComponentProps, createContext, createElement, useEffect, useSyncExternalStore } from 'react';
import { matchPath, useLocation } from 'react-router-dom';
import { AppPath } from 'twenty-shared/types';
import { MOBILE_VIEWPORT } from 'twenty-ui/theme';

import { useIsLogged } from '@/auth/hooks/useIsLogged';
import { FindOnePageLayoutDocument, PageLayoutType, WidgetType } from '~/generated-metadata/graphql';
import { lazyWithPreload } from '~/utils/lazyWithPreload';

export const DefaultLayout = lazyWithPreload(() =>
  import('@/app/components/DefaultLayout').then(module => ({ default: module.DefaultLayout })),
);
export const MainAppLayoutWithSidePanel = lazyWithPreload(() =>
  import('@/app/components/MainAppLayoutWithSidePanel').then(module => ({ default: module.MainAppLayoutWithSidePanel })),
);
export const MobileHomePage = lazyWithPreload(() =>
  import('~/pages/mobile-home/MobileHomePage').then(module => ({ default: module.MobileHomePage })),
);
export const RecordIndexPage = lazyWithPreload(() =>
  import('~/pages/object-record/RecordIndexPage').then(module => ({ default: module.RecordIndexPage })),
);
export const RecordShowPage = lazyWithPreload(() =>
  import('~/pages/object-record/RecordShowPage').then(module => ({ default: module.RecordShowPage })),
);
export const StandalonePageLayoutPage = lazyWithPreload(() =>
  import('~/pages/page-layout/StandalonePageLayoutPage').then(module => ({ default: module.StandalonePageLayoutPage })),
);
// This widget already has a loading fallback. Subscribe to its module so
// a late download can render immediately, without a second Suspense reveal.
// Only the module is shared. Each mount still loads its own application data.
type Renderer = typeof import('@/front-components/components/FrontComponentRenderer').FrontComponentRenderer;
let renderer: Renderer | undefined;
let rendererLoad: Promise<void> | undefined;
let loadFailure: { error: unknown } | undefined;
const preloadRenderer = () => rendererLoad ??= import('@/front-components/components/FrontComponentRenderer')
  .then(module => { renderer = module.FrontComponentRenderer; },
    error => { loadFailure = { error }; });
const subscribeRenderer = (notify: () => void) => {
  let subscribed = true;
  if (!renderer && !loadFailure) {
    void preloadRenderer().then(() => { if (subscribed) notify(); });
  }
  return () => { subscribed = false; };
};
const rendererSnapshot = () => renderer ?? loadFailure;

export const FrontComponentRenderer = (props: ComponentProps<Renderer>) => {
  const snapshot = useSyncExternalStore(subscribeRenderer, rendererSnapshot);
  if (!snapshot) return props.loadingFallback ?? null;
  if (typeof snapshot !== 'function') throw snapshot.error;
  return createElement(snapshot, props);
};

type GraphWidgetRendererProps = ComponentProps<
  typeof import('@/page-layout/widgets/graph/components/GraphWidgetRenderer').GraphWidgetRenderer
>;
export const GraphWidgetRenderer = lazyWithPreload<GraphWidgetRendererProps>(() =>
  import('@/page-layout/widgets/graph/components/GraphWidgetRenderer').then(module => ({ default: module.GraphWidgetRenderer })),
);

export const JffWatchedLayoutId = createContext<string | undefined>(undefined);

// Start code downloads while the locale and IndexedDB are being loaded.
// The session flag is only a hint. Never fetch data or tokens here.
export const preloadWorkspaceRoute = (pathname: string, inMainOutlet = false) => {
  const index = pathname === AppPath.Index;
  const mobileIndex = index && window.innerWidth <= MOBILE_VIEWPORT;
  const page = mobileIndex || matchPath(AppPath.Home, pathname) ? MobileHomePage
    : matchPath(AppPath.PageLayoutPage, pathname) ? StandalonePageLayoutPage
    : matchPath(AppPath.RecordIndexPage, pathname) ? RecordIndexPage
    : matchPath(AppPath.RecordShowPage, pathname) ? RecordShowPage
    : undefined;
  // At startup restrict the hint to known workspace URLs. Once the router
  // has matched the main outlet, all its pages need these two layouts.
  if (!page && !index && !inMainOutlet) return;
  DefaultLayout.preload();
  MainAppLayoutWithSidePanel.preload();
  page?.preload();
};

// Only the main outlet mounts this hook. The normal metadata and widget gates
// still own rendering, authorization and creation of application tokens.
export const useJffWorkspacePreload = () => {
  const logged = useIsLogged();
  const { pathname } = useLocation();
  const pageLayoutId = matchPath(AppPath.PageLayoutPage, pathname)?.params.pageLayoutId;
  const { data } = useQuery(FindOnePageLayoutDocument, {
    variables: { id: pageLayoutId ?? '' },
    skip: !logged || !pageLayoutId,
  });

  useEffect(() => {
    if (logged) preloadWorkspaceRoute(pathname, true);
  }, [logged, pathname]);

  const layout = data?.getPageLayout;
  useEffect(() => {
    if (!logged || !pageLayoutId || layout?.id !== pageLayoutId ||
        layout.type !== PageLayoutType.STANDALONE_PAGE) return;
    const uses = (type: WidgetType) => layout.tabs?.some(tab => tab.isActive &&
      tab.widgets?.some(widget => widget.isActive && widget.type === type));
    if (uses(WidgetType.FRONT_COMPONENT)) void preloadRenderer();
    if (uses(WidgetType.GRAPH)) GraphWidgetRenderer.preload();
  }, [logged, pageLayoutId, layout]);

  // Apollo watches this exact layout with cache-and-network for the lifetime
  // of the route. Nested consumers can subscribe without a second network read.
  return logged ? pageLayoutId : undefined;
};
