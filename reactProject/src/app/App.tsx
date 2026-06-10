/* MARKER-MAKE-KIT-INVOKED */
import { RouterProvider } from 'react-router';
import { router } from './routes';
import { AppProvider } from './store/appStore';
import { ThemeProvider } from './store/themeStore';

export default function App() {
  return (
    <ThemeProvider>
      <AppProvider>
        <RouterProvider router={router} />
      </AppProvider>
    </ThemeProvider>
  );
}
