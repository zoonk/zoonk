import { type SheetsReading } from "@/camera/sheets.worker";
import { type TestOnPaper } from "@zoonk/core/schools/tests/see-paper";
import { cn } from "@zoonk/ui/lib/utils";

const RING_SHARE = 0.011;
const LINE_SHARE = 0.004;

/** The sheet's edge and a ring on every mark that was read, over the camera's picture. */
export function SheetOverlay({
  layouts,
  reading: { height, seen, width },
}: {
  layouts: TestOnPaper["layouts"];
  reading: SheetsReading;
}) {
  if (!seen || "otherTest" in seen) {
    return null;
  }

  const rows = layouts[seen.variant] ?? [];
  const size = Math.max(height, width);

  return (
    <svg
      aria-hidden="true"
      className="absolute inset-0 size-full"
      preserveAspectRatio="xMidYMid slice"
      viewBox={`0 0 ${width} ${height}`}
    >
      <polygon
        className="fill-none stroke-white/80"
        points={seen.outline.map(({ x, y }) => `${x},${y}`).join(" ")}
        strokeLinejoin="round"
        strokeWidth={size * LINE_SHARE}
      />
      {seen.rows.map(({ answer, bubbles, number }) => {
        const mark = answer === null ? null : bubbles[answer];
        const right = rows[number - 1]?.right;

        return (
          mark && (
            <circle
              className={cn(
                "fill-none",
                right === null || right === answer ? "stroke-success" : "stroke-warning",
              )}
              cx={mark.x}
              cy={mark.y}
              key={number}
              r={size * RING_SHARE}
              strokeWidth={size * LINE_SHARE}
            />
          )
        );
      })}
    </svg>
  );
}
