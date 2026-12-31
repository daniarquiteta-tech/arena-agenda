import { ImageResponse } from "next/og";

export const size = {
  width: 180,
  height: 180,
};

export const contentType = "image/png";

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: "#0b0b0b",
        }}
      >
        <div
          style={{
            width: 136,
            height: 136,
            borderRadius: "50%",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: "#f47b20",
            color: "#0b0b0b",
            fontSize: 100,
            fontWeight: 900,
          }}
        >
          A
        </div>
      </div>
    ),
    {
      ...size,
    }
  );
}
