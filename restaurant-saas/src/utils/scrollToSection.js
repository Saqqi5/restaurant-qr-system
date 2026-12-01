// Scroll to a landing-page section by id, EVERY time — including
// re-clicking the section we're already on. App.jsx's ScrollToTop only
// runs when the pathname/hash changes, and the browser's native anchor
// jump also does nothing on a repeat click of the same hash, so without
// this the page just stays where it was scrolled. The short delay lets
// the router navigation + drawer close settle first.
//
// When Lenis smooth scroll is active on the landing page (window.__lenis),
// route through it so the animated scroll and Lenis stay in sync;
// otherwise fall back to native smooth scrollIntoView.
export function scrollToSection(id) {
  setTimeout(() => {
    const el = document.getElementById(id);
    if (!el) return;
    if (window.__lenis) {
      window.__lenis.scrollTo(el);
    } else {
      el.scrollIntoView({ behavior: "smooth" });
    }
  }, 60);
}
