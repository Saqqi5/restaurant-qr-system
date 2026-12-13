import { useState } from "react";
import { Link } from "react-router-dom";
import { Browser } from "@capacitor/browser";
import SiteDrawer from "../components/SiteDrawer";
import { WhatsAppIcon, TelegramIcon } from "../components/BrandIcons";

// Contact page — opened from the menu's Contact item (and from anywhere
// else that links here). One place with every way to reach Saqlain:
// WhatsApp (icon + pre-written query, number never displayed — his
// 2026-12-13 order), Telegram, email, and the Saqlyn portfolio.
const WHATSAPP_NUMBER = "92317809485"; // 0317 8094845
const WHATSAPP_URL = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(
  "Hi! I have a query about the SAQLYN QR Restaurant Management System. Please share the details."
)}`;
const TELEGRAM_URL = "https://t.me/Saqlyndigital";
const EMAIL = "contact@saqlyn.com";
const PORTFOLIO_URL = "https://portfolio.saqlyn.com/";

async function openExternal(url) {
  if (url.startsWith("mailto:")) {
    window.location.href = url;
    return;
  }
  try {
    await Browser.open({ url });
  } catch (e) {
    window.open(url, "_blank", "noopener");
  }
}

const CONTACTS = [
  {
    icon: <WhatsAppIcon size={28} />,
    title: "WhatsApp",
    // No number shown (his order) — tapping opens WhatsApp with a
    // pre-written query about the QR restaurant management system.
    detail: "",
    text: "Fastest reply — message us about a plan, a demo, or support.",
    url: WHATSAPP_URL,
    primary: true,
  },
  {
    icon: <TelegramIcon size={28} />,
    title: "Telegram",
    detail: "@SAQLYNDIGITAL",
    text: "Message us on Telegram for sales and support.",
    url: TELEGRAM_URL,
    primary: false,
  },
  {
    icon: "✉️",
    title: "Email",
    detail: EMAIL,
    text: "Prefer email? Write to us about a plan, a demo, or support.",
    url: `mailto:${EMAIL}`,
    primary: false,
  },
  {
    icon: "🌐",
    title: "Saqlyn Digital Services",
    detail: "Our portfolio website",
    text: "See our other work — websites, QR systems, Google Ads and design.",
    url: PORTFOLIO_URL,
    primary: false,
  },
];

export default function ContactPage() {
  const [menuOpen, setMenuOpen] = useState(false);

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
        <p className="section-label">Contact Us</p>
        <h1 className="section-title">Talk to us</h1>
        <p className="gs-sub">
          Questions about a plan, a demo, or support for your restaurant?
          Reach us on WhatsApp, Telegram or email — or see our other work
          on the Saqlyn portfolio.
        </p>

        <div className="contact-list">
          {CONTACTS.map((c) => (
            <button
              key={c.title}
              type="button"
              className={`contact-card${c.primary ? " primary" : ""}`}
              onClick={() => openExternal(c.url)}
            >
              <span className="contact-icon">{c.icon}</span>
              <span className="contact-body">
                <span className="contact-title">{c.title}</span>
                {c.detail ? <span className="contact-detail">{c.detail}</span> : null}
                <span className="contact-text">{c.text}</span>
              </span>
              <span className="contact-arrow">↗</span>
            </button>
          ))}
        </div>

        <p className="gs-sub" style={{ marginTop: 28 }}>
          Want a plan for your restaurant? It takes 2 minutes —{" "}
          <Link to="/get-started" className="contact-inline-link">Buy a plan</Link>.
        </p>
      </div>
    </div>
  );
}
