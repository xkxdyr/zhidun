/* MARKER-MAKE-KIT-INVOKED */
import { RouterProvider } from 'react-router';
import { router } from './routes';
import { AppProvider } from './store/appStore';
import { ThemeProvider } from './store/themeStore';
import GlobalSafetyMonitor from './components/GlobalSafetyMonitor';

export default function App() {
  return (
    <ThemeProvider>
      <AppProvider>
        <GlobalSafetyMonitor />
        <RouterProvider router={router} />
      </AppProvider>
    </ThemeProvider>
  );
}
