/**
 * ImageLightbox — full-screen image viewer.
 *
 * Tap a thumbnail (e.g. a payment-proof screenshot) to open it big:
 * the image fills the screen (contain, so the whole screenshot is
 * visible) on a dark overlay. Tap the ✕ button or anywhere outside
 * the image to close. The image itself does not close on tap, so it
 * can be pinched/zoomed and looked at closely.
 */
export default function ImageLightbox({ src, alt = "Image", onClose }) {
  if (!src) return null;
  return (
    <div
      onClick={onClose}
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(0,0,0,0.88)",
        zIndex: 300,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 12,
        cursor: "pointer",
      }}
      role="dialog"
      aria-label={alt}
    >
      <button
        onClick={onClose}
        aria-label="Close"
        style={{
          position: "absolute",
          top: "calc(env(safe-area-inset-top, 0px) + 12px)",
          right: 14,
          width: 40,
          height: 40,
          borderRadius: "50%",
          border: "none",
          background: "rgba(255,255,255,0.15)",
          color: "#fff",
          fontSize: 20,
          fontWeight: 700,
          cursor: "pointer",
          lineHeight: 1,
        }}
      >
        ✕
      </button>
      <img
        src={src}
        alt={alt}
        onClick={(e) => e.stopPropagation()}
        style={{
          maxWidth: "96vw",
          maxHeight: "88vh",
          objectFit: "contain",
          borderRadius: 8,
          cursor: "default",
        }}
      />
    </div>
  );
}
