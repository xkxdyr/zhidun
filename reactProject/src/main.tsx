
import { createRoot } from "react-dom/client";
import App from "./app/App.tsx";
import AdminApp from "./admin/App.tsx";
import "./styles/index.css";

// Check if we're in admin mode via URL path
const isAdmin = window.location.pathname.startsWith('/admin');

createRoot(document.getElementById("root")!).render(isAdmin ? <AdminApp /> : <App />);
  