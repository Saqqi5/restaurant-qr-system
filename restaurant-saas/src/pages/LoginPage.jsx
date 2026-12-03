import { useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { Capacitor, registerPlugin } from "@capacitor/core";
import { useAuth } from "../contexts/AuthContext";
import LoginDrawer from "../components/LoginDrawer";
import Aurora from "../components/react-bits/Aurora/Aurora";
import SplitText from "../components/react-bits/SplitText/SplitText";
import FadeContent from "../components/react-bits/FadeContent/FadeContent";

// Native Autofill plugin (registered in MainActivity): commit() asks
// Android to show the Google "Save password?" prompt after a successful
// sign-in. On the website (or if the plugin is missing) this is a no-op.
const Autofill = Capacitor.isNativePlatform() ? registerPlugin("Autofill") : null;

const ROLE_REDIRECTS = {
  super_admin: "/admin/super",
  general_admin: "/admin/restaurant",
  branch_manager: "/admin/restaurant",
  kitchen: "/admin/kitchen",
  cash_counter: "/admin/cash",
  server: "/admin/server",
};

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [logoFailed, setLogoFailed] = useState(false);
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const isNative = Capacitor.isNativePlatform();

  async function handleLogin(e) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const { profile } = await login(email, password);
      // Tell Android the credentials are good — show the Google
      // "Save password?" prompt. Never blocks the login itself.
      try { await Autofill?.commit(); } catch (e) { /* autofill unavailable */ }
      // Land on this role's own dashboard. A saved "from" page is honoured
      // ONLY inside the user's own area (e.g. /admin/super/orders for the
      // super admin) — a "from" pointing at another role's dashboard (left
      // over from the previous login, e.g. /admin/server) used to win and,
      // with the super-admin bypass in ProtectedRoute, open that staff
      // dashboard for the super admin instead of /admin/super.
      const home = ROLE_REDIRECTS[profile?.role] || "/";
      const fromPath = location.state?.from?.pathname;
      const redirect = fromPath && (fromPath === home || fromPath.startsWith(home + "/")) ? fromPath : home;
      navigate(redirect, { replace: true });
    } catch (err) {
      // login() throws a plain message for an expired trial (thrown only
      // AFTER a successful sign-in, so it leaks nothing). A real wrong
      // password comes back as a Firebase error (with a code) and keeps
      // the generic message.
      setError(err?.code ? "Invalid email or password. Please try again." : (err?.message || "Invalid email or password. Please try again."));
    }
    setLoading(false);
  }

  // When the keyboard opens, bring the tapped field up above it: scroll
  // it into the middle of the visible area once the keyboard has settled.
  function scrollFieldIntoView(e) {
    const el = e.target;
    setTimeout(() => {
      try { el.scrollIntoView({ behavior: "smooth", block: "center" }); } catch (err) { /* ignore */ }
    }, 350);
  }

  return (
    <div className="login-page">
      {/* Aurora glow behind the login card — SAQLYN green, slow and subtle */}
      <div className="login-aurora" aria-hidden="true">
        <Aurora colorStops={["#20C997", "#0F3D3E", "#5EEAD4"]} amplitude={1.1} blend={0.5} speed={0.5} />
      </div>
      {/* The login page is the app's front door: a ☰ menu (Buy a Plan,
          Contact, About) lives here and ONLY here. "Back to home" is a
          website link — in the app "/" redirects straight back to login,
          so it is hidden there. */}
      <div className="login-topbar">
        <button className="login-menu-btn" onClick={() => setDrawerOpen(true)} aria-label="Open menu">
          ☰
        </button>
        {!isNative && <a href="/" className="login-back-link">← Back to home</a>}
      </div>
      <LoginDrawer open={drawerOpen} onClose={() => setDrawerOpen(false)} />
      <FadeContent blur duration={0.9} once className="login-card-wrap">
      <div className="login-card">
        <div className="login-logo">
          {logoFailed ? (
            <div className="login-logo-fallback">SAQLYN</div>
          ) : (
            <img
              src="/images/saqlyn-logo-tagline.png"
              alt="SAQLYN — Scan, Order, Pay"
              className="login-logo-img"
              onError={() => setLogoFailed(true)}
            />
          )}
          <p>Restaurant Management System</p>
        </div>

        <form onSubmit={handleLogin} className="login-form">
          <SplitText tag="h2" text="Staff Login" delay={40} duration={0.9} splitType="chars" textAlign="left" />

          {error && <div className="error-banner">{error}</div>}

          <div className="form-group">
            <label htmlFor="email">Email</label>
            <input
              id="email"
              name="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              onFocus={scrollFieldIntoView}
              placeholder="your@email.com"
              required
              autoComplete="username"
            />
          </div>

          <div className="form-group">
            <label htmlFor="password">Password</label>
            <input
              id="password"
              name="password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              onFocus={scrollFieldIntoView}
              placeholder="••••••••"
              required
              autoComplete="current-password"
            />
          </div>

          <button type="submit" className="btn-login" disabled={loading}>
            {loading ? <span className="spinner-sm" /> : "Sign In"}
          </button>
        </form>

        <div className="login-footer">
          Staff? Ask your restaurant admin for your login.
        </div>
        <div className="login-footer" style={{ marginTop: 8 }}>
          Forgot your password? Contact the administrator —{" "}
          <a href="https://t.me/Saqlyndigital" target="_blank" rel="noreferrer">
            Telegram @SAQLYNDIGITAL
          </a>
          .
        </div>
      </div>
      </FadeContent>
    </div>
  );
}
