import React, { Suspense, lazy } from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router";
import "./styles/index.css";
import "./dentist/styles/index.css";
import "./styles/contrast.css";

const PublicApp = lazy(() => import("./app/App"));
const AdminApp = lazy(() => import("./admin/app/App"));
const DentistApp = lazy(() => import("./dentist/app/App"));

function RouteFallback() {
  return <div className="min-h-screen bg-black" />;
}

function BackgroundModeSync() {
  const location = useLocation();

  React.useEffect(() => {
    const isAdmin = location.pathname.startsWith("/admin");
    const isLanding = location.pathname === "/";
    document.body.dataset.appBackground = isLanding ? "landing" : "glass";
    document.body.dataset.appMode = isAdmin ? "admin" : "patient";
    return () => {
      delete document.body.dataset.appBackground;
      delete document.body.dataset.appMode;
    };
  }, [location.pathname]);

  return null;
}

function AppShell() {
  return (
    <Suspense fallback={<RouteFallback />}>
      <BrowserRouter>
        <BackgroundModeSync />
        <Routes>
          <Route path="/admin/*" element={<AdminApp />} />
          <Route path="/dentist/*" element={<DentistApp />} />
          <Route path="/*" element={<PublicApp />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </Suspense>
  );
}

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <AppShell />
  </React.StrictMode>,
);
