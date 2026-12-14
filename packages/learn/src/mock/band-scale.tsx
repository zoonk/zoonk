import { cn } from "@zoonk/ui/lib/utils";
import { useMockNumber } from "./mock-labels";

const LEAST_WIDTH = 0.02;

/**
 * Where an estimate's range sits on its scale (`min` to `max`): the wider the band, the less sure
 * the estimate. `size="page"` is the one a screen leads with, its scale's ends written under it.
 * The numbers are read elsewhere, so it's drawn only.
 */
export function BandScale({
  className,
  high,
  low,
  max,
  min,
  previous,
  size = "row",
}: {
  className?: string;
  high: number;
  low: number;
  max: number;
  min: number;
  previous?: number | null;
  size?: "page" | "row";
}) {
  const number = useMockNumber();
  const span = max - min;
  const start = span > 0 ? Math.min(1, Math.max(0, (low - min) / span)) : 0;
  const width = span > 0 ? Math.max(LEAST_WIDTH, (high - low) / span) : 1;

  return (
    <span
      aria-hidden="true"
      className={cn("flex flex-col gap-2", className)}
      data-slot="band-scale"
    >
      <span
        className={cn(
          "bg-muted relative block overflow-hidden rounded-full",
          size === "page" ? "h-2.5" : "h-1.5",
        )}
      >
        <span
          className="bg-success absolute inset-y-0 rounded-full"
          style={{ left: `${start * 100}%`, width: `${Math.min(width, 1 - start) * 100}%` }}
        />
        {typeof previous === "number" && span > 0 && (
          <span
            className="bg-foreground absolute inset-y-0 w-[2px]"
            style={{
              left: `clamp(0px, calc(${((previous - min) / span) * 100}% - 1px), 100% - 2px)`,
            }}
          />
        )}
      </span>
      {size === "page" && (
        <span className="text-muted-foreground flex justify-between font-mono text-xs tabular-nums">
          <span>{number(min)}</span>
          <span>{number(max)}</span>
        </span>
      )}
    </span>
  );
}
