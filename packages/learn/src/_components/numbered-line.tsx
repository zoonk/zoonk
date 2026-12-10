import { cn } from "@zoonk/ui/lib/utils";
import { LESSON_BODY_CLASS } from "../rich-text/rich-text-blocks";

/** A list of one has nothing to count: its lone row drops the number and keeps the title's edge. */
export function listNumber(index: number, count: number): number | undefined {
  return count > 1 ? index + 1 : undefined;
}

export function NumberedLine({
  children,
  className,
  number,
  size = "lesson",
}: {
  children: React.ReactNode;
  className?: string;
  number?: number;
  size?: "lesson" | "row";
}) {
  return (
    <li
      className={cn("flex items-baseline", size === "row" ? "gap-2" : "gap-3", className)}
      data-slot="numbered-line"
    >
      {number !== undefined && (
        <span
          aria-hidden="true"
          className={cn(
            "text-muted-foreground w-4 shrink-0 font-mono tabular-nums",
            size === "row" ? "text-xs" : "text-sm",
          )}
        >
          {number}
        </span>
      )}
      <div
        className={cn(
          size === "row" ? "text-foreground text-sm" : LESSON_BODY_CLASS,
          "flex min-w-0 flex-1 flex-col gap-1",
        )}
      >
        {children}
      </div>
    </li>
  );
}
