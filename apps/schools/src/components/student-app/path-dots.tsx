import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";

/** How many things a path has, and which are done. */
export function PathDots({ done, of }: { done: number; of: number }) {
  const t = useExtracted();

  return (
    <span
      aria-label={t({
        description: "[path-activities] How many of the activities of a learning path are done.",
        message: "{done, number} of {of, number} done",
        values: { done, of },
      })}
      className="flex items-center gap-1"
      role="img"
    >
      {Array.from({ length: of }, (_, index) => (
        <span
          className={cn(
            "block size-2 rounded-full forced-color-adjust-none",
            index < done ? "bg-success" : "border-foreground/30 border-[1.5px]",
          )}
          key={index}
        />
      ))}
    </span>
  );
}
