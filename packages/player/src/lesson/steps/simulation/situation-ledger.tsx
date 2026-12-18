"use client";

import { cn } from "@zoonk/ui/lib/utils";

const CHART_HEIGHT = 160;
const VALUE_ROOM = 24;

export type LedgerBar = { label: string; text: string; value: number };

/**
 * One bar per turn from a shared zero line: the value above a bar, a value below zero drawn down
 * from the line in the warning tone with its own words. A table says the same to screen readers.
 */
export function SituationLedger({
  bars,
  caption,
  current,
  marked,
}: {
  bars: readonly LedgerBar[];
  caption: string;
  current?: number | null;
  marked?: number | null;
}) {
  const highest = Math.max(0, ...bars.map((bar) => bar.value));
  const lowest = Math.min(0, ...bars.map((bar) => bar.value));
  const range = Math.max(highest - lowest, 1);
  const above = (highest / range) * CHART_HEIGHT;
  const anyBelow = lowest < 0;

  return (
    <figure className="flex w-full flex-col gap-3" data-slot="situation-ledger">
      <figcaption className="text-muted-foreground text-sm">{caption}</figcaption>

      <div aria-hidden="true" className="flex w-full items-start gap-2">
        {bars.map((bar, index) => {
          const size = (Math.abs(bar.value) / range) * CHART_HEIGHT;
          const below = bar.value < 0;
          const emphasized = index === current || index === marked;

          return (
            <div className="flex min-w-0 flex-1 flex-col items-center" key={bar.label}>
              <div className="relative w-full" style={{ height: CHART_HEIGHT + VALUE_ROOM }}>
                <div
                  className="border-border absolute inset-x-0 border-t"
                  style={{ top: VALUE_ROOM + above }}
                />

                {!below && (
                  <div
                    className="absolute inset-x-1 flex flex-col items-center justify-end"
                    style={{ bottom: CHART_HEIGHT - above, height: size + VALUE_ROOM }}
                  >
                    <span className="text-muted-foreground text-sm tabular-nums">{bar.text}</span>
                    <div className="bg-muted mt-1 w-full rounded-md" style={{ height: size }} />
                  </div>
                )}

                {below && (
                  <div
                    className="bg-warning absolute inset-x-1 rounded-md"
                    style={{ height: size, top: VALUE_ROOM + above }}
                  />
                )}
              </div>

              {anyBelow && (
                <span className="mt-1 h-6 text-sm font-semibold whitespace-nowrap tabular-nums">
                  {below ? bar.text : ""}
                </span>
              )}

              <span
                className={cn(
                  "text-muted-foreground mt-2 text-sm",
                  emphasized && "text-foreground font-semibold",
                )}
              >
                {bar.label}
              </span>
            </div>
          );
        })}
      </div>

      <table className="sr-only">
        <caption>{caption}</caption>
        <tbody>
          {bars.map((bar) => (
            <tr key={bar.label}>
              <th scope="row">{bar.label}</th>
              <td>{bar.text}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
