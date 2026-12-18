import { cn } from "@zoonk/ui/lib/utils";

const CHART_HEIGHT = 160;
const VALUE_ROOM = 24;

export type LedgerBar = { label: string; text: string; value: number };

function GhostBar({ above, range, value }: { above: number; range: number; value: number }) {
  const size = (Math.abs(value) / range) * CHART_HEIGHT;

  return (
    <div
      className="border-muted-foreground/40 absolute inset-x-1 rounded-md border border-dashed"
      data-slot="situation-ledger-ghost"
      style={
        value < 0
          ? { height: size, top: VALUE_ROOM + above }
          : { height: size, top: VALUE_ROOM + above - size }
      }
    />
  );
}

/** `ghost`: the same bars from an earlier run, drawn as outlines behind, so a change shows. */
export function SituationLedger({
  bars,
  caption,
  current,
  ghost,
  marked,
}: {
  bars: readonly LedgerBar[];
  caption: string;
  current?: number | null;
  ghost?: readonly LedgerBar[];
  marked?: number | null;
}) {
  const values = [...bars, ...(ghost ?? [])].map((bar) => bar.value);
  const highest = Math.max(0, ...values);
  const lowest = Math.min(0, ...values);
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
          const was = ghost?.[index]?.value ?? bar.value;
          const ghostAbove = was > 0 && was !== bar.value ? (was / range) * CHART_HEIGHT : 0;
          const emphasized = index === current || index === marked;

          return (
            <div className="flex min-w-0 flex-1 flex-col items-center" key={bar.label}>
              <div className="relative w-full" style={{ height: CHART_HEIGHT + VALUE_ROOM }}>
                <div
                  className="border-border absolute inset-x-0 border-t"
                  style={{ top: VALUE_ROOM + above }}
                />

                {was !== bar.value && <GhostBar above={above} range={range} value={was} />}

                {!below && (
                  <div
                    className="absolute inset-x-1 flex flex-col items-center justify-between"
                    style={{
                      bottom: CHART_HEIGHT - above,
                      height: Math.max(size, ghostAbove) + VALUE_ROOM,
                    }}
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

      {/* A table sizes to its cells whatever its width says, so `sr-only` holds only on a wrapper. */}
      <div className="sr-only">
        <table>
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
      </div>
    </figure>
  );
}
