/**
 * What ends the verdict's line: a count, a streak, the notebook's mark, then an action. With an
 * action the line wraps, and they take the next line together, at its end.
 */
export function VerdictBarEnd({ children }: { children: React.ReactNode }) {
  return (
    <div
      className="has-data-[slot=verdict-action]:ms-auto contents has-data-[slot=verdict-action]:flex has-data-[slot=verdict-action]:flex-wrap has-data-[slot=verdict-action]:items-center has-data-[slot=verdict-action]:justify-end has-data-[slot=verdict-action]:gap-2"
      data-slot="verdict-end"
    >
      {children}
    </div>
  );
}

/** An item in `VerdictBarEnd`. A second one (a count, then the notebook's mark) follows the first. */
export const VERDICT_END_CLASS =
  "text-muted-foreground ms-auto text-xs font-medium [[data-verdict-end]~&]:ms-1";
