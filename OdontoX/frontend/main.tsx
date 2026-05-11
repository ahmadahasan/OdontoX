import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter, Navigate, Route, Routes } from "react-router";
import PublicApp from "./app/App";
import AdminApp from "./admin/app/App";
import DentistApp from "./dentist/app/App";
import "./styles/index.css";
import "./admin/styles/index.css";
import "./dentist/styles/index.css";
import "./styles/contrast.css";

function AppShell() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/admin/*" element={<AdminApp />} />
        <Route path="/dentist/*" element={<DentistApp />} />
        <Route path="/*" element={<PublicApp />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <AppShell />
  </React.StrictMode>,
);
