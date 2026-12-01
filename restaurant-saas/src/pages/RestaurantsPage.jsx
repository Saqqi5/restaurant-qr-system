import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { getOrderableRestaurants } from "../config/db";
import { formatPrice } from "../utils/currency";
import RestaurantLogo from "../components/customer/RestaurantLogo";
import SiteDrawer from "../components/SiteDrawer";
import SpotlightCard from "../components/react-bits/SpotlightCard/SpotlightCard";
import FadeContent from "../components/react-bits/FadeContent/FadeContent";

/**
 * RestaurantsPage — the public "Order Online" directory (KFC-style).
 * Customers find a restaurant, open its menu, and order from home — no
 * QR code, no table, no account. Only real restaurants taking delivery
 * orders are listed (demos, frozen and inactive ones never appear).
 * Each card goes to the restaurant's delivery menu (?mode=delivery),
 * which skips the dine-in/delivery chooser.
 */
export default function RestaurantsPage() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [restaurants, setRestaurants] = useState(null);
  const [search, setSearch] = useState("");

  useEffect(() => {
    getOrderableRestaurants()
      .then(setRestaurants)
      .catch(() => setRestaurants([]));
  }, []);

  const q = search.trim().toLowerCase();
  const visible = (restaurants || []).filter((r) => {
    if (!q) return true;
    return [r.name, r.cuisine, r.tagline, r.city, r.address]
      .filter(Boolean)
      .some((v) => String(v).toLowerCase().includes(q));
  });

  return (
    <div className="landing">
      {/* Nav — same header as the homepage: ☰ menu (left), SAQLYN logo
          centered, Staff Login (right). */}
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
        <p className="section-label">Order Online</p>
        <h1 className="section-title">Restaurants near you</h1>
        <p className="gs-sub">
          Pick a restaurant, browse the menu with prices, add to your cart
          and order from home — no app, no account.
        </p>

        <div className="menu-search-row" style={{ maxWidth: 480, margin: "0 auto 24px" }}>
          <input
            type="search"
            className="menu-search-input"
            placeholder="🔍 Search restaurants… (name or cuisine)"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        {restaurants === null ? (
          <p className="gs-sub">Loading restaurants…</p>
        ) : visible.length === 0 ? (
          <div className="error-state">
            <div className="error-icon">🍽️</div>
            <h2>{q ? "No matching restaurant" : "No restaurants taking online orders yet"}</h2>
            <p>
              {q
                ? "Try a different name or cuisine."
                : "Check back soon — restaurants appear here as soon as they switch delivery on."}
            </p>
          </div>
        ) : (
          <FadeContent blur duration={1} once>
            <div className="demos-grid">
              {visible.map((r) => {
                const fee = Number(r.delivery_fee) || 0;
                const freeAbove = Number(r.free_delivery_above) || 0;
                return (
                  <SpotlightCard key={r.id} className="demo-card" spotlightColor="#20C997">
                    <div className="demo-card-head" style={{ background: r.theme }}>
                      <div className="demo-card-brand">
                        <RestaurantLogo restaurant={r} size={44} />
                        <div className="demo-card-name">{r.name}</div>
                      </div>
                      {r.cuisine && <div className="demo-card-cuisine">{r.cuisine}</div>}
                      {r.tagline && <div className="demo-card-tag">{r.tagline}</div>}
                    </div>
                    <div style={{ padding: "14px 18px", display: "flex", flexDirection: "column", gap: 8 }}>
                      <div style={{ fontSize: 13, color: "var(--color-muted)" }}>
                        🛵 {fee > 0 ? `Delivery fee ${formatPrice(fee, r.currency || "Rs.")}` : "Free delivery"}
                        {freeAbove > 0 ? ` · Free above ${formatPrice(freeAbove, r.currency || "Rs.")}` : ""}
                      </div>
                      {r.delivery_areas && (
                        <div style={{ fontSize: 13, color: "var(--color-muted)" }}>
                          📍 Delivers to: {r.delivery_areas}
                        </div>
                      )}
                      <Link to={`/r/${r.id}?mode=delivery`} className="btn-primary" style={{ textAlign: "center", textDecoration: "none", marginTop: 4 }}>
                        🛵 Order Online →
                      </Link>
                    </div>
                  </SpotlightCard>
                );
              })}
            </div>
          </FadeContent>
        )}
      </div>
    </div>
  );
}
