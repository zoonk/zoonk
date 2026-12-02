"use client";

import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { Meter, MeterFill } from "@zoonk/ui/components/meter";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";

/** Past this many, one cell a mistake gets too thin to read, so the cells become one meter. */
const MOST_CELLS = 24;

/** Past this many, a topic's dots give way to its count. */
const MOST_DOTS = 5;

/** One cell a mistake, the fixed ones blue and first, the rest pink: how far the notebook is from empty. */
function MistakeCells({ fixed, open }: { fixed: number; open: number }) {
  const total = fixed + open;

  if (total > MOST_CELLS) {
    return (
      <Meter aria-hidden="true" className="bg-destructive h-2">
        <MeterFill className="bg-success" share={fixed / total} />
      </Meter>
    );
  }

  return (
    <span aria-hidden="true" className="flex h-2 gap-1" data-slot="mistake-cells">
      {Array.from({ length: total }, (_, index) => (
        <span
          className={cn("flex-1 rounded-full", index < fixed ? "bg-success" : "bg-destructive")}
          // oxlint-disable-next-line react/no-array-index-key -- one cell a mistake, in order
          key={index}
        />
      ))}
    </span>
  );
}

export function MistakesTally({ fixed, open }: { fixed: number; open: number }) {
  const t = useExtracted();

  if (fixed + open === 0) {
    return null;
  }

  return (
    <div className="flex flex-col gap-3" data-slot="mistakes-tally">
      <p className="flex items-end justify-between gap-3">
        <BigQuantity className="text-5xl">
          {t({
            description:
              "The mistakes notebook's readout: how many mistakes are left to fix, such as “3 to fix”.",
            message: "{count, number} to fix",
            values: { count: open },
          })}
        </BigQuantity>
        {fixed > 0 && (
          <span className="text-muted-foreground mb-1.5 font-mono text-sm tabular-nums">
            {t({
              description:
                "Beside the mistakes notebook's readout: how many mistakes the learner already fixed, such as “1 fixed”.",
              message: "{count, number} fixed",
              values: { count: fixed },
            })}
          </span>
        )}
      </p>
      <MistakeCells fixed={fixed} open={open} />
    </div>
  );
}

/** A topic's mistakes as dots, pink to fix and blue fixed; a long run says its count. */
export function MistakeDots({ count, fixed }: { count: number; fixed: boolean }) {
  const tone = fixed ? "bg-success" : "bg-destructive";

  if (count > MOST_DOTS) {
    return (
      <span className="flex items-center gap-1.5 tabular-nums">
        <span aria-hidden="true" className={cn("size-2 rounded-full", tone)} />
        {count}
      </span>
    );
  }

  return (
    <span className="flex items-center gap-1" data-slot="mistake-dots">
      <span className="sr-only">{count}</span>
      {Array.from({ length: count }, (_, index) => (
        <span
          aria-hidden="true"
          className={cn("size-2 rounded-full", tone)}
          // oxlint-disable-next-line react/no-array-index-key -- one dot a mistake
          key={index}
        />
      ))}
    </span>
  );
}
