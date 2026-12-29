import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import AppLayout from "../components/layout/AppLayout";
import AuthPage from "../pages/AuthPage";
import PrivacyPolicy from "../pages/PrivacyPolicy";
import TermsOfService from "../pages/TermsOfService";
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
import Calendar from "../pages/Calendar";
import Reports from "../pages/Reports";
import Investments from "../pages/Investments";
import Billing from "../pages/Billing";
import Settings from "../pages/Settings";

export default function App() {
  const { authLoading, canAccessApp } = useAuth();
  const { pathname } = useLocation();

  // Always expose Privacy Policy and Terms of Service publicly (required for Google OAuth verification)
  if (pathname === "/privacy") return <PrivacyPolicy />;
  if (pathname === "/terms") return <TermsOfService />;

  if (authLoading) {
    return (
      <div className="auth-shell">
        <div className="ambient-sky" aria-hidden="true">
          <i />
          <i />
          <i />
        </div>
        <div className="auth-loading-card">
          <div className="brand-mark" aria-hidden="true">V</div>
          <p>Checking your Velora session…</p>
        </div>
      </div>
    );
  }

  if (!canAccessApp) {
    return <AuthPage />;
  }

  return (
    <Routes>
      <Route path="/privacy" element={<PrivacyPolicy />} />
      <Route path="/terms" element={<TermsOfService />} />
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
  );
}
