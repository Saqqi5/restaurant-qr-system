import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import SiteDrawer from "../components/SiteDrawer";
import { getAppBaseUrl } from "../config/tenantResolver";
import { useAuth } from "../contexts/AuthContext";
import { resetDemoForVisitor } from "../config/db";
import SplitText from "../components/react-bits/SplitText/SplitText";
import FadeContent from "../components/react-bits/FadeContent/FadeContent";
import QrCode from "../components/QrCode";

// Public live demo — REAL restaurants running on SAQLYN, not a video.
// The guided walkthrough below takes a visitor through the whole loop
// in four taps: order as a customer (no login), then Kitchen, Cashier
// and Admin — each opening already signed in as the demo staff, with no
// password to type. The demo logins stay listed underneath for anyone
// who prefers to sign in by hand.
//
// Separate space per visitor: every phone/browser is its own space — a
// customer sees only their own orders (see CustomerMenu), while staff see
// every order for the restaurant on any login (his 2026-12-03 order — no
// table lock, no per-browser staff filter). The "Reset demo"
// button clears a demo restaurant's orders (5-minute cooldown); the
// menu is restored to the default dishes. Demo accounts are flagged
// is_demo_user: they never appear in staff lists and can never remove
// staff. Visitor-added dishes are deleted automatically after 24 hours
// (cleanup script + cron). The super admin resets the demo
// (RestaurantCard "Reset demo") whenever it gets messy.
const APP_URL = getAppBaseUrl();
const TELEGRAM = "https://t.me/Saqlyndigital";

const DEMO_LOGINS = [
  { id: "lahori-admin", role: "Restaurant Admin", desc: "Menu, staff, settings & revenue", email: "demoadmin@lahoridastarkhwan.com", password: "Admin@123", to: "/admin/restaurant" },
  { id: "lahori-kitchen", role: "Kitchen", desc: "See orders & confirm them", email: "demokitchen@lahoridastarkhwan.com", password: "Kitchen@123", to: "/admin/kitchen" },
  { id: "lahori-cash", role: "Cashier", desc: "Verify payments & mark paid", email: "democash@lahoridastarkhwan.com", password: "Cash@123", to: "/admin/cash" },
  { id: "lahori-server", role: "Waiter", desc: "Take orders for a table", email: "demoserver@lahoridastarkhwan.com", password: "Server@123", to: "/admin/server" },
];

const BELLA_DEMO_LOGINS = [
  { id: "bella-admin", role: "Restaurant Admin", desc: "Menu, staff, settings & revenue", email: "demoadmin@bellaitalia.com", password: "Admin@123", to: "/admin/restaurant" },
  { id: "bella-kitchen", role: "Kitchen", desc: "See orders & confirm them", email: "demokitchen@bellaitalia.com", password: "Kitchen@123", to: "/admin/kitchen" },
  { id: "bella-cash", role: "Cashier", desc: "Verify payments & mark paid", email: "democash@bellaitalia.com", password: "Cash@123", to: "/admin/cash" },
  { id: "bella-server", role: "Waiter", desc: "Take orders for a table", email: "demoserver@bellaitalia.com", password: "Server@123", to: "/admin/server" },
];

const RESTAURANTS = [
  { key: "lahori", name: "Lahori Dastarkhwan", id: "demo_restaurant_002", currency: "Rs.", logins: DEMO_LOGINS },
  { key: "bella", name: "Bella Italia", id: "demo_restaurant_001", currency: "$", logins: BELLA_DEMO_LOGINS },
];

export default function DemoPage() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [copied, setCopied] = useState("");
  const [shownPass, setShownPass] = useState("");
  const [selectedKey, setSelectedKey] = useState("lahori");
  const [busyStep, setBusyStep] = useState("");
  const [autoError, setAutoError] = useState("");
  const [resetState, setResetState] = useState("idle");
  const [resetMsg, setResetMsg] = useState("");
  const { login, userProfile } = useAuth();
  const navigate = useNavigate();

  const selected = RESTAURANTS.find((r) => r.key === selectedKey) || RESTAURANTS[0];
  const menuUrl = `${APP_URL}/r/${selected.id}?table=1`;

  async function copy(text, key) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(key);
      setTimeout(() => setCopied(""), 2000);
    } catch {
      // Clipboard unavailable — the text stays visible and selectable.
    }
  }

  // One tap opens a staff dashboard, already signed in as that demo
  // role — no password to type. Already signed in as the same demo
  // account? Just go there.
  async function openAs(role) {
    const target = selected.logins.find((l) => l.role === role);
    if (!target) return;
    // Never hijack a real staff login: if someone is signed in with a
    // real (non-demo) account, opening a demo dashboard must NOT sign
    // them out and into a demo account — one login must never open
    // another (his 2026-12-03 order).
    if (userProfile && !userProfile.is_demo_user) {
      setAutoError(`You're signed in as ${userProfile.email} — sign out first to try the demo, or open it in another browser.`);
      return;
    }
    setAutoError("");
    setBusyStep(target.role);
    try {
      if (userProfile?.email !== target.email) await login(target.email, target.password);
      navigate(target.to);
    } catch (e) {
      setAutoError(e.message || "Could not sign in. Use the login details below instead.");
    } finally {
      setBusyStep("");
    }
  }

  async function resetDemo() {
    setResetState("busy");
    setResetMsg("");
    try {
      const result = await resetDemoForVisitor(selected.id);
      setResetState("done");
      setResetMsg(`Demo reset — fresh start. ${result.deletedOrders ?? 0} order(s) cleared.`);
    } catch (e) {
      setResetState("error");
      setResetMsg(e.message || "Could not reset the demo.");
    }
  }

  const steps = [
    {
      n: 1, title: "Order as a customer",
      text: `Scan the QR or open the menu — ${selected.name}, Table 1. No login, no app needed.`,
      action: (
        <>
          <QrCode className="demo-qr" value={menuUrl} alt={`QR code for the ${selected.name} demo menu`} size={240} />
          <div className="gs-actions">
            <a className="btn-primary" href={menuUrl}>Open demo menu →</a>
          </div>
        </>
      ),
    },
    {
      n: 2, title: "Kitchen confirms it",
      text: "One tap opens the Kitchen, already signed in as the demo cook. Press Confirm on your order and watch it move to Preparing.",
      action: (
        <div className="gs-actions">
          <button type="button" className="btn-primary" disabled={busyStep !== ""} onClick={() => openAs("Kitchen")}>
            {busyStep === "Kitchen" ? "Signing in…" : "Open Kitchen — no login needed →"}
          </button>
        </div>
      ),
    },
    {
      n: 3, title: "Cashier takes payment",
      text: "One tap opens the Cashier, already signed in. Mark your order paid (Cash) — no screenshot needed for the demo.",
      action: (
        <div className="gs-actions">
          <button type="button" className="btn-primary" disabled={busyStep !== ""} onClick={() => openAs("Cashier")}>
            {busyStep === "Cashier" ? "Signing in…" : "Open Cashier — no login needed →"}
          </button>
        </div>
      ),
    },
    {
      n: 4, title: "Admin sees everything",
      text: "One tap opens the Admin dashboard, already signed in. Your order is in history and Today's Revenue is updated.",
      action: (
        <div className="gs-actions">
          <button type="button" className="btn-primary" disabled={busyStep !== ""} onClick={() => openAs("Restaurant Admin")}>
            {busyStep === "Restaurant Admin" ? "Signing in…" : "Open Admin — no login needed →"}
          </button>
        </div>
      ),
    },
  ];

  return (
    <div className="landing">
      {/* Nav — same header as the homepage: ☰ menu (left), SAQLYN logo
          centered, Staff Login (right). The menu + login must never
          disappear on any page. */}
      <nav className="landing-nav">
        <button className="site-menu-btn" onClick={() => setMenuOpen((o) => !o)} aria-label={menuOpen ? "Close menu" : "Menu"}>
          {menuOpen ? "✕" : "☰"}
        </button>
        <Link to="/" className="nav-brand">
          <img src="/images/saqlyn-logo-tagline.png" alt="SAQLYN — Scan, Order, Pay" className="nav-logo" />
        </Link>
        <Link to="/login" className="nav-login"><span className="nav-login-full">Staff Login</span><span className="nav-login-short">Login</span></Link>
      </nav>
      <SiteDrawer open={menuOpen} onClose={() => setMenuOpen(false)} />

      <div className="gs-wrap">
        <p className="section-label">Live Demo</p>
        <SplitText tag="h1" className="section-title" text="Try the live demo" delay={40} duration={0.9} splitType="words" textAlign="left" />
        <p className="gs-sub">
          This is a real restaurant running on SAQLYN — not a video. Walk
          through the whole loop in four taps: order as a customer, then
          watch it move through the Kitchen, the Cashier and the Admin.
        </p>

        <FadeContent blur duration={0.8} once>
          <div className="demo-picker" style={{ display: "flex", gap: 12, flexWrap: "wrap", margin: "20px 0 8px" }}>
            {RESTAURANTS.map((r) => (
              <button
                key={r.key}
                type="button"
                className={r.key === selected.key ? "btn-primary" : "btn-secondary"}
                onClick={() => { setSelectedKey(r.key); setAutoError(""); setResetState("idle"); setResetMsg(""); }}
              >
                {r.name} · {r.currency}
              </button>
            ))}
          </div>
          <p className="form-hint">
            Private to your browser: you only ever see your own orders — even
            if other people are demoing right now. Use your browser&apos;s Back
            button to return here after each step.
          </p>

          <div className="demo-steps">
            {steps.map((s) => (
              <div className="demo-step" key={s.n}>
                <span className="demo-step-num">{s.n}</span>
                <div>
                  <strong>{s.title}</strong>
                  <p>{s.text}</p>
                  {s.action}
                </div>
              </div>
            ))}
          </div>

          {autoError && <div className="error-banner" style={{ marginTop: 12 }}>{autoError}</div>}

          <div className="gs-actions" style={{ marginTop: 20 }}>
            <button type="button" className="btn-secondary" disabled={resetState === "busy"} onClick={resetDemo}>
              {resetState === "busy" ? "Resetting…" : "↺ Reset demo"}
            </button>
            {resetMsg && <span className="form-hint" style={{ alignSelf: "center" }}>{resetMsg}</span>}
          </div>
          <p className="form-hint">
            Reset demo clears this restaurant&apos;s orders so the next visitor
            starts clean. The menu stays as it is.
          </p>
        </FadeContent>

        <div className="demo-grid">
          <div className="demo-card">
            <h2>👨‍🍳 Restaurant manager — run the restaurant</h2>
            <p className="demo-card-sub">{selected.name} — log in with any demo account and try its dashboard.</p>
            <p className="form-hint" style={{ marginBottom: 12 }}>
              ⏰ Anything you add or change here is deleted automatically after 24 hours.
            </p>
            {selected.logins.map((l) => (
              <div className="demo-login" key={l.id}>
                <div className="demo-login-head">
                  <strong>{l.role}</strong>
                  <span>{l.desc}</span>
                </div>
                <div className="demo-cred">
                  <code>{l.email}</code>
                  <button type="button" className="demo-copy" onClick={() => copy(l.email, `${l.id}-email`)}>
                    {copied === `${l.id}-email` ? "Copied ✓" : "Copy"}
                  </button>
                </div>
                <div className="demo-cred">
                  <code>{shownPass === l.id ? l.password : "••••••••"}</code>
                  <button type="button" className="demo-copy" onClick={() => setShownPass(shownPass === l.id ? "" : l.id)}>
                    {shownPass === l.id ? "Hide" : "Show"}
                  </button>
                  <button type="button" className="demo-copy" onClick={() => copy(l.password, `${l.id}-pass`)}>
                    {copied === `${l.id}-pass` ? "Copied ✓" : "Copy"}
                  </button>
                </div>
                <Link className="demo-open" to={l.to}>Open {l.role} dashboard →</Link>
              </div>
            ))}
            <p className="form-hint">
              Tip: pay at the counter — the cashier marks the order paid, so no
              screenshot is needed for the demo. Want to add your own dishes?
              Log in as Admin — we&apos;ll ask for your email &amp; WhatsApp first
              so we can follow up. Your dishes are deleted automatically after 24 hours.
            </p>
            <p className="form-hint" style={{ marginTop: 12 }}>
              Have your own restaurant and want SAQLYN for it?{" "}
              <Link to="/get-started">Buy a plan →</Link> or{" "}
              <a href={TELEGRAM} target="_blank" rel="noreferrer">contact the administrator</a>.
            </p>
          </div>
        </div>

        <div className="gs-actions" style={{ marginTop: 32 }}>
          <Link to="/get-started" className="btn-primary">Like it? Buy a plan →</Link>
          <a className="btn-secondary" href={TELEGRAM} target="_blank" rel="noreferrer">💬 Chat with us on Telegram</a>
        </div>
      </div>

      <footer className="landing-footer">
        <div className="footer-inner">
          <div>
            <div className="footer-brand">SAQLYN</div>
            <div className="footer-copy">© {new Date().getFullYear()} Saqlyn. All rights reserved.</div>
          </div>
          <div className="footer-links">
            <Link to="/" className="footer-link">Homepage</Link>
            <a href={TELEGRAM} target="_blank" rel="noreferrer" className="footer-link">💬 Telegram</a>
          </div>
        </div>
      </footer>
    </div>
  );
}
