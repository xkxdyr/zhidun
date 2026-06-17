import { lazy, Suspense, type ComponentType, type LazyExoticComponent } from 'react';
import { createBrowserRouter } from 'react-router';
import Root from './components/layout/Root';
import { ErrorBoundary, PageLoading } from '../shared/components/ErrorBoundary';

/* ── 路由级懒加载 ── */
const Home = lazy(() => import('./components/pages/Home'));
const Chat = lazy(() => import('./components/pages/Chat'));
const Knowledge = lazy(() => import('./components/pages/Knowledge'));
const Scenarios = lazy(() => import('./components/pages/Scenarios'));
const Report = lazy(() => import('./components/pages/Report'));
const Profile = lazy(() => import('./components/pages/Profile'));
const Leaderboard = lazy(() => import('./components/pages/Leaderboard'));
const Tasks = lazy(() => import('./components/pages/Tasks'));
const BadgeWall = lazy(() => import('./components/pages/BadgeWall'));
const DataCenter = lazy(() => import('./components/pages/DataCenter'));
const UserLogin = lazy(() => import('./components/pages/UserLogin'));
const InviteLanding = lazy(() => import('./components/pages/InviteLanding'));
const PrizeExchange = lazy(() => import('./components/pages/PrizeExchange'));

/** 统一包装 */
function LazyPage({ Page }: { Page: LazyExoticComponent<ComponentType<unknown>> }) {
  return (
    <ErrorBoundary>
      <Suspense fallback={<PageLoading />}>
        <Page />
      </Suspense>
    </ErrorBoundary>
  );
}

export const router = createBrowserRouter([
  {
    path: '/invite',
    Component: () => <LazyPage Page={InviteLanding} />,
  },
  {
    path: '/login',
    Component: () => <LazyPage Page={UserLogin} />,
  },
  {
    path: '/',
    Component: Root,
    children: [
      { index: true, Component: () => <LazyPage Page={Home} /> },
      { path: 'chat', Component: () => <LazyPage Page={Chat} /> },
      { path: 'knowledge', Component: () => <LazyPage Page={Knowledge} /> },
      { path: 'scenarios', Component: () => <LazyPage Page={Scenarios} /> },
      { path: 'report', Component: () => <LazyPage Page={Report} /> },
      { path: 'profile', Component: () => <LazyPage Page={Profile} /> },
      { path: 'leaderboard', Component: () => <LazyPage Page={Leaderboard} /> },
      { path: 'tasks', Component: () => <LazyPage Page={Tasks} /> },
      { path: 'badges', Component: () => <LazyPage Page={BadgeWall} /> },
      { path: 'data', Component: () => <LazyPage Page={DataCenter} /> },
      { path: 'exchange', Component: () => <LazyPage Page={PrizeExchange} /> },
    ],
  },
]);
