// Scroll to a landing-page section by id, EVERY time — including
// re-clicking the section we're already on. App.jsx's ScrollToTop only
// runs when the pathname/hash changes, and the browser's native anchor
// jump also does nothing on a repeat click of the same hash, so without
// this the page just stays where it was scrolled. The short delay lets
// the router navigation + drawer close settle first.
export function scrollToSection(id) {
  setTimeout(() => {
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });
  }, 60);
}
