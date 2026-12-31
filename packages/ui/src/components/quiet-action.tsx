import { Button, buttonVariants } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";

/**
 * Below `lg` the quiet action takes a line of its own over the main one in any bar's row. Its box
 * keeps its 44px to press, but it draws no edge, so the blank over and under its words is all the
 * room it needs: it takes the bar's room over it and the gap under it, and its words sit close and
 * even between the bar's top and the main action.
 */
const QUIET_ACTION_CLASS = cn(
  "text-muted-foreground min-h-11 py-2 max-lg:basis-full",
  "max-lg:[:is([data-stacked],[data-slot=bottom-bar-actions])>&:first-child:not(:last-child)]:-mt-[max(16px,var(--page-gutter))]",
  "max-lg:[:is([data-stacked],[data-slot=bottom-bar-actions])>&:first-child:not(:last-child)]:-mb-2",
);

/** The other action in a bottom bar, before the main one and quiet beside it: Skip, Later, See plan. Never outlined. */
function QuietAction({
  className,
  ...props
}: Omit<React.ComponentProps<typeof Button>, "size" | "variant">) {
  return (
    <Button
      className={cn(QUIET_ACTION_CLASS, className)}
      focusableWhenDisabled
      size="xl"
      variant="ghost"
      {...props}
    />
  );
}

/** `QuietAction`'s look for a link. */
const QUIET_ACTION_LINK_CLASS = cn(
  buttonVariants({ size: "xl", variant: "ghost" }),
  QUIET_ACTION_CLASS,
);

export { QUIET_ACTION_LINK_CLASS, QuietAction };
