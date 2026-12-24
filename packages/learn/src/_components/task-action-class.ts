import { buttonVariants } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";

/**
 * Apart from the task frame, so a page whose button only takes the task's sizes (the home page's
 * goal box, the error page) doesn't load the frame's sidebar and layout.
 */
export const TASK_WRAPPING_ACTION_CLASS = "min-h-11 py-2";

/** Its label wraps only when it's wider than a whole line: beside another button it takes its own line first. */
export const TASK_MAIN_ACTION_CLASS = cn(
  TASK_WRAPPING_ACTION_CLASS,
  "grow focus-visible:ring-inset disabled:focus-visible:border-transparent disabled:focus-visible:ring-0 lg:min-w-40 lg:shrink-0 lg:grow-0",
);

/**
 * Below `lg` the quiet action takes a line of its own over the main one in any bar's row. Its box
 * keeps its 44px to press, but it draws no edge, so the blank over and under its words is all the
 * room it needs: it takes the bar's room over it and the gap under it, and its words sit close and
 * even between the bar's top and the main action.
 */
export const OTHER_ACTION_CLASS = cn(
  TASK_WRAPPING_ACTION_CLASS,
  "text-muted-foreground max-lg:basis-full",
  "max-lg:[:is([data-stacked],[data-slot=bottom-bar-actions])>&:first-child:not(:last-child)]:-mt-[max(16px,var(--page-gutter))]",
  "max-lg:[:is([data-stacked],[data-slot=bottom-bar-actions])>&:first-child:not(:last-child)]:-mb-2",
);

export const OTHER_ACTION_LINK_CLASS = cn(
  buttonVariants({ size: "xl", variant: "ghost" }),
  OTHER_ACTION_CLASS,
);
