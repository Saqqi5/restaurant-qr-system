import { useEffect, useState } from "react";
import QRCode from "qrcode";

// Local QR codes, generated in the browser — no third-party server.
// The old api.qrserver.com images failed on slow or restricted networks
// (the demo page QR showed as a broken image on 2026-12-01), so every
// QR in the app now renders from this component. The code still scans
// exactly like the old one — same data, same error correction.
export async function generateQrDataUrl(value, size = 200) {
  return QRCode.toDataURL(value, {
    errorCorrectionLevel: "M",
    width: size,
    margin: 1,
    color: { dark: "#000000", light: "#ffffff" },
  });
}

export default function QrCode({ value, size = 200, alt = "QR code", className, style }) {
  const [src, setSrc] = useState("");
  useEffect(() => {
    let alive = true;
    setSrc("");
    if (!value) return undefined;
    generateQrDataUrl(value, size)
      .then((url) => { if (alive) setSrc(url); })
      .catch(() => {});
    return () => { alive = false; };
  }, [value, size]);
  // While generating (a few ms) keep a white box the same size, so the
  // layout never jumps and the spot never looks broken.
  if (!src) {
    return (
      <div
        className={className}
        style={{ width: size, height: size, background: "#ffffff", borderRadius: 8, ...style }}
        role="img"
        aria-label={alt}
      />
    );
  }
  return <img src={src} alt={alt} width={size} height={size} className={className} style={style} />;
}
