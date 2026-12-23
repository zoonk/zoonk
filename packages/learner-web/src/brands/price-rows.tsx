import { cn } from "@zoonk/ui/lib/utils";

/**
 * What's paid for, an amount to a line, on one edge. `note` is the one line under its name.
 * `large` amounts are prices to decide on, so what each one counts is as dark as its name; a bill's
 * lines only add up to its total.
 */
export function PriceRows({
  large = false,
  rows,
}: {
  large?: boolean;
  rows: { amount: string; name: string; note?: string }[];
}) {
  return (
    <dl className="flex flex-col text-sm">
      {rows.map(({ amount, name, note }) => (
        <div
          className="flex items-baseline justify-between gap-4 border-t py-3.5 first:border-t-0 first:pt-0"
          key={name}
        >
          <dt className="flex min-w-0 flex-col gap-0.5 font-medium">
            {name}
            {note && (
              <span className={cn("font-normal", !large && "text-muted-foreground")}>{note}</span>
            )}
          </dt>
          <dd
            className={cn("shrink-0 tabular-nums", large && "text-xl font-semibold tracking-tight")}
          >
            {amount}
          </dd>
        </div>
      ))}
    </dl>
  );
}
