import { useFormatNumber } from "@zoonk/learn/_utils/use-format-number";
import { LessonRichText } from "@zoonk/learn/rich-text/lesson-rich-text";
import { cn } from "@zoonk/ui/lib/utils";
import { type BlockOf, HIGHLIGHT_CLASS } from "./guide-block";

/** Room over the tallest bar, so the line's own words never sit on it. */
const HEADROOM = 1.12;

/** Each amount as a bar, against the one they're all compared with. */
export function AmountsBlock({ block }: { block: BlockOf<"amounts"> }) {
  const format = useFormatNumber();
  const { bars, limit, unit } = block;
  const top = Math.max(...bars.map((bar) => bar.value), limit?.value ?? 0, 0) * HEADROOM || 1;
  const share = (amount: number) => `${(Math.max(amount, 0) / top) * 100}%`;

  /** A bar past the line is solid up to it, so what's too much stands apart. */
  const solid = ({ state, value }: (typeof bars)[number]) =>
    limit && state === "now" ? Math.min(value, limit.value) : value;

  const money = (value: number) => format(value, { unit: unit ?? undefined });
  const columns = { gridTemplateColumns: `repeat(${bars.length}, minmax(0, 1fr))` };

  return (
    <figure className="w-full select-none" data-slot="guide-amounts">
      <div className="border-foreground/30 relative h-[clamp(8.5rem,30dvh,15rem)] border-b">
        <div
          className={cn(
            "absolute inset-y-0 inset-s-0 grid gap-4",
            limit ? "inset-e-20" : "inset-e-0",
          )}
          style={columns}
        >
          {bars.map((bar) => (
            <div className="relative" data-state={bar.state} key={bar.label}>
              <div
                className={cn(
                  "bg-viz-accent absolute inset-x-0 bottom-0 mx-auto max-w-24",
                  solid(bar) === bar.value && "rounded-t-md",
                )}
                style={{ height: share(solid(bar)) }}
              />
              {limit && bar.state === "now" && (
                <div
                  className={cn(
                    HIGHLIGHT_CLASS,
                    "border-viz-highlight absolute inset-x-0 mx-auto max-w-24 rounded-t-md border-2 border-dashed",
                  )}
                  data-slot="guide-difference"
                  style={{
                    bottom: share(Math.min(bar.value, limit.value)),
                    height: share(Math.abs(bar.value - limit.value)),
                  }}
                />
              )}
            </div>
          ))}
        </div>

        {limit && (
          <div
            className="border-foreground absolute inset-x-0 border-t-2 border-dashed"
            style={{ bottom: `calc(${share(limit.value)} - 1px)` }}
          >
            <p className="absolute inset-e-0 top-1.5 max-w-18 text-end text-sm leading-tight font-semibold tabular-nums">
              <span className="text-muted-foreground block text-xs font-medium">
                <LessonRichText text={limit.label} />
              </span>
              {money(limit.value)}
            </p>
          </div>
        )}
      </div>

      <figcaption className={cn("mt-2.5 grid gap-4", limit && "me-20")} style={columns}>
        {bars.map((bar) => (
          <span className="text-center" key={bar.label}>
            <span className="block text-base leading-tight font-semibold tabular-nums">
              {money(bar.value)}
            </span>
            <span className="text-muted-foreground block text-sm leading-tight wrap-break-word">
              <LessonRichText text={bar.label} />
            </span>
          </span>
        ))}
      </figcaption>
    </figure>
  );
}
