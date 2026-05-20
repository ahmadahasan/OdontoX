import React, { Suspense, lazy } from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter, Navigate, Route, Routes } from "react-router";
import "./styles/index.css";
import "./admin/styles/index.css";
import "./dentist/styles/index.css";
import "./styles/contrast.css";

const PublicApp = lazy(() => import("./app/App"));
const AdminApp = lazy(() => import("./admin/app/App"));
const DentistApp = lazy(() => import("./dentist/app/App"));

function RouteFallback() {
  return <div className="min-h-screen bg-white" />;
}

function AppShell() {
  return (
    <Suspense fallback={<RouteFallback />}>
      <BrowserRouter>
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
