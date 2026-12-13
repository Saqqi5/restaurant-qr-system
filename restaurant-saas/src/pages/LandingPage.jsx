import { lazy, Suspense, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { getDocs } from "firebase/firestore";
import { getDemoRestaurants, menuCol, sortMenuItems } from "../config/db";
import { getAnnualSavings, getPlanPriceForPeriod } from "../config/plans";
import { formatPrice } from "../utils/currency";
import PlanPrice from "../components/PlanPrice";
import PlanFeatures, { PlanLimitsLine, SharedFeaturesStrip } from "../components/PlanFeatures";
import RestaurantLogo from "../components/customer/RestaurantLogo";
import SiteDrawer from "../components/SiteDrawer";
import SiteFooter from "../components/SiteFooter";
import GradientText from "../components/react-bits/GradientText/GradientText";
import SplitText from "../components/react-bits/SplitText/SplitText";
import FadeContent from "../components/react-bits/FadeContent/FadeContent";
import SpotlightCard from "../components/react-bits/SpotlightCard/SpotlightCard";
import { scrollToSection } from "../utils/scrollToSection";

// Three.js hero accent — lazy so `three` never enters the initial bundle.
const HeroThree = lazy(() => import("../components/landing/HeroThree"));

// Sales go through Telegram — restaurants contact Saqlain directly,
// and the administrator creates the restaurant (incl. the 7-day trial).
// New prospects start on the /get-started page instead: they pick a plan
// and leave their details, and the request lands in `signup_requests`.

export default function LandingPage() {
  const [demos, setDemos] = useState({});
  const [liveRestaurants, setLiveRestaurants] = useState(null);
  const [selectedPlan, setSelectedPlan] = useState(null);
  // Monthly / annual billing (his 2026-11-25 decision): annual is the
  // 12-month total at 10% off. The choice carries into Get Started.
  const [billingPeriod, setBillingPeriod] = useState("monthly");
  const [menuOpen, setMenuOpen] = useState(false);
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        // Only the sample demo restaurants are listed here. Customer
        // restaurants (sold the software) never appear on the homepage.
        const restaurants = await getDemoRestaurants();
        const byId = {};
        for (const r of restaurants) {
          const snap = await getDocs(menuCol(r.id));
          const items = sortMenuItems(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
          byId[r.id] = items.filter((i) => i.available !== false).slice(0, 4);
        }
        if (!cancelled) {
          setDemos(byId);
          // Newest first, so a newly added restaurant shows up at the top.
          setLiveRestaurants([...restaurants].sort((a, b) =>
            (b.created_at?.seconds || 0) - (a.created_at?.seconds || 0)));
        }
      } catch {
        // Public reads not available yet — cards still show, menu preview stays hidden
      }
    })();
    return () => { cancelled = true; };
  }, []);

  // Lenis smooth scroll — landing page only. Destroyed on unmount so the
  // rest of the app (menu, dashboards, login) keeps native scrolling.
  // Reduced-motion users keep native scroll.
  useEffect(() => {
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    let lenis = null;
    let rafId = 0;
    let cancelled = false;
    (async () => {
      const { default: Lenis } = await import("lenis");
      if (cancelled) return;
      lenis = new Lenis({ lerp: 0.1 });
      window.__lenis = lenis;
      const raf = (time) => {
        lenis.raf(time);
        rafId = requestAnimationFrame(raf);
      };
      rafId = requestAnimationFrame(raf);
    })();
    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
      lenis?.destroy();
      if (window.__lenis === lenis) delete window.__lenis;
    };
  }, []);

  // The demo cards keep their hand-written taglines. Only the two sample
  // demos are ever listed — customer restaurants are never shown here.
  // A demo whose restaurant no longer exists is hidden. Before the live
  // list loads, the demos show as before.
  const demoIds = DEMO_RESTAURANTS.map((d) => d.id);
  const listed = liveRestaurants === null
    ? DEMO_RESTAURANTS
    : DEMO_RESTAURANTS.filter((d) =>
        liveRestaurants.some((r) => r.id === d.id && r.active !== false));
  return (
    <div className="landing">
      {/* Nav — one ☰ menu button (left), SAQLYN logo centered, Staff Login (right) */}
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

      {/* Hero */}
      <section className="hero">
        <Suspense fallback={null}>
          <HeroThree />
        </Suspense>
        <div className="hero-content">
          <div className="hero-eyebrow">
            <span className="hero-eyebrow-dot" />
            QR-Based Restaurant Management System
          </div>
          <h1 className="hero-title">
            <SplitText tag="span" text="Scan. Order. Pay." delay={40} duration={1} splitType="chars" textAlign="left" />
            <span className="hero-accent">
              <GradientText colors={["#20C997", "#22D3EE", "#A7F3D0", "#5EEAD4", "#20C997"]} animationSpeed={4} variant="flow">
                Smart Dining Experience
              </GradientText>
            </span>
          </h1>
          <p className="hero-desc">
            Saqlyn transforms restaurants with QR-based ordering and seamless workflows.
            No apps, no queues — just scan and enjoy.
          </p>
          <div className="hero-ctas">
            <Link to="/get-started" className="btn-hero-primary">
              Get Started →
            </Link>
            <Link to="/demo" className="btn-hero-secondary">Try Demo</Link>
          </div>
          <div className="hero-trust">
            <span>💬 Questions? Chat with us on Telegram — two live demo restaurants below, try the full flow right now.</span>
          </div>
        </div>
        <div className="hero-visual">
          <div className="phone-mockup">
            <div className="phone-screen">
              <div className="mock-statusbar">
                <span>9:41</span>
                <span>●●● ○</span>
              </div>
              <div className="mock-header">
                <div className="mock-restaurant-name">Bella Italia</div>
                <div className="mock-table">Table 4</div>
              </div>
              <div className="mock-menu">
                {[
                  ["🍕", "Margherita Pizza", "$13.00"],
                  ["🍝", "Spaghetti Carbonara", "$14.50"],
                  ["🍰", "Tiramisu", "$6.50"],
                  ["🥖", "Bruschetta al Pomodoro", "$7.50"],
                ].map(([emoji, name, price], i) => (
                  <div key={i} className="mock-item">
                    <span className="mock-item-name">{emoji} {name}</span>
                    <span className="mock-item-price">{price}</span>
                    <button className="mock-add">+</button>
                  </div>
                ))}
              </div>
              <div className="mock-cart-bar">🛒 2 items · $19.50</div>
            </div>
          </div>
        </div>
      </section>

      {/* Demo Restaurants */}
      <FadeContent blur duration={1} once>
      <section id="demos" className="demos">
        <p className="section-label">Try It Live</p>
        <div style={{ textAlign: "center" }}><SplitText tag="h2" className="section-title" text="Our demo restaurants" delay={30} duration={0.9} splitType="chars" /></div>
        <div className="demos-grid">
          {listed.map((r) => {
            const items = demos[r.id] || [];
            return (
              <SpotlightCard key={r.id} className="demo-card" spotlightColor="#20C997">
                <div className="demo-card-head" style={{ background: r.theme }}>
                  <div className="demo-card-brand">
                    <RestaurantLogo restaurant={r} size={44} />
                    <div className="demo-card-name">{r.name}</div>
                  </div>
                  <div className="demo-card-cuisine">{r.cuisine}</div>
                  <div className="demo-card-tag">{r.tagline}</div>
                </div>
                {items.length > 0 && (
                  <div className="demo-items">
                    {items.map((item) => (
                      <div key={item.id} className="demo-item">
                        {item.image_url ? (
                          <img src={item.image_url} alt={item.name} className="demo-item-img" loading="lazy" />
                        ) : (
                          <div className="demo-item-emoji">{CATEGORY_EMOJI[item.category] || "🍽️"}</div>
                        )}
                        <div className="demo-item-info">
                          <div className="demo-item-name">{item.name}</div>
                          <div className="demo-item-price">{formatPrice(item.price, r.currency)}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
                <Link to={`/r/${r.id}?table=1`} className="demo-cta">View Full Menu →</Link>
              </SpotlightCard>
            );
          })}
        </div>
        <p className="demo-note">Scan any table QR in the restaurant to order — no app needed.</p>
      </section>
      </FadeContent>

      {/* Features */}
      <FadeContent blur duration={1} once>
      <section id="features" className="features">
        <p className="section-label">Why Saqlyn</p>
        <div style={{ textAlign: "center" }}><SplitText tag="h2" className="section-title" text="Everything your restaurant needs" delay={30} duration={0.9} splitType="chars" /></div>
        <div className="features-grid">
          {FEATURES.map((f, i) => (
            <SpotlightCard key={i} className="feature-card" spotlightColor="#20C997">
              <div className="feature-icon-wrap">{f.icon}</div>
              <h3>{f.title}</h3>
              <p>{f.desc}</p>
            </SpotlightCard>
          ))}
        </div>
      </section>
      </FadeContent>

      {/* How It Works — four-step sequence (motionin.design pattern, lightweight) */}
      <FadeContent blur duration={1} once>
      <section id="how-it-works" className="how-it-works">
        <p className="section-label">How It Works</p>
        <div style={{ textAlign: "center" }}><SplitText tag="h2" className="section-title" text="From scan to served in four steps" delay={30} duration={0.9} splitType="chars" /></div>
        <div className="steps-grid">
          {STEPS.map((s, i) => (
            <div key={i} className="step-card">
              <div className="step-num">{String(i + 1).padStart(2, "0")}</div>
              <div className="feature-icon-wrap">{s.icon}</div>
              <h3>{s.title}</h3>
              <p>{s.desc}</p>
            </div>
          ))}
        </div>
      </section>
      </FadeContent>

      {/* Pricing */}
      <FadeContent blur duration={1} once>
      <section id="pricing" className="pricing">
        <p className="section-label">Simple Pricing</p>
        <div style={{ textAlign: "center" }}><SplitText tag="h2" className="section-title" text="Choose your plan" delay={30} duration={0.9} splitType="chars" /></div>
        {/* Monthly / annual toggle — annual is 10% off the 12-month total */}
        <div className="billing-toggle" role="group" aria-label="Billing period">
          <button
            type="button"
            className={billingPeriod === "monthly" ? "active" : ""}
            onClick={() => setBillingPeriod("monthly")}
          >
            Monthly
          </button>
          <button
            type="button"
            className={billingPeriod === "annual" ? "active" : ""}
            onClick={() => setBillingPeriod("annual")}
          >
            Annual <span className="billing-save-badge">Save 10%</span>
          </button>
        </div>
        <SharedFeaturesStrip variant="landing" />
        <div className="pricing-grid">
          {PLANS.map((plan, i) => {
            const selected = selectedPlan === plan.key;
            return (
            <SpotlightCard
              key={i}
              className={`pricing-card ${plan.featured ? "featured" : ""} ${selected ? "selected" : ""}`}
              spotlightColor="#20C997"
              onClick={() => setSelectedPlan(plan.key)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setSelectedPlan(plan.key); } }}
            >
              {plan.featured && <div className="pricing-badge">MOST POPULAR</div>}
              <div className="pricing-plan">{plan.name}</div>
              <div className="pricing-price">
                <PlanPrice pkr={getPlanPriceForPeriod(plan.key, billingPeriod, null)} variant="landing" period={billingPeriod} />
              </div>
              <div className="pricing-period">{billingPeriod === "annual" ? "per year" : "per month"}</div>
              {billingPeriod === "annual" && (
                <div className="pricing-save">Save Rs. {getAnnualSavings(plan.key, null).toLocaleString("en-US")} a year</div>
              )}
              <PlanLimitsLine plan={plan.key} variant="landing" />
              <p className="pricing-desc">{plan.desc}</p>
              <PlanFeatures plan={plan.key} variant="landing" />
              {/* Trial label — visual only, NOT clickable; highlights when this plan is selected */}
              <div className={`btn-pricing ${selected ? "filled" : "outline"}`}>
                {plan.cta}
              </div>
              {selected && (
                <Link
                  to={`/get-started?plan=${plan.key}&period=${billingPeriod}`}
                  className="btn-pricing-continue"
                  onClick={(e) => e.stopPropagation()}
                >
                  Continue with {plan.name} →
                </Link>
              )}
            </SpotlightCard>
            );
          })}
        </div>
      </section>
      </FadeContent>

      {/* Footer */}
      <SiteFooter />
    </div>
  );
}

const DEMO_RESTAURANTS = [
  {
    id: "demo_restaurant_002",
    name: "Lahori Dastarkhwan",
    cuisine: "Pakistani • Desi",
    theme: "#2d6a4f",
    currency: "Rs.",
    tagline: "Biryani, Nihari, Karahi — asli Lahori zaiqa.",
  },
  {
    id: "demo_restaurant_001",
    name: "Bella Italia",
    cuisine: "Italian",
    theme: "#e85d04",
    currency: "$",
    tagline: "Pasta, Pizza and Tiramisu — classic Italian flavours.",
  },
];

const CATEGORY_EMOJI = {
  Desi: "🍛", BBQ: "🍖", Breads: "🥖", Starters: "🥗", Desserts: "🍰",
  Beverages: "🥤", Pasta: "🍝", Pizza: "🍕",
};

const STEPS = [
  {
    icon: "📷",
    title: "Scan the QR",
    desc: "The customer scans the table QR code. No app to install, no sign-up — the menu opens in seconds.",
  },
  {
    icon: "🍽️",
    title: "Browse & order",
    desc: "Photos, prices and promos on their own phone. They add dishes and place the order right from the table.",
  },
  {
    icon: "👨‍🍳",
    title: "Kitchen gets it live",
    desc: "The order appears instantly on the kitchen screen and at the counter, and its status flows back to the customer in real time.",
  },
  {
    icon: "💳",
    title: "Pay at the table",
    desc: "Bill with tip and split, paid from the phone or at the counter — no waiting around for the waiter.",
  },
];

const FEATURES = [
  {
    icon: "📱",
    title: "QR Code Ordering",
    desc: "Customers scan, browse, and order from their phone in seconds. Zero app downloads, zero friction.",
  },
  {
    icon: "⚡",
    title: "Live Kitchen Updates",
    desc: "Orders appear instantly on kitchen screens. Status updates flow back to customers in real time.",
  },
  {
    icon: "👥",
    title: "Multi-Role Dashboards",
    desc: "Dedicated views for kitchen, cash counter, and server — each with exactly the tools they need.",
  },
  {
    icon: "💳",
    title: "Fast Billing & Payments",
    desc: "Customers pay via EasyPaisa, JazzCash, or bank transfer and upload proof directly in the app.",
  },
  {
    icon: "🧾",
    title: "Tax & Discount Billing",
    desc: "Set your tax and discount rates once — every bill adds them up automatically, to the rupee.",
  },
  {
    icon: "🛎️",
    title: "Order Taker Mode",
    desc: "Staff take orders from the panel — pick a table, add dishes, and the kitchen gets it instantly.",
  },
  {
    icon: "🍽️",
    title: "Server Dashboard",
    desc: "Waiters see live table orders, take new ones, and keep every table moving.",
  },
  {
    icon: "📊",
    title: "Advanced Analytics",
    desc: "Live revenue, best sellers, and daily trends — see what's actually selling, not what you guess.",
  },
  {
    icon: "🎨",
    title: "Custom Logo & Branding",
    desc: "Your restaurant's own logo and colours on the menu, the receipts, and the staff panels.",
  },
  {
    icon: "🌐",
    title: "Custom Domain",
    desc: "Serve your menu on your own domain, like menu.yourrestaurant.com.",
  },
  {
    icon: "💾",
    title: "Data Kept Safe",
    desc: "Your orders and menu history stay available — never deleted, ready whenever you need them.",
  },
  {
    icon: "🛵",
    title: "Home Delivery",
    desc: "Customers order from home too — cash on delivery, a delivery fee, and live status from the kitchen to the doorstep.",
  },
  {
    icon: "🏪",
    title: "Multi-Branch",
    desc: "Run every branch from one login — switch branches instantly and see combined revenue across all of them.",
  },
  {
    icon: "🎉",
    title: "Promos & Discounts",
    desc: "Run percentage or flat promos, put any dish on a promotional price, and give per-order discounts — all on the bill automatically.",
  },
  {
    icon: "🪑",
    title: "Table Reservation",
    desc: "A table with an unpaid order stays reserved — no double seating, no confusion at the door.",
  },
  {
    icon: "🧾",
    title: "Receipts & KOT Printing",
    desc: "Print clean receipts for customers and kitchen order tickets for the kitchen, right from the dashboard.",
  },
  {
    icon: "📸",
    title: "Photo Menus",
    desc: "Every dish with its own photo, organised in categories your customers can browse in seconds.",
  },
  {
    icon: "📥",
    title: "Excel-Ready Reports",
    desc: "Download your full order history as an Excel-ready spreadsheet — ready to share or file.",
  },
  {
    icon: "💱",
    title: "Your Own Currency",
    desc: "Bills, menus and revenue in your restaurant's own currency — Rs., $, € and more.",
  },
  {
    icon: "⏱️",
    title: "Kitchen Order Timers",
    desc: "Every order shows how long it has waited — late orders turn red at 15 minutes, so nothing is forgotten.",
  },
  {
    icon: "🙋",
    title: "Call Waiter",
    desc: "Customers tap one button on the menu and the waiter sees their table light up on the floor — no shouting across the room.",
  },
  {
    icon: "💝",
    title: "Bill Split & Tips",
    desc: "Split the bill between friends and add a tip — partial payments are tracked until the table is fully settled.",
  },
  {
    icon: "⭐",
    title: "Star Ratings & Reviews",
    desc: "Customers rate their visit right after paying — and your Google or Facebook review page is one tap away.",
  },
  {
    icon: "🌶️",
    title: "Dish Details",
    desc: "Spice level, allergens, and size options like Half / Full with their own prices — every dish, fully described.",
  },
  {
    icon: "🍳",
    title: "Kitchen Stations",
    desc: "Orders are organised by station — Tandoor, Curry, Drinks — so each cook sees only their own items.",
  },
  {
    icon: "🔔",
    title: "Live Order Alerts",
    desc: "The moment a customer orders, the cashier, kitchen and waiter all get a ping — and the waiter is told the second an order is ready.",
  },
  {
    icon: "👥",
    title: "Branch Managers",
    desc: "One manager login above the restaurant admins — every admin option, plus branch switching and an all-branches view.",
  },
  {
    icon: "🛵",
    title: "Order Online",
    desc: "Hungry customers find your restaurant on the public ordering page, browse your menu with prices, and order from home — cart, delivery and live order status included.",
  },
];

const PLANS = [
  {
    key: "basic",
    name: "Basic",
    pricePkr: 5000,
    desc: "Perfect for small restaurants getting started with digital ordering.",
    featured: false,
    cta: "Start 7-day free trial",
  },
  {
    key: "standard",
    name: "Standard",
    pricePkr: 8000,
    desc: "For growing restaurants that need more tables, more staff and the server dashboard.",
    featured: true,
    cta: "Start 7-day free trial",
  },
  {
    key: "premium",
    name: "Premium",
    pricePkr: 12000,
    desc: "For busy restaurants — 50 tables, 30 staff logins, with priority support.",
    featured: false,
    cta: "Start 7-day free trial",
  },
];
