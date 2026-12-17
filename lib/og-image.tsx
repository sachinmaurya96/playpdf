import { ImageResponse } from "next/og";
import { SITE_NAME, SITE_URL } from "./site";

export function createSocialImage({ title, description, label }: { title: string; description: string; label: string }) {
  return new ImageResponse(
    <div style={{ display: "flex", width: "100%", height: "100%", background: "#F4F7FB", color: "#14243D", padding: "52px 64px", fontFamily: "sans-serif", position: "relative" }}>
      <div style={{ display: "flex", position: "absolute", width: 380, height: 380, borderRadius: 190, background: "#DFEAFE", right: -95, bottom: -140 }} />
      <div style={{ display: "flex", flexDirection: "column", width: 835 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 15, fontSize: 34, fontWeight: 700 }}>
          <svg width="44" height="44" viewBox="0 0 32 32" aria-hidden="true">
            <path fill="#2563EB" d="M8 2h12.6L28 9.4V26a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4V6a4 4 0 0 1 4-4z" />
            <path fill="#1D4ED8" opacity=".55" d="M20.6 2v5.4a2 2 0 0 0 2 2H28z" />
            <path fill="#fff" d="M12.5 12.9v8.6c0 .9.95 1.4 1.7 1l7.2-4.3a1.15 1.15 0 0 0 0-2l-7.2-4.3c-.75-.45-1.7.1-1.7 1z" />
          </svg>
          {SITE_NAME}
        </div>
        <div style={{ display: "flex", color: "#2563EB", fontSize: 18, letterSpacing: 3, marginTop: 43, fontWeight: 700 }}>{label}</div>
        <div style={{ display: "flex", fontSize: title.length > 30 ? 55 : 68, fontWeight: 700, lineHeight: 1.08, letterSpacing: -2, marginTop: 16, maxWidth: 825 }}>{title}</div>
        <div style={{ display: "flex", color: "#4A5C76", fontSize: 26, lineHeight: 1.4, marginTop: 20, maxWidth: 800 }}>{description}</div>
        <div style={{ display: "flex", alignItems: "center", color: "#2563EB", fontSize: 19, marginTop: "auto", gap: 16 }}>
          <div style={{ display: "flex", background: "#E5EEFD", border: "1px solid #C7D9F9", borderRadius: 30, padding: "10px 18px" }}>No uploads. No sign-up.</div>
          <div style={{ display: "flex", color: "#4A5C76" }}>{new URL(SITE_URL).hostname}</div>
        </div>
      </div>
      <div style={{ display: "flex", position: "absolute", right: 66, top: 205, width: 155, height: 195, borderRadius: 14, border: "2px solid #CBD8ED", background: "white", transform: "rotate(8deg)", boxShadow: "0 16px 30px #14243D12", flexDirection: "column", padding: "25px 22px", gap: 14 }}>
        <div style={{ display: "flex", width: 48, height: 11, borderRadius: 5, background: "#2563EB" }} />
        <div style={{ display: "flex", height: 6, borderRadius: 3, background: "#DCE5F3" }} />
        <div style={{ display: "flex", height: 6, borderRadius: 3, background: "#DCE5F3" }} />
        <div style={{ display: "flex", width: 65, height: 6, borderRadius: 3, background: "#DCE5F3" }} />
        <div style={{ display: "flex", color: "#2563EB", fontSize: 30, fontWeight: 700, marginTop: 10 }}>PDF</div>
      </div>
    </div>,
    { width: 1200, height: 630 },
  );
}
