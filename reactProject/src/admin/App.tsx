import { RouterProvider } from 'react-router';
import { adminRouter } from './routes';
import { AdminThemeProvider } from './store/themeStore';
import { AdminAuthProvider } from './store/adminAuthStore';

export default function AdminApp() {
  return (
    <AdminAuthProvider>
      <AdminThemeProvider>
        <RouterProvider router={adminRouter} />
      </AdminThemeProvider>
    </AdminAuthProvider>
  );
}
