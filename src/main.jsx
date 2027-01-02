import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import ErrorBoundary from "./components/common/ErrorBoundary";
import { AuthProvider } from "./context/AuthContext";
import { SubscriptionProvider } from "./context/SubscriptionContext";
import { AppProvider } from "./context/AppContext";
import CloudSyncBridge from "./components/auth/CloudSyncBridge";
import App from "./app/App";
import "./styles/variables.css";
import "./styles/global.css";
import "./styles/layout.css";
import "./styles/responsive.css";
import "./styles/unified-theme.css";
import "./styles/mobile-transactions.css";

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <ErrorBoundary>
      <BrowserRouter>
        <AuthProvider>
          <SubscriptionProvider>
            <AppProvider>
              <CloudSyncBridge />
              <App />
            </AppProvider>
          </SubscriptionProvider>
        </AuthProvider>
      </BrowserRouter>
    </ErrorBoundary>
  </React.StrictMode>
);
