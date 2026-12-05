import { Meter, MeterFill, MeterPart, MeterParts } from "@zoonk/ui/components/meter";
import { cn } from "@zoonk/ui/lib/utils";
import { LockIcon } from "lucide-react";
import { type ReactNode } from "react";

/** How much of something a learner gets, and how much of it is left. */
export type Allowance = { left: number; total: number };

/** More than this many cells in a row read as a texture, so a longer allowance is a short meter. */
const MOST_CELLS = 10;

const USED_CLASS = "bg-foreground/60";

/** `slots` keeps a short last row's cells the width of a full row's. */
function Cells({
  className,
  count,
  slots = count,
  used,
}: {
  className?: string;
  count: number;
  slots?: number;
  used: number;
}) {
  return (
    <MeterParts as="span" className={className}>
      {Array.from({ length: slots }, (_, index) => (
        <MeterPart
          as="span"
          className={cn(index < used && USED_CLASS, index >= count && "invisible")}
          key={index}
        />
      ))}
    </MeterParts>
  );
}

/**
 * An allowance drawn: a cell for each use, the used ones in ink (never progress blue) and the ones
 * left pale. In a `row`, more than ten are a short meter instead, and one used up draws nothing:
 * all ink reads as full, and the row's "Back on …" says it. On a `screen` they are rows of ten
 * across the column.
 */
export function AllowanceCells({
  allowance,
  className,
  size = "row",
}: {
  allowance: Allowance;
  className?: string;
  size?: "row" | "screen";
}) {
  const total = Math.max(0, Math.round(allowance.total));
  const used = Math.min(total, Math.max(0, total - Math.round(allowance.left)));

  if (total === 0 || (size === "row" && used === total)) {
    return null;
  }

  if (size === "screen") {
    const rows = Array.from(
      { length: Math.ceil(total / MOST_CELLS) },
      (_, row) => row * MOST_CELLS,
    );

    return (
      <span
        aria-hidden="true"
        className={cn("flex w-full flex-col gap-1", className)}
        data-slot="allowance-cells"
      >
        {rows.map((start) => (
          <Cells
            className="h-2"
            count={Math.min(MOST_CELLS, total - start)}
            key={start}
            slots={rows.length > 1 ? MOST_CELLS : undefined}
            used={Math.max(0, used - start)}
          />
        ))}
      </span>
    );
  }

  if (total > MOST_CELLS) {
    return (
      <Meter as="span" className={cn("w-12 shrink-0", className)} data-slot="allowance-cells">
        <MeterFill as="span" className={USED_CLASS} share={used / total} />
      </Meter>
    );
  }

  return (
    <span aria-hidden="true" className={cn("flex shrink-0", className)} data-slot="allowance-cells">
      <Cells className="w-auto *:w-3.5 *:flex-none" count={total} used={used} />
    </span>
  );
}

const READOUT_CLASS =
  "text-muted-foreground text-compact font-medium [&_strong]:text-readout [&_strong]:text-foreground";

/**
 * An allowance on the screen a refusal takes: what's left ("0 of 20 left") and the day more comes
 * back beside it ("more on Dec 27"), over the cells. In each, the part in `<strong>` is the figure.
 */
export function AllowanceReadout({
  allowance,
  back,
  className,
  left,
}: {
  allowance: Allowance;
  back?: ReactNode;
  className?: string;
  left: ReactNode;
}) {
  return (
    <div className={cn("flex w-full flex-col gap-2.5", className)} data-slot="allowance-readout">
      <div className="flex flex-wrap items-end justify-between gap-x-3 gap-y-1">
        <p className={cn(READOUT_CLASS, "[&_strong]:text-4xl")}>{left}</p>
        {back && <p className={cn(READOUT_CLASS, "[&_strong]:text-2xl")}>{back}</p>}
      </div>
      <AllowanceCells allowance={allowance} size="screen" />
    </div>
  );
}

/**
 * A limit as one row, where the thing it limits is started: its mark, what's limited, the allowance
 * as cells, what's left or the day more comes back, and at most one small action. `said` is the
 * whole fact as a sentence: a screen reader hears it in place of the drawn parts, and it stays the
 * same element when the row has nothing to draw and shows it instead.
 */
export function LimitRow({
  action,
  allowance,
  children,
  className,
  mark,
  said,
  when,
}: {
  action?: ReactNode;
  allowance?: Allowance | null;
  /** What's limited, in a word or two. Without it, `said` is the row's words. */
  children?: ReactNode;
  className?: string;
  /** A lock unless the row says another. */
  mark?: ReactNode;
  said?: ReactNode;
  /** What's left ("2 left") or when more comes back ("Back tomorrow"), in a few words. */
  when?: ReactNode;
}) {
  return (
    <div
      className={cn(
        "flex min-h-11 w-full flex-wrap items-center gap-x-3 gap-y-2 py-1.5 text-sm",
        className,
      )}
      data-slot="limit-row"
    >
      <span
        aria-hidden="true"
        className="text-muted-foreground flex h-5 w-4 shrink-0 items-center justify-center [&_svg]:size-3.5"
      >
        {mark ?? <LockIcon aria-hidden="true" />}
      </span>

      <p className="min-w-0 flex-1 basis-24 leading-5 font-medium" data-slot="limit-row-label">
        {children && <span aria-hidden={said ? true : undefined}>{children}</span>}
        {said && (
          <span className={children ? "sr-only" : undefined} data-slot="limit-row-said">
            {said}
          </span>
        )}
      </p>

      {(allowance || when || action) && (
        <span className="flex max-w-full flex-wrap items-center gap-x-3 gap-y-2">
          {allowance && <AllowanceCells allowance={allowance} />}
          {when && (
            <span
              aria-hidden={said ? true : undefined}
              className="shrink-0 font-mono text-xs tabular-nums"
              data-slot="limit-row-when"
            >
              {when}
            </span>
          )}
          {action}
        </span>
      )}
    </div>
  );
}
