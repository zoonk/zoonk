import { MeterPart } from "@zoonk/ui/components/meter";
import { cn } from "@zoonk/ui/lib/utils";

type Bar = {
  id: string;
  /** `done` and `now` are filled. `under` is the one they're in, which isn't over. */
  is: "ahead" | "done" | "now" | "under";
  label: string;
};

const FILL = { ahead: undefined, done: "bg-success", now: "bg-success", under: "bg-success/35" };

/** Days or weeks side by side, filled up to where somebody is. */
export function MonthBars({ bars }: { bars: readonly Bar[] }) {
  return (
    <ol className="flex gap-1.5">
      {bars.map(({ id, is, label }) => {
        const isCurrent = is === "now" || is === "under";

        return (
          <li
            aria-current={isCurrent ? "step" : undefined}
            className="flex min-w-0 flex-1 flex-col gap-2"
            key={id}
          >
            <span aria-hidden="true" className="flex h-1.5">
              <MeterPart as="span" className={FILL[is]} />
            </span>
            <span
              className={cn(
                "truncate text-xs",
                isCurrent ? "font-medium" : "text-muted-foreground",
              )}
            >
              {label}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
