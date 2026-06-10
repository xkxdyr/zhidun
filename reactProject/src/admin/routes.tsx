import { createBrowserRouter, Navigate } from 'react-router';
import AdminLayout from './layout/AdminLayout';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import FraudCases from './pages/FraudCases';
import Knowledge from './pages/Knowledge';
import RiskRules from './pages/RiskRules';
import Scenarios from './pages/Scenarios';
import ChatManagement from './pages/ChatManagement';
import RiskDetections from './pages/RiskDetections';
import Reports from './pages/Reports';
import Blacklist from './pages/Blacklist';
import UserManagement from './pages/UserManagement';
import Points from './pages/Points';
import Badges from './pages/Badges';
import Leaderboard from './pages/Leaderboard';
import Settings from './pages/Settings';
import Logs from './pages/Logs';
import Dict from './pages/Dict';
import ModelConfig from './pages/ModelConfig';
import Sentiment from './pages/Sentiment';
import SelfLearning from './pages/SelfLearning';
import ActivityManagement from './pages/ActivityManagement';
import Notifications from './pages/Notifications';

export const adminRouter = createBrowserRouter([
  { path: '/admin/login', Component: Login },
  {
    path: '/admin',
    Component: AdminLayout,
    children: [
      { index: true, Component: Dashboard },
      { path: 'fraud-cases', Component: FraudCases },
      { path: 'knowledge', Component: Knowledge },
      { path: 'risk-rules', Component: RiskRules },
      { path: 'scenarios', Component: Scenarios },
      { path: 'chat', Component: ChatManagement },
      { path: 'model-config', Component: ModelConfig },
      { path: 'sentiment', Component: Sentiment },
      { path: 'self-learning', Component: SelfLearning },
      { path: 'risk-detections', Component: RiskDetections },
      { path: 'reports', Component: Reports },
      { path: 'blacklist', Component: Blacklist },
      { path: 'users', Component: UserManagement },
      { path: 'points', Component: Points },
      { path: 'badges', Component: Badges },
      { path: 'leaderboard', Component: Leaderboard },
      { path: 'settings', Component: Settings },
      { path: 'logs', Component: Logs },
      { path: 'dict', Component: Dict },
      { path: 'activities', Component: ActivityManagement },
      { path: 'notifications', Component: Notifications },
    ],
  },
  { path: '*', element: <Navigate to="/admin" replace /> },
]);
