import { cn } from "@zoonk/ui/lib/utils";

/**
 * Holds the room of everything a press can put here, so nothing around it moves when one does.
 * `others` are never seen or read.
 */
export function Room({
  children,
  className,
  others,
}: {
  children: React.ReactNode;
  className?: string;
  others: readonly React.ReactNode[];
}) {
  return (
    <span className={cn("grid grid-cols-1 *:col-start-1 *:row-start-1", className)}>
      <span className="min-w-0">{children}</span>
      {others.map((other, index) => (
        // oxlint-disable-next-line react/no-array-index-key -- What a turn can draw keeps its order.
        <span aria-hidden="true" className="invisible min-w-0" inert key={index}>
          {other}
        </span>
      ))}
    </span>
  );
}
