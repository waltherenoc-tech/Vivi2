import { ImageResponse } from "next/og";

export const alt = "Vivi2 — Videos that feel alive";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/** Default share image: the lens mark and wordmark on black. */
export default function OgImage() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: "#000", color: "#fff", gap: 48 }}>
        <div style={{ width: 220, height: 220, borderRadius: 999, background: "linear-gradient(135deg, #7b2cff, #ff1f8f 55%, #ff7a1a)", display: "flex", alignItems: "center", justifyContent: "center" }}>
          <div style={{ width: 160, height: 160, borderRadius: 999, background: "#000", display: "flex", alignItems: "center", justifyContent: "center" }}>
            <div style={{ width: 62, height: 62, borderRadius: 999, background: "#fff" }} />
          </div>
        </div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ fontSize: 150, fontWeight: 800, letterSpacing: -6, lineHeight: 1 }}>vivi2</div>
          <div style={{ fontSize: 40, color: "rgba(255,255,255,.7)", marginTop: 16 }}>Videos that feel alive</div>
        </div>
      </div>
    ),
    size,
  );
}
