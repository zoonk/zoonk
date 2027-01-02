export function SquareReadout({ under, value }: { under: React.ReactNode; value: string }) {
  return (
    value && (
      <span className="flex flex-col items-end">
        <span className="text-2xl font-semibold tabular-nums">{value}</span>
        {under && (
          <span className="text-muted-foreground text-sm whitespace-nowrap tabular-nums">
            {under}
          </span>
        )}
      </span>
    )
  );
}
