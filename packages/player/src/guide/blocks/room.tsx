import { cn } from "@zoonk/ui/lib/utils";

/**
 * Holds the room of everything a press can put here, so nothing around it moves when one does.
 * `others` are never seen or read. `keepsWords` grows with its longest word instead of breaking it.
 */
export function Room({
  children,
  className,
  keepsWords = false,
  others,
}: {
  children: React.ReactNode;
  className?: string;
  keepsWords?: boolean;
  others: readonly React.ReactNode[];
}) {
  const width = keepsWords ? undefined : "min-w-0";

  return (
    <span
      className={cn("grid *:col-start-1 *:row-start-1", !keepsWords && "grid-cols-1", className)}
    >
      <span className={width}>{children}</span>
      {others.map((other, index) => (
        // oxlint-disable-next-line react/no-array-index-key -- What a turn can draw keeps its order.
        <span aria-hidden="true" className={cn("invisible", width)} inert key={index}>
          {other}
        </span>
      ))}
    </span>
  );
}
