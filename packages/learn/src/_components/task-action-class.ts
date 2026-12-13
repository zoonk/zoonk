import { cn } from "@zoonk/ui/lib/utils";

/**
 * Apart from the task frame, so a page whose button only takes the task's sizes (the home page's
 * goal box, the error page) doesn't load the frame's sidebar and layout.
 */
export const TASK_WRAPPING_ACTION_CLASS =
  "h-auto min-h-11 max-w-full shrink py-2 text-center text-balance whitespace-normal";

/** Its label wraps only when it's wider than a whole line: beside another button it takes its own line first. */
export const TASK_MAIN_ACTION_CLASS = cn(
  TASK_WRAPPING_ACTION_CLASS,
  "grow lg:min-w-40 lg:shrink-0 lg:grow-0",
);
