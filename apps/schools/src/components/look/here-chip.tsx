import { ProgressRing } from "@zoonk/learn/_components/progress-ring";
import { LearnLink } from "@zoonk/learn/learn-link";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";

const RING_STROKE = 17;

/** How many of a class are here. It opens attendance again, since who's here changes all morning. */
export function HereChip({
  className,
  href,
  taken,
}: {
  className?: string;
  href: string;
  /** Null until somebody took attendance. */
  taken: { here: number; of: number } | null;
}) {
  const t = useExtracted();

  return (
    <LearnLink
      className={cn(
        "bg-muted hover:bg-surface-3 @min-[32rem]/cover:bg-background @min-[32rem]/cover:hover:bg-background/70 focus-visible:ring-ring/50 press hit-area relative inline-flex h-9 w-fit shrink-0 items-center gap-2 rounded-full px-3 text-sm font-medium whitespace-nowrap outline-none focus-visible:ring-[3px]",
        className,
      )}
      data-slot="here-chip"
      href={href}
    >
      {taken && (
        <ProgressRing
          className="size-5"
          share={taken.of > 0 ? taken.here / taken.of : 0}
          strokeWidth={RING_STROKE}
        />
      )}
      {taken
        ? t({
            description:
              "On a button. How many students are here, of how many in the class. Opens attendance.",
            message: "{here, number} of {of, number} here",
            values: taken,
          })
        : t("Attendance")}
    </LearnLink>
  );
}
