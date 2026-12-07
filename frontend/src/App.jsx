import { useEffect } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import Layout from "./components/Layout";
import ProtectedRoute from "./components/ProtectedRoute";
import DashboardPage from "./pages/DashboardPage";
import ForgotPasswordPage from "./pages/ForgotPasswordPage";
import LandingPage from "./pages/LandingPage";
import LoginPage from "./pages/LoginPage";
import ResearchHistoryPage from "./pages/ResearchHistoryPage";
import ResearchStatusPage from "./pages/ResearchStatusPage";
import ResetPasswordPage from "./pages/ResetPasswordPage";
import SampleReportPage from "./pages/SampleReportPage";
import SignupPage from "./pages/SignupPage";
import VerifyEmailPage from "./pages/VerifyEmailPage";

function getPageTitle(pathname) {
  if (pathname === "/") {
    return "The Decision Desk | AI-Powered Investment Research";
  }
  if (pathname === "/login") return "Log In | The Decision Desk";
  if (pathname === "/signup") return "Sign Up | The Decision Desk";
  if (pathname === "/verify-email") return "Verify Email | The Decision Desk";
  if (pathname === "/forgot-password") return "Forgot Password | The Decision Desk";
  if (pathname === "/reset-password") return "Reset Password | The Decision Desk";
  if (pathname === "/dashboard") return "Dashboard | The Decision Desk";
  if (pathname === "/history") return "Research History | The Decision Desk";
  if (pathname === "/sample-report") return "Sample Report | The Decision Desk";
  if (pathname.startsWith("/research/")) return "Research Report | The Decision Desk";
  return "The Decision Desk | AI-Powered Investment Research";
}

export default function App() {
  const location = useLocation();

  useEffect(() => {
    document.title = getPageTitle(location.pathname);
  }, [location.pathname]);

  return (
    <Layout>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/sample-report" element={<SampleReportPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/signup" element={<SignupPage />} />
        <Route path="/verify-email" element={<VerifyEmailPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />
        <Route
          path="/dashboard"
          element={
            <ProtectedRoute>
              <DashboardPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/history"
          element={
            <ProtectedRoute>
              <ResearchHistoryPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/research/:id"
          element={
            <ProtectedRoute>
              <ResearchStatusPage />
            </ProtectedRoute>
          }
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Layout>
  );
}
