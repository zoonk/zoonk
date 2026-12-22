/** What's paid for, an amount to a line, on one edge. `note` is the one quiet line under its name. */
export function PriceRows({ rows }: { rows: { amount: string; name: string; note?: string }[] }) {
  return (
    <dl className="flex flex-col text-sm">
      {rows.map(({ amount, name, note }) => (
        <div
          className="flex items-baseline justify-between gap-4 border-t py-3.5 first:border-t-0 first:pt-0"
          key={name}
        >
          <dt className="flex min-w-0 flex-col gap-0.5 font-medium">
            {name}
            {note && <span className="text-muted-foreground font-normal">{note}</span>}
          </dt>
          <dd className="shrink-0 font-mono tabular-nums">{amount}</dd>
        </div>
      ))}
    </dl>
  );
}
