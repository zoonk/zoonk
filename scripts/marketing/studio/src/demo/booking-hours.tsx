"use client";

import { useExtracted } from "next-intl";
import { ACCENT, CARD, EDGE, INK, LINE, TINT, drawBookingScreen } from "./booking-kit";
import { type ProductPictureFile } from "./product-drawing";

const DAYS_TOP = 96;
const HOURS = ["9:00", "10:30", "11:15", "13:00", "14:30", "16:00", "18:15", "19:30", "20:00"];
const TAKEN = new Set(["10:30", "13:00", "16:00"]);
const HOUR = { gap: 12, height: 56, top: 184, width: 108 };

/** What a client sees: the free hours of the day they picked. */
export function useHours(): ProductPictureFile {
  const t = useExtracted("brandDemo");
  const days = ["12", "13", "14", "15", "16"];

  return drawBookingScreen(
    t({
      description: "A made-up booking app's title over the free hours.",
      message: "Pick a time",
    }),
    <>
      <div
        style={{
          display: "flex",
          gap: 10,
          left: EDGE,
          position: "absolute",
          right: EDGE,
          top: DAYS_TOP,
        }}
      >
        {days.map((day) => (
          <div
            key={day}
            style={{
              ...CARD,
              ...(day === "14" && { background: INK, color: "#fff" }),
              flex: 1,
              fontSize: 22,
              fontWeight: 600,
              lineHeight: "60px",
              textAlign: "center",
            }}
          >
            {day}
          </div>
        ))}
      </div>
      {HOURS.map((hour, index) => {
        const column = index % 3;
        const row = Math.floor(index / 3);
        const isTaken = TAKEN.has(hour);

        return (
          <div
            key={hour}
            style={{
              ...CARD,
              background: isTaken ? "transparent" : TINT,
              borderColor: isTaken ? LINE : TINT,
              borderRadius: 14,
              color: isTaken ? "#b9b3c9" : ACCENT,
              fontSize: 20,
              fontWeight: 600,
              height: HOUR.height,
              left: EDGE + column * (HOUR.width + HOUR.gap),
              lineHeight: `${HOUR.height - 2}px`,
              position: "absolute",
              textAlign: "center",
              textDecoration: isTaken ? "line-through" : "none",
              top: HOUR.top + row * (HOUR.height + HOUR.gap),
              width: HOUR.width,
            }}
          >
            {hour}
          </div>
        );
      })}
    </>,
  );
}
