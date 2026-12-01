// Light Three.js scroll-driven accent for the landing hero — LANDING ONLY.
// Never imported by the customer menu, dashboards, or login. Loaded via
// React.lazy from LandingPage, so `three` lives in its own chunk and never
// enters the initial bundle for ordering users.
//
// Behaviour:
// - One wireframe low-poly icosahedron (+ a faint outer ring) in SAQLYN
//   green tones, rotating gently and driven by hero scroll progress.
// - DPR capped at 2 (1.5 on small screens); rendering pauses when the hero
//   is off-screen (IntersectionObserver) or the tab is hidden.
// - prefers-reduced-motion: renders nothing (and never imports three).
// - Full cleanup on unmount: RAF cancelled, geometries/materials/renderer
//   disposed, listeners removed.
import { useEffect, useRef } from "react";

export default function HeroThree() {
  const mountRef = useRef(null);

  useEffect(() => {
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const mount = mountRef.current;
    if (!mount) return;

    let cancelled = false;
    let renderer = null;
    let rafId = 0;
    let observer = null;
    let visible = true;
    let scrollProgress = 0;
    let disposeScene = null;

    const onScroll = () => {
      const hero = mount.closest(".hero");
      if (!hero) return;
      const rect = hero.getBoundingClientRect();
      const total = rect.height + window.innerHeight;
      scrollProgress = Math.min(1, Math.max(0, (window.innerHeight - rect.top) / total));
    };
    const onVisibility = () => { visible = !document.hidden && inView; };
    let inView = true;
    const onResize = () => {
      if (!renderer) return;
      const w = mount.clientWidth;
      const h = mount.clientHeight;
      renderer.setSize(w, h, false);
    };

    const loop = (scene, camera, group, ring) => {
      if (cancelled) return;
      rafId = requestAnimationFrame(() => loop(scene, camera, group, ring));
      if (!visible || document.hidden) return;
      // Gentle idle spin + scroll-driven rotation (one full turn across
      // the hero scroll) and a slow float.
      const t = performance.now() * 0.001;
      group.rotation.y = t * 0.12 + scrollProgress * Math.PI * 2;
      group.rotation.x = 0.35 + scrollProgress * 0.9 + Math.sin(t * 0.4) * 0.06;
      group.position.y = Math.sin(t * 0.6) * 0.12;
      ring.rotation.z = t * 0.08 - scrollProgress * Math.PI;
      ring.rotation.x = 0.6 + scrollProgress * 0.5;
      renderer.render(scene, camera);
    };

    (async () => {
      const THREE = await import("three");
      if (cancelled) return;

      const w = mount.clientWidth || 1;
      const h = mount.clientHeight || 1;
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "low-power" });
      const dprCap = window.innerWidth < 768 ? 1.5 : 2;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, dprCap));
      renderer.setSize(w, h, false);
      renderer.domElement.style.width = "100%";
      renderer.domElement.style.height = "100%";
      renderer.domElement.style.display = "block";
      mount.appendChild(renderer.domElement);

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(42, w / h, 0.1, 100);
      camera.position.z = 7;

      // Main shape: low-poly wireframe icosahedron in SAQLYN green.
      const group = new THREE.Group();
      const geo = new THREE.IcosahedronGeometry(1.9, 1);
      const mat = new THREE.MeshBasicMaterial({ color: 0x20c997, wireframe: true, transparent: true, opacity: 0.85 });
      group.add(new THREE.Mesh(geo, mat));
      // Inner solid core, very faint, for depth.
      const core = new THREE.Mesh(
        new THREE.IcosahedronGeometry(1.15, 0),
        new THREE.MeshBasicMaterial({ color: 0x20c997, transparent: true, opacity: 0.08 })
      );
      group.add(core);
      // Offset toward the visual (right) side on wide screens.
      group.position.x = window.innerWidth < 768 ? 0 : 0.9;
      scene.add(group);

      // Faint cyan outer ring, counter-rotating.
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(2.9, 0.012, 8, 90),
        new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.45 })
      );
      ring.position.x = group.position.x;
      scene.add(ring);

      onScroll();
      window.addEventListener("scroll", onScroll, { passive: true });
      window.addEventListener("resize", onResize);
      document.addEventListener("visibilitychange", onVisibility);
      observer = new IntersectionObserver(([entry]) => {
        inView = entry.isIntersecting;
        visible = inView && !document.hidden;
      }, { threshold: 0 });
      observer.observe(mount);

      loop(scene, camera, group, ring);

      // Dispose on unmount — captured here so cleanup sees the same refs.
      disposeScene = () => {
        cancelAnimationFrame(rafId);
        window.removeEventListener("scroll", onScroll);
        window.removeEventListener("resize", onResize);
        document.removeEventListener("visibilitychange", onVisibility);
        observer?.disconnect();
        geo.dispose();
        mat.dispose();
        core.geometry.dispose();
        core.material.dispose();
        ring.geometry.dispose();
        ring.material.dispose();
        renderer.dispose();
        renderer.domElement.remove();
      };
    })();

    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
      disposeScene?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return <div ref={mountRef} className="hero-3d" aria-hidden="true" />;
}
