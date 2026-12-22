import { cn } from "@zoonk/ui/lib/utils";
import { ACTIVITY_COLOR } from "../_utils/activity-colors";

export type NoteMarkKind = "correct" | "heard" | "kept" | "missed" | "new" | "removed" | "wrong";

const OPEN = "bg-background";

const FILLED = "forced-fill";

const MARK_CLASSES: Record<NoteMarkKind, string> = {
  correct: cn(ACTIVITY_COLOR.right.solid, FILLED),
  heard: cn(ACTIVITY_COLOR.data.solid, FILLED),
  kept: cn(ACTIVITY_COLOR.placed.solid, FILLED),
  missed: cn(ACTIVITY_COLOR.missed.box, ACTIVITY_COLOR.missed.text, OPEN),
  new: cn(ACTIVITY_COLOR.data.solid, FILLED),
  removed: cn(ACTIVITY_COLOR.guess.box, ACTIVITY_COLOR.guess.text, OPEN),
  wrong: cn("border-destructive border-2", ACTIVITY_COLOR.wrong.text, OPEN),
};

export function NoteMark({
  className,
  kind,
  label,
}: {
  className?: string;
  kind: NoteMarkKind;
  label: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold tabular-nums",
        MARK_CLASSES[kind],
        className,
      )}
      data-slot="note-mark"
    >
      {label}
    </span>
  );
}
