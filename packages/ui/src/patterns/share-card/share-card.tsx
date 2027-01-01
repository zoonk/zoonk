import { type CSSProperties, type ReactNode } from "react";

export const SHARE_CARD_SIZE = { height: 630, width: 1200 };
export const SHARE_CARD_INK = "#111113";
export const SHARE_CARD_MUTED = "#6b6b70";
export const SHARE_CARD_PADDING = 80;

/**
 * What a link to somebody's own site shows where it's shared: whose it is, one large line and the
 * address. Drawn by `next/og`, which reads inline styles alone.
 */
export function ShareCard({
  address,
  children,
  mark,
  name,
  titleStyle,
}: {
  address: string;
  /** The large line. */
  children: ReactNode;
  /** 72px square. */
  mark: ReactNode;
  name: string;
  titleStyle: Pick<CSSProperties, "fontSize" | "lineHeight" | "wordBreak">;
}) {
  return (
    <div
      style={{
        background: "#ffffff",
        color: SHARE_CARD_INK,
        display: "flex",
        flexDirection: "column",
        height: "100%",
        justifyContent: "space-between",
        padding: SHARE_CARD_PADDING,
        width: "100%",
      }}
    >
      <div style={{ alignItems: "center", display: "flex", gap: 24 }}>
        {mark}
        <div style={{ fontSize: 40 }}>{name}</div>
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", letterSpacing: "-0.036em", ...titleStyle }}>
        {children}
      </div>
      <div style={{ color: SHARE_CARD_MUTED, display: "flex", fontSize: 32 }}>{address}</div>
    </div>
  );
}
