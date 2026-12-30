"use client";

import { type CSSProperties, type ReactNode } from "react";
import { type ProductPictureFile, drawScreen } from "./product-drawing";

export const INK = "#1d1633";
export const MUTED = "#756e8c";
export const ACCENT = "#5b3fd1";
export const TINT = "#ece8ff";
export const LINE = "#e6e1f5";
export const GREEN = "#157a4a";

export const PHONE = { height: 580, width: 390 };
export const EDGE = 20;
export const ROW_HEIGHT = 80;
export const ROWS_TOP = 88;

export const ONE_LINE: CSSProperties = {
  overflow: "hidden",
  textOverflow: "ellipsis",
  whiteSpace: "nowrap",
};

export const CARD: CSSProperties = {
  background: "#fff",
  border: `1px solid ${LINE}`,
  borderRadius: 18,
  boxSizing: "border-box",
};

export function drawBookingScreen(title: string, children: ReactNode): ProductPictureFile {
  return drawScreen({
    ...PHONE,
    children: (
      <>
        <div
          style={{
            ...ONE_LINE,
            fontSize: 30,
            fontWeight: 700,
            height: 40,
            left: EDGE,
            letterSpacing: "-0.02em",
            lineHeight: "40px",
            position: "absolute",
            right: EDGE,
            top: 28,
          }}
        >
          {title}
        </div>
        {children}
      </>
    ),
    style: { background: "#f8f6ff", color: INK },
  });
}

export function Row({
  end,
  index,
  line,
  title,
}: {
  end: ReactNode;
  index: number;
  line?: string;
  title: string;
}) {
  return (
    <div
      style={{
        alignItems: "center",
        borderBottom: `1px solid ${LINE}`,
        boxSizing: "border-box",
        display: "flex",
        gap: 12,
        height: ROW_HEIGHT,
        left: EDGE,
        position: "absolute",
        right: EDGE,
        top: ROWS_TOP + index * ROW_HEIGHT,
      }}
    >
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ ...ONE_LINE, fontSize: 20, fontWeight: 600, lineHeight: "27px" }}>
          {title}
        </div>
        {line && (
          <div style={{ ...ONE_LINE, color: MUTED, fontSize: 16, lineHeight: "22px" }}>{line}</div>
        )}
      </div>
      {end}
    </div>
  );
}

export const SWITCH = { height: 34, width: 58 };
const KNOB = { end: 27, start: 3 };

export function Switch({ on }: { on: boolean }) {
  return (
    <div
      style={{
        ...SWITCH,
        background: on ? ACCENT : "#cfc9e0",
        borderRadius: 17,
        flexShrink: 0,
        position: "relative",
      }}
    >
      <div
        style={{
          background: "#fff",
          borderRadius: 14,
          height: 28,
          left: on ? KNOB.end : KNOB.start,
          position: "absolute",
          top: 3,
          width: 28,
        }}
      />
    </div>
  );
}

export function Chevron() {
  return (
    <svg fill="none" height="20" viewBox="0 0 12 20" width="12" xmlns="http://www.w3.org/2000/svg">
      <path d="m2 2 8 8-8 8" stroke={MUTED} strokeLinecap="round" strokeWidth="2.5" />
    </svg>
  );
}
