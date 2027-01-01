import { cn } from "@zoonk/ui/lib/utils";
import encodeQR from "qr";

/** The smallest quiet zone a phone's camera needs around the code. */
const BORDER = 2;

/** An address to scan off paper or another screen, in ink on white whatever the screen's colors. */
export function QrCode({
  className,
  label,
  url,
}: {
  className?: string;
  label: string;
  url: string;
}) {
  const rows = encodeQR(url, "raw", { border: BORDER, ecc: "medium" });

  const path = rows
    .flatMap((row, y) => row.flatMap((isInk, x) => (isInk ? `M${x} ${y}h1v1h-1z` : [])))
    .join("");

  return (
    <svg
      aria-label={label}
      className={cn("bg-white", className)}
      role="img"
      shapeRendering="crispEdges"
      viewBox={`0 0 ${rows.length} ${rows.length}`}
    >
      <path d={path} />
    </svg>
  );
}
