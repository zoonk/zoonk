import { Flag, isFlagCode } from "@zoonk/ui/components/language-flag";
import { cn } from "@zoonk/ui/lib/utils";
import { PlusIcon } from "lucide-react";

type GoalMarkGoal = { displayName: string; languageFlag: string | null };

function getFirstLetter(title: string): string {
  const [first] = new Intl.Segmenter().segment(title.trim());
  return first?.segment ?? "";
}

/**
 * Neutral, not a color per goal: every hue already means something. Server components draw it too.
 */
const GOAL_TILE_CLASS =
  "bg-muted text-foreground ring-input text-2xs grid size-4 shrink-0 place-items-center rounded-sm leading-none font-semibold uppercase ring-1 ring-inset";

export function GoalMark({ className, goal }: { className?: string; goal: GoalMarkGoal }) {
  if (isFlagCode(goal.languageFlag)) {
    return <Flag className={cn("w-4 shrink-0", className)} code={goal.languageFlag} />;
  }

  return (
    <span aria-hidden="true" className={cn(GOAL_TILE_CLASS, className)}>
      {getFirstLetter(goal.displayName)}
    </span>
  );
}

/** Holds a goal's place before there is one, so the bar starts on the same edge either way. */
export function NoGoalMark() {
  return (
    <span aria-hidden="true" className={GOAL_TILE_CLASS}>
      <PlusIcon className="size-3" />
    </span>
  );
}
