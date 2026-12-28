import { TASK_COLUMN_CLASS } from "@zoonk/learn/_components/task-layout";
import { cn } from "@zoonk/ui/lib/utils";

export function PlayerContentFrame({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div className={cn(TASK_COLUMN_CLASS, className)} data-slot="player-content-frame" {...props} />
  );
}

/** Below `lg` the word bank waits above the action bar, so it holds still under the thumb while the answer grows. */
export const FILL_FOR_WORD_BANK_CLASS = "max-lg:flex-1";

/** On a phone a lesson's endings share the height that's left, so their pictures are as large as fits. */
export const FILL_FOR_ENDINGS_CLASS = "max-sm:flex-1";

/** The bank sits against the bar, and the answer grows into the room above it, so the bank never moves. */
export const WORD_BANK_AT_BOTTOM_CLASS = "max-lg:mt-auto";

/** Inside a task's body, such as mistake practice, the body's padding is the step's. */
export function InteractiveStepLayout({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <PlayerContentFrame
      className={cn(
        "flex flex-col gap-[min(1rem,16px)] pt-[min(1rem,16px)] pb-6 in-data-[slot=task-body]:py-0",
        className,
      )}
      data-slot="interactive-step-layout"
      {...props}
    />
  );
}
