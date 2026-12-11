import { LazyRoute } from '@/app/components/LazyRoute';
import { lazy } from 'react';

const SidePanelRouter = lazy(() =>
  import('@/side-panel/components/SidePanelRouter').then((module) => ({
    default: module.SidePanelRouter,
  })),
);

export const LazySidePanelRouter = () => (
  <LazyRoute>
    <SidePanelRouter />
  </LazyRoute>
);
