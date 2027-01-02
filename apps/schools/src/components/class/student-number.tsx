/** A student's number in their class, before their name, where the school keeps its lists by it. */
export function StudentNumber({ number }: { number: number }) {
  return (
    <span className="text-muted-foreground me-2 inline-block min-w-4 text-end font-mono text-xs font-normal tabular-nums">
      {number}
    </span>
  );
}
