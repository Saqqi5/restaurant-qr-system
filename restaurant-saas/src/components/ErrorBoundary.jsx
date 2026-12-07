import { Component } from "react";

// Catches render errors anywhere in the app and shows the error on screen
// instead of a black page (his 2026-11-20 order — Settings went black with
// no message, so the cause could not be found). The error text + which
// component crashed is shown, so the cause can be read and fixed.
// Navigating away resets the boundary, so a crash on one page never traps
// the user — the next page renders normally.
//
// CHUNK-LOAD AUTO-RELOAD (v4.50): after a deploy, a tab holding the older
// bundle asks for a hashed chunk (e.g. HeroThree-*.js) that the new deploy
// has replaced — the server answers with the SPA fallback HTML and the
// dynamic import fails ("Failed to fetch dynamically imported module").
// Retrying the same URL can never work, so the boundary reloads the page
// once to fetch the fresh index/bundle. The timestamp guard stops a loop:
// if the new bundle fails the same way within 10 seconds, the error page
// shows instead of reloading again.
const CHUNK_RELOAD_KEY = "saqlyn_chunk_reload_at";
const CHUNK_RELOAD_WINDOW_MS = 10000;

function isChunkLoadError(error) {
  const msg = (error && error.message) || "";
  return /Failed to fetch dynamically imported module|Importing a module script failed|Loading chunk|ChunkLoadError/i.test(msg);
}

export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null, info: null, reloading: false, path: window.location.pathname };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, info) {
    console.error("App error:", error, info);
    this.setState({ info });
    if (!isChunkLoadError(error)) return;
    try {
      const last = Number(sessionStorage.getItem(CHUNK_RELOAD_KEY) || 0);
      if (!last || Date.now() - last > CHUNK_RELOAD_WINDOW_MS) {
        sessionStorage.setItem(CHUNK_RELOAD_KEY, String(Date.now()));
        this.setState({ reloading: true });
        window.location.reload();
      }
    } catch (e) {
      // Storage unavailable (e.g. private mode) — fall through to the error page.
    }
  }

  componentDidUpdate() {
    if (this.state.hasError && window.location.pathname !== this.state.path) {
      this.setState({ hasError: false, error: null, info: null, reloading: false, path: window.location.pathname });
    }
  }

  render() {
    if (!this.state.hasError) return this.props.children;
    if (this.state.reloading) {
      return (
        <div style={{ minHeight: "100vh", background: "#070C0C", color: "#fff", padding: 24, fontFamily: "system-ui, sans-serif", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", textAlign: "center" }}>
          <h1 style={{ fontSize: 20, marginBottom: 8 }}>Updating to the latest version…</h1>
          <p style={{ color: "#ccc" }}>Please wait a moment — the page will reload automatically.</p>
        </div>
      );
    }
    const err = this.state.error;
    return (
      <div style={{ minHeight: "100vh", background: "#070C0C", color: "#fff", padding: 24, fontFamily: "system-ui, sans-serif" }}>
        <h1 style={{ fontSize: 20, marginBottom: 8 }}>⚠️ Something went wrong</h1>
        <p style={{ color: "#ccc", marginBottom: 16 }}>The page could not load. Please send a screenshot of this error.</p>
        <div style={{ background: "#111", border: "1px solid #E74C3C", borderRadius: 8, padding: 12, marginBottom: 16, overflowX: "auto" }}>
          <strong style={{ color: "#ff8a80" }}>{err?.name || "Error"}: {err?.message || "Unknown error"}</strong>
          {this.state.info?.componentStack && (
            <pre style={{ whiteSpace: "pre-wrap", fontSize: 12, color: "#aaa", marginTop: 8 }}>{this.state.info.componentStack}</pre>
          )}
        </div>
        <button onClick={() => window.location.reload()} style={{ background: "#20C997", color: "#fff", border: "none", borderRadius: 8, padding: "10px 18px", fontWeight: 700, cursor: "pointer", marginRight: 10 }}>Reload page</button>
        <a href="/admin/restaurant" style={{ color: "#20C997" }}>Go to dashboard</a>
      </div>
    );
  }
}
