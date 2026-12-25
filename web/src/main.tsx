import { AuthProvider, RequireAuth } from "@mre/auth-web";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import { App } from "./app";
import "./index.css";


createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <AuthProvider appName="Telemetry">
      <RequireAuth>
        <App />
      </RequireAuth>
    </AuthProvider>
  </StrictMode>,
);
