import { lazy, Suspense } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import AppLayout from "../components/layout/AppLayout";
import AuthPage from "../pages/AuthPage";
import PrivacyPolicy from "../pages/PrivacyPolicy";
import TermsOfService from "../pages/TermsOfService";
import About from "../pages/About";
import Contact from "../pages/Contact";
import Dashboard from "../pages/Dashboard";
import Accounts from "../pages/Accounts";
import CreditCards from "../pages/CreditCards";
import Transactions from "../pages/Transactions";
import Categories from "../pages/Categories";
import Budgets from "../pages/Budgets";
import Goals from "../pages/Goals";
import FriendsSavings from "../pages/FriendsSavings";
import Lending from "../pages/Lending";
import Borrowing from "../pages/Borrowing";
import Splits from "../pages/Splits";
import Billing from "../pages/Billing";
import Settings from "../pages/Settings";

// Lazy-load heavier analytics & editorial routes to shrink initial bundle size
const Calendar = lazy(() => import("../pages/Calendar"));
const Reports = lazy(() => import("../pages/Reports"));
const Investments = lazy(() => import("../pages/Investments"));
const Guides = lazy(() => import("../pages/Guides"));

function RouteFallback() {
  return (
    <div className="page-stack" aria-busy="true">
      <div className="panel" style={{ textAlign: "center", color: "var(--muted)" }}>
        Loading view…
      </div>
    </div>
  );
}

export default function App() {
  const { authLoading, canAccessApp } = useAuth();
  const { pathname } = useLocation();

  // Always expose public editorial and legal pages without login or loading spinners
  if (pathname === "/privacy") return <PrivacyPolicy />;
  if (pathname === "/terms") return <TermsOfService />;
  if (pathname === "/about") return <About />;
  if (pathname === "/contact") return <Contact />;
  if (pathname === "/guides" || pathname.startsWith("/guides/")) {
    return (
      <Suspense fallback={<RouteFallback />}>
        <Routes>
          <Route path="/guides" element={<Guides />} />
          <Route path="/guides/:slug" element={<Guides />} />
        </Routes>
      </Suspense>
    );
  }

  // Never block `/` with an empty session spinner — show public landing/login immediately
  if (authLoading || !canAccessApp) {
    return <AuthPage />;
  }

  return (
    <Suspense fallback={<RouteFallback />}>
      <Routes>
        <Route path="/privacy" element={<PrivacyPolicy />} />
        <Route path="/terms" element={<TermsOfService />} />
        <Route path="/guides" element={<Guides />} />
        <Route path="/guides/:slug" element={<Guides />} />
        <Route path="/about" element={<About />} />
        <Route path="/contact" element={<Contact />} />
        <Route element={<AppLayout />}>
          <Route index element={<Dashboard />} />
          <Route path="accounts" element={<Accounts />} />
          <Route path="credit-cards" element={<CreditCards />} />
          <Route path="transactions" element={<Transactions />} />
          <Route path="categories" element={<Categories />} />
          <Route path="budgets" element={<Budgets />} />
          <Route path="goals" element={<Goals />} />
          <Route path="friends-savings" element={<FriendsSavings />} />
          <Route path="lending" element={<Lending />} />
          <Route path="borrowing" element={<Borrowing />} />
          <Route path="splits" element={<Splits />} />
          <Route path="calendar" element={<Calendar />} />
          <Route path="reports" element={<Reports />} />
          <Route path="investments" element={<Investments />} />
          <Route path="billing" element={<Billing />} />
          <Route path="settings" element={<Settings />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </Suspense>
  );
}
