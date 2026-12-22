import { splitExcerpt } from "@zoonk/core/library/activities/excerpt-passages";
import { cn } from "@zoonk/ui/lib/utils";
import { CheckIcon, XIcon } from "lucide-react";

type PassageState = "correct" | "incorrect" | "missed" | "marked" | "unmarked";

function passageState({
  isChecked,
  isMarked,
  isTarget,
}: {
  isChecked: boolean;
  isMarked: boolean;
  isTarget: boolean;
}): PassageState {
  if (!isChecked) {
    return isMarked ? "marked" : "unmarked";
  }

  if (isTarget) {
    return isMarked ? "correct" : "missed";
  }

  return isMarked ? "incorrect" : "unmarked";
}

const PASSAGE_CLASS: Record<PassageState, string> = {
  correct: "bg-success/15 text-foreground",
  incorrect: "bg-destructive/15 text-foreground",
  marked: "bg-selected-tint not-data-[held=unchecked]:forced-fill text-foreground",
  missed: "decoration-success-text underline decoration-2 decoration-dashed underline-offset-4",
  unmarked:
    "decoration-viz-accent/60 hover:bg-accent underline decoration-dotted decoration-2 underline-offset-4",
};

/** A mark on the phrase's last corner takes no room in the line, so a check never rewraps a source. */
function PassageMark({ isRight }: { isRight: boolean }) {
  const Mark = isRight ? CheckIcon : XIcon;

  return (
    <span
      aria-hidden="true"
      className={cn(
        "text-background absolute -inset-e-1.5 -bottom-2 flex size-3 items-center justify-center rounded-full",
        isRight ? "bg-success" : "bg-destructive",
      )}
    >
      <Mark
        className={cn("in-data-arrives:animate-draw size-2", isRight && "[--draw-from:-24]")}
        strokeWidth={3}
      />
    </span>
  );
}

function Passage({
  hitArea,
  disabled,
  onToggle,
  state,
  text,
}: {
  hitArea: string | undefined;
  disabled: boolean;
  onToggle: () => void;
  state: PassageState;
  text: string;
}) {
  const isChecked = state === "marked" || state === "correct" || state === "incorrect";

  return (
    <span
      aria-checked={isChecked}
      aria-disabled={disabled || undefined}
      className={cn(
        "focus-visible:ring-ring/50 data-[held=checked]:bg-selected-tint data-[held=checked]:forced-fill data-[held=checked]:text-foreground relative rounded-sm [box-decoration-break:clone] py-0.5 outline-none focus-visible:ring-[3px] data-[held=unchecked]:bg-transparent! motion-safe:transition-colors",
        !disabled && "cursor-pointer",
        !disabled && hitArea,
        PASSAGE_CLASS[state],
      )}
      data-slot="source-passage"
      onClick={disabled ? undefined : onToggle}
      onKeyDown={(event) => {
        if (!disabled && (event.key === " " || event.key === "Enter")) {
          event.preventDefault();
          event.stopPropagation();

          if (!event.repeat) {
            onToggle();
          }
        }
      }}
      role="checkbox"
      tabIndex={disabled ? -1 : 0}
    >
      {text}
      {(state === "correct" || state === "incorrect") && (
        <PassageMark isRight={state === "correct"} />
      )}
    </span>
  );
}

function room(neighbor: { passageId: string | null; text: string } | undefined) {
  return (
    !neighbor ||
    (neighbor.passageId === null &&
      (neighbor.text.includes("\n") || neighbor.text.trim().length >= 2))
  );
}

export function MarkedExcerpt({
  excerpt,
  passages,
  isChecked,
  marked,
  onToggle,
  showUnmarked = true,
}: {
  excerpt: string;
  passages: readonly { id: string; isTarget: boolean; text: string; occurrence?: number }[];
  isChecked: boolean;
  marked: readonly string[];
  onToggle: (id: string) => void;
  showUnmarked?: boolean;
}) {
  const segments = splitExcerpt(excerpt, passages);

  return segments.map((segment, segmentIndex) => {
    const passage = passages.find((item) => item.id === segment.passageId);
    const isMarked = passage !== undefined && marked.includes(passage.id);

    return passage && (showUnmarked || isMarked || passage.isTarget) ? (
      <Passage
        hitArea={
          segment.text.length <= 3
            ? cn(
                "after:absolute after:inset-y-0 after:top-1/2 after:h-lh after:-translate-y-1/2",
                room(segments[segmentIndex - 1]) ? "after:-inset-s-2.5" : "after:inset-s-0",
                room(segments[segmentIndex + 1]) ? "after:-inset-e-2.5" : "after:inset-e-0",
              )
            : undefined
        }
        disabled={isChecked}
        key={`passage-${passage.id}`}
        onToggle={() => onToggle(passage.id)}
        state={passageState({ isChecked, isMarked, isTarget: passage.isTarget })}
        text={segment.text}
      />
    ) : (
      // oxlint-disable-next-line react/no-array-index-key -- The text between passages is fixed and has no ID, so its place is its identity.
      <span key={segmentIndex}>{segment.text}</span>
    );
  });
}

export function toggleMark(marked: readonly string[], id: string) {
  return marked.includes(id) ? marked.filter((item) => item !== id) : [...marked, id];
}
