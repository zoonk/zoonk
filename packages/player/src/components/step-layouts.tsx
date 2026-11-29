import { TASK_COLUMN_CLASS } from "@zoonk/learn/_components/task-layout";
import { cn } from "@zoonk/ui/lib/utils";

export function PlayerContentFrame({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div className={cn(TASK_COLUMN_CLASS, className)} data-slot="player-content-frame" {...props} />
  );
}

/** Below `lg` the word bank waits above the action bar, so it holds still under the thumb while the answer grows. */
const FILL_FOR_WORD_BANK_CLASS = "max-lg:has-data-[slot=word-bank]:flex-1";

/** What a check adds goes above the bottom-anchored bank, in the room the answer grows into, so the bank never moves. */
export const WORD_BANK_AT_BOTTOM_CLASS = "max-lg:mt-auto max-lg:flex-col-reverse";

/** From `sm` the opening map sits in the middle of the room under the scene instead of hugging its text. */
const FILL_FOR_OPENING_MAP_CLASS = "sm:has-data-[slot=opening-map]:flex-1";

export const FILL_SCREEN_CLASS = cn(FILL_FOR_WORD_BANK_CLASS, FILL_FOR_OPENING_MAP_CLASS);

/** Inside a task's body, such as mistake practice, the body's padding is the step's. */
export function InteractiveStepLayout({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <PlayerContentFrame
      className={cn(
        "flex flex-col gap-4 pt-4 pb-6 in-data-[slot=task-body]:py-0",
        FILL_FOR_WORD_BANK_CLASS,
        className,
      )}
      data-slot="interactive-step-layout"
      {...props}
    />
  );
}
