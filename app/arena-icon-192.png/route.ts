import { ImageResponse } from "next/og";
import { createElement } from "react";

export function GET() {
  return new ImageResponse(
    createElement(
      "div",
      {
        style: {
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: "#0b0b0b",
        },
      },
      createElement(
        "div",
        {
          style: {
            width: 138,
            height: 138,
            borderRadius: "50%",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: "#f47b20",
            color: "#0b0b0b",
            fontSize: 104,
            fontWeight: 900,
          },
        },
        "A"
      )
    ),
    {
      width: 192,
      height: 192,
    }
  );
}
