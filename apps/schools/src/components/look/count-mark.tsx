import { cn } from "@zoonk/ui/lib/utils";

/** How many: black waits for whoever is reading, amber is somebody who needs them. */
export function CountMark({
  className,
  count,
  label,
  tone = "todo",
}: {
  className?: string;
  count: number;
  /** What they are, for a screen reader. */
  label: string;
  tone?: "needed" | "todo";
}) {
  return (
    <span
      className={cn(
        "grid h-6 min-w-6 place-items-center rounded-full px-1.5 text-xs font-semibold tabular-nums forced-color-adjust-none",
        tone === "needed" ? "bg-warning text-black" : "bg-foreground text-background",
        className,
      )}
      data-slot="count-mark"
      data-tone={tone}
    >
      <span aria-hidden="true">{count}</span>
      <span className="sr-only">{label}</span>
    </span>
  );
}
