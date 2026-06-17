import { lazy, Suspense } from 'react';
import { createBrowserRouter, Navigate } from 'react-router';
import AdminLayout from './layout/AdminLayout';
import { ErrorBoundary, PageLoading } from '../shared/components/ErrorBoundary';

/* ── 路由级懒加载：每个页面独立 chunk，大幅减小首屏打包体积 ── */
const Login = lazy(() => import('./pages/Login'));
const Dashboard = lazy(() => import('./pages/Dashboard'));
const FraudCases = lazy(() => import('./pages/FraudCases'));
const Knowledge = lazy(() => import('./pages/Knowledge'));
const RiskRules = lazy(() => import('./pages/RiskRules'));
const Scenarios = lazy(() => import('./pages/Scenarios'));
const ChatManagement = lazy(() => import('./pages/ChatManagement'));
const RiskDetections = lazy(() => import('./pages/RiskDetections'));
const Reports = lazy(() => import('./pages/Reports'));
const Blacklist = lazy(() => import('./pages/Blacklist'));
const UserManagement = lazy(() => import('./pages/UserManagement'));
const Points = lazy(() => import('./pages/Points'));
const Badges = lazy(() => import('./pages/Badges'));
const Leaderboard = lazy(() => import('./pages/Leaderboard'));
const Settings = lazy(() => import('./pages/Settings'));
const Logs = lazy(() => import('./pages/Logs'));
const Dict = lazy(() => import('./pages/Dict'));
const ModelConfig = lazy(() => import('./pages/ModelConfig'));
const Sentiment = lazy(() => import('./pages/Sentiment'));
const SelfLearning = lazy(() => import('./pages/SelfLearning'));
const ActivityManagement = lazy(() => import('./pages/ActivityManagement'));
const Notifications = lazy(() => import('./pages/Notifications'));
const Prizes = lazy(() => import('./pages/Prizes'));
const CampusManagement = lazy(() => import('./pages/CampusManagement'));
const HelpManual = lazy(() => import('./pages/HelpManual'));


/** 统一包装：ErrorBoundary + Suspense */
function LazyPage({ Page }: { Page: React.LazyExoticComponent<React.ComponentType<unknown>> }) {
  return (
    <ErrorBoundary>
      <Suspense fallback={<PageLoading />}>
        <Page />
      </Suspense>
    </ErrorBoundary>
  );
}

export const adminRouter = createBrowserRouter([
  {
    path: '/admin/login',
    Component: () => (
      <ErrorBoundary>
        <Suspense fallback={<PageLoading />}>
          <Login />
        </Suspense>
      </ErrorBoundary>
    ),
  },
  {
    path: '/admin',
    Component: AdminLayout,
    children: [
      { index: true, Component: () => <LazyPage Page={Dashboard} /> },
      { path: 'fraud-cases', Component: () => <LazyPage Page={FraudCases} /> },
      { path: 'knowledge', Component: () => <LazyPage Page={Knowledge} /> },
      { path: 'risk-rules', Component: () => <LazyPage Page={RiskRules} /> },
      { path: 'scenarios', Component: () => <LazyPage Page={Scenarios} /> },
      { path: 'chat', Component: () => <LazyPage Page={ChatManagement} /> },
      { path: 'model-config', Component: () => <LazyPage Page={ModelConfig} /> },
      { path: 'sentiment', Component: () => <LazyPage Page={Sentiment} /> },
      { path: 'self-learning', Component: () => <LazyPage Page={SelfLearning} /> },
      { path: 'risk-detections', Component: () => <LazyPage Page={RiskDetections} /> },
      { path: 'reports', Component: () => <LazyPage Page={Reports} /> },
      { path: 'blacklist', Component: () => <LazyPage Page={Blacklist} /> },
      { path: 'users', Component: () => <LazyPage Page={UserManagement} /> },
      { path: 'points', Component: () => <LazyPage Page={Points} /> },
      { path: 'badges', Component: () => <LazyPage Page={Badges} /> },
      { path: 'leaderboard', Component: () => <LazyPage Page={Leaderboard} /> },
      { path: 'settings', Component: () => <LazyPage Page={Settings} /> },
      { path: 'logs', Component: () => <LazyPage Page={Logs} /> },
      { path: 'dict', Component: () => <LazyPage Page={Dict} /> },
      { path: 'activities', Component: () => <LazyPage Page={ActivityManagement} /> },
      { path: 'notifications', Component: () => <LazyPage Page={Notifications} /> },
      { path: 'prizes', Component: () => <LazyPage Page={Prizes} /> },
      { path: 'campuses', Component: () => <LazyPage Page={CampusManagement} /> },
      { path: 'help-manual', Component: () => <LazyPage Page={HelpManual} /> },
    ],
  },
  { path: '*', element: <Navigate to="/admin" replace /> },
]);
