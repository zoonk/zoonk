import { cn } from "@zoonk/ui/lib/utils";
import { CheckIcon, FastForwardIcon } from "lucide-react";

type MarkStatus = "done" | "next" | "skipped" | "todo";

export function DoneMark({ className }: { className?: string }) {
  return (
    <CheckIcon
      aria-hidden="true"
      // Lucide's check is drawn half a unit of its 24 above its box's middle: centered at any size.
      className={cn("text-progress size-4 shrink-0 translate-y-[2.0833%]", className)}
      data-slot="done-mark"
    />
  );
}

/** A block the learner skipped: a hollow ring where its kind's mark was. */
export function SkippedMark({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "ring-muted-foreground/50 size-2 shrink-0 rounded-full ring-[1.5px] ring-inset",
        className,
      )}
      data-slot="skipped-mark"
    />
  );
}

/**
 * Where a chapter, lesson, topic or phase stands, the same in every list of one kind: done is a blue
 * check, skipped because the learner showed they know it a muted fast-forward, the next one the
 * learner's blue dot with a halo, and one ahead a faint dot. `ChapterMark` adds a ring for one begun.
 */
export function StatusMark({
  className,
  label,
  status,
}: {
  className?: string;
  label?: string;
  status: MarkStatus;
}) {
  return (
    <span
      aria-hidden={label ? undefined : true}
      aria-label={label}
      className={cn("flex size-4 shrink-0 items-center justify-center", className)}
      data-slot="status-mark"
      data-status={status}
      role={label ? "img" : undefined}
    >
      {status === "done" && <DoneMark />}
      {status === "skipped" && (
        <FastForwardIcon aria-hidden="true" className="text-muted-foreground size-3 fill-current" />
      )}
      {status === "next" && (
        <span className="bg-progress ring-progress/25 size-2 rounded-full ring-3" />
      )}
      {status === "todo" && <span className="bg-foreground/20 size-2 rounded-full" />}
    </span>
  );
}
