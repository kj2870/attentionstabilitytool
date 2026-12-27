import { useEffect, useState } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import type { User } from "@supabase/supabase-js";
import Layout from "./components/Layout";
import InstallPrompt from "./components/InstallPrompt";
import UpdateBanner from "./components/UpdateBanner";
import HomePage from "./pages/HomePage";
import HistoryPage from "./pages/HistoryPage";
import PrivacyPage from "./pages/PrivacyPage";
import TermsPage from "./pages/TermsPage";
import AboutPage from "./pages/AboutPage";
import SessionPage from "./pages/SessionPage";
import OnboardingPage from "./pages/OnboardingPage";
import LoginPage from "./pages/LoginPage";
import InstructionsPage from "./pages/InstructionsPage";
import PublicPageNav from "./components/PublicPageNav";
import MeditationBackground from "./components/MeditationBackground";
import { supabase } from "./lib/supabase";
import { activateProfile, clearActiveProfile, syncHistory } from "./lib/storage";

// ---------------------------------------------------------------------------
// Routes rendered when the user is NOT authenticated.
// ---------------------------------------------------------------------------
function UnauthRoutes() {
  const location = useLocation();
  // Instructions, About, and Privacy are public — accessible
  // from the landing without requiring sign-in.
  const unauthPaths = [
    "/onboarding",
    "/foundations",
    "/login",
    "/instructions",
    "/about",
    "/philosophy",
    "/science",
    "/privacy",
    "/terms",
  ];

  if (!unauthPaths.includes(location.pathname)) {
    return <Navigate to="/onboarding" replace />;
  }

  // Show a minimal back-to-landing link on the long-form content pages, so
  // a curious pre-auth visitor isn't trapped without a way back.
  const showBack = ["/instructions", "/about", "/privacy", "/terms"].includes(
    location.pathname
  );

  return (
    <MeditationBackground>
      {showBack && <PublicPageNav />}
      <div className="route-fade-in">
        <Routes>
          <Route path="/foundations" element={<Navigate to="/instructions" replace />} />
          <Route path="/onboarding" element={<OnboardingPage />} />
          <Route path="/about" element={<AboutPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/instructions" element={<InstructionsPage />} />
          <Route path="/philosophy" element={<Navigate to="/about" replace />} />
          <Route path="/science" element={<Navigate to="/about" replace />} />
          <Route path="/privacy" element={<PrivacyPage />} />
          <Route path="/terms" element={<TermsPage />} />
          <Route path="*" element={<Navigate to="/onboarding" replace />} />
        </Routes>
      </div>
    </MeditationBackground>
  );
}

// ---------------------------------------------------------------------------
// Routes rendered when the user IS authenticated.
// ---------------------------------------------------------------------------
function AuthedRoutes({ accountId }: { accountId: string }) {
  return (
    <Layout>
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/session" element={<SessionPage accountId={accountId} />} />
        <Route path="/record" element={<HistoryPage accountId={accountId} />} />
        {/* Back-compat: old bookmarks to /history now resolve to /record. */}
        <Route path="/history" element={<Navigate to="/record" replace />} />
        <Route path="/instructions" element={<InstructionsPage />} />
        <Route path="/science" element={<Navigate to="/about" replace />} />
        <Route path="/philosophy" element={<Navigate to="/about" replace />} />
        <Route path="/privacy" element={<PrivacyPage />} />
        <Route path="/terms" element={<TermsPage />} />
        <Route path="/about" element={<AboutPage />} />
        <Route path="/onboarding" element={<Navigate to="/" replace />} />
        <Route path="/login" element={<Navigate to="/" replace />} />
        <Route path="/foundations" element={<Navigate to="/" replace />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Layout>
  );
}

// ---------------------------------------------------------------------------
// Root app — resolves Supabase session before rendering anything.
// ---------------------------------------------------------------------------
export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      const nextUser = session?.user ?? null;
      if (nextUser) activateProfile(nextUser.id);
      else clearActiveProfile();
      setUser(nextUser);
      setAuthReady(true);
    });
    return () => subscription.unsubscribe();
  }, []);

  const accountId = user?.id;
  useEffect(() => {
    if (!accountId) return;
    function sync() {
      if (accountId) void syncHistory(accountId).catch(() => {});
    }
    // Keep Supabase requests outside the synchronous auth callback.
    sync();
    window.addEventListener("online", sync);
    window.addEventListener("focus", sync);
    return () => {
      window.removeEventListener("online", sync);
      window.removeEventListener("focus", sync);
    };
  }, [accountId]);

  // Hold render until Supabase has resolved the initial session —
  // prevents a flash of the onboarding screen for logged-in users.
  if (!authReady) {
    return (
      <div
        style={{
          minHeight: "100dvh",
          background: "#0e0e10",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <div style={{ color: "#bfae97", fontSize: "18px", letterSpacing: "0.04em" }}>
          ·
        </div>
      </div>
    );
  }

  return (
    <>
      {accountId ? <AuthedRoutes key={accountId} accountId={accountId} /> : <UnauthRoutes />}
      <InstallPrompt />
      <UpdateBanner />
    </>
  );
}
