import { Link } from "react-router-dom";
import { scrollToSection } from "../utils/scrollToSection";
import { WhatsAppIcon, TelegramIcon } from "./BrandIcons";

const TELEGRAM = "https://t.me/Saqlyndigital";
// WhatsApp opens with a pre-written query about the QR system; the
// number itself is never displayed (his 2026-12-13 order).
const WHATSAPP = `https://wa.me/92317809485?text=${encodeURIComponent(
  "Hi! I have a query about the SAQLYN QR Restaurant Management System. Please share the details."
)}`;

// Shared premium footer for the public pages (landing, get-started, demo).
// Design reference (2026-12-13, footer.design): Lantern's CTA merged into
// the footer + Baseten's mint label bars over the link columns + a giant
// full-width wordmark as the closing anchor. Layout is borrowed, content
// is ours. Anchor links use /#features so they work from every page
// (App.jsx scrolls to the hash after navigation; scrollToSection covers
// the same-page repeat click on the landing page).
export default function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="site-footer-inner">
        {/* CTA row — the final call to action lives inside the footer */}
        <div className="site-footer-cta">
          <div>
            <h2 className="site-footer-cta-title">Ready to take orders by QR?</h2>
            <p className="site-footer-cta-sub">
              Set up your restaurant in minutes — 7-day free trial on any plan.
            </p>
          </div>
          <div className="site-footer-cta-btns">
            <Link to="/get-started" className="site-footer-btn-primary">Get Started →</Link>
            <Link to="/demo" className="site-footer-btn-secondary">Try Demo</Link>
          </div>
        </div>

        <div className="site-footer-divider" />

        {/* Link columns */}
        <div className="site-footer-cols">
          <div className="site-footer-col">
            <div className="site-footer-col-label">
              <span className="site-footer-label-bar" />
              Product
            </div>
            <Link to="/#features" className="site-footer-link" onClick={() => scrollToSection("features")}>Features</Link>
            <Link to="/#how-it-works" className="site-footer-link" onClick={() => scrollToSection("how-it-works")}>How It Works</Link>
            <Link to="/#pricing" className="site-footer-link" onClick={() => scrollToSection("pricing")}>Pricing</Link>
            <Link to="/demo" className="site-footer-link">Try Demo</Link>
            <Link to="/restaurants" className="site-footer-link">Order Online</Link>
          </div>
          <div className="site-footer-col">
            <div className="site-footer-col-label">
              <span className="site-footer-label-bar" />
              Company
            </div>
            <Link to="/get-started" className="site-footer-link">Get Started</Link>
            <Link to="/contact" className="site-footer-link">Contact</Link>
            <a href="https://portfolio.saqlyn.com" target="_blank" rel="noreferrer" className="site-footer-link">Portfolio</a>
          </div>
          <div className="site-footer-col">
            <div className="site-footer-col-label">
              <span className="site-footer-label-bar" />
              Support
            </div>
            <a href={WHATSAPP} target="_blank" rel="noreferrer" className="site-footer-link site-footer-link-icon">
              <WhatsAppIcon size={17} /> WhatsApp
            </a>
            <a href={TELEGRAM} target="_blank" rel="noreferrer" className="site-footer-link site-footer-link-icon">
              <TelegramIcon size={17} /> Telegram
            </a>
            <a href="mailto:contact@saqlyn.com" className="site-footer-link">contact@saqlyn.com</a>
            <Link to="/login" className="site-footer-link">Staff Login</Link>
          </div>
        </div>

        {/* Giant wordmark — the closing visual anchor */}
        <div className="site-footer-wordmark" aria-hidden="true">SAQLYN</div>

        {/* Bottom bar */}
        <div className="site-footer-bottom">
          <span>© {new Date().getFullYear()} Saqlyn. All rights reserved.</span>
          <span>
            Built by{" "}
            <a href="https://portfolio.saqlyn.com" target="_blank" rel="noreferrer" className="site-footer-link">
              Saqlain Mushtaq
            </a>
          </span>
        </div>
      </div>
    </footer>
  );
}
