import { createBrowserRouter } from 'react-router';
import Root from './components/layout/Root';
import Home from './components/pages/Home';
import Chat from './components/pages/Chat';
import Knowledge from './components/pages/Knowledge';
import Scenarios from './components/pages/Scenarios';
import Report from './components/pages/Report';
import Profile from './components/pages/Profile';
import Leaderboard from './components/pages/Leaderboard';
import Tasks from './components/pages/Tasks';
import BadgeWall from './components/pages/BadgeWall';
import DataCenter from './components/pages/DataCenter';
import UserLogin from './components/pages/UserLogin';

export const router = createBrowserRouter([
  {
    path: '/login',
    Component: UserLogin,
  },
  {
    path: '/',
    Component: Root,
    children: [
      { index: true, Component: Home },
      { path: 'chat', Component: Chat },
      { path: 'knowledge', Component: Knowledge },
      { path: 'scenarios', Component: Scenarios },
      { path: 'report', Component: Report },
      { path: 'profile', Component: Profile },
      { path: 'leaderboard', Component: Leaderboard },
      { path: 'tasks', Component: Tasks },
      { path: 'badges', Component: BadgeWall },
      { path: 'data', Component: DataCenter },
    ],
  },
]);
