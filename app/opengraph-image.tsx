import { ImageResponse } from "next/og"

export const dynamic = "force-static"
export const alt = "高速料金計算｜ETC・通常料金とガソリン代をまとめて計算"
export const size = { width: 1200, height: 630 }
export const contentType = "image/png"

export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          padding: "80px",
          background: "linear-gradient(135deg, #1d4ed8 0%, #2563eb 55%, #38bdf8 100%)",
          color: "white",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ fontSize: 34, fontWeight: 700, letterSpacing: 4, opacity: 0.85 }}>
          HIGHWAY TOLL CALCULATOR
        </div>
        <div style={{ fontSize: 92, fontWeight: 800, marginTop: 24, lineHeight: 1.15 }}>
          高速料金計算
        </div>
        <div style={{ fontSize: 40, marginTop: 28, opacity: 0.95 }}>
          ETC・通常・割引・ガソリン代をまとめて
        </div>
      </div>
    ),
    size,
  )
}
