"use client";

import { Toggle as TogglePrimitive } from "@base-ui/react/toggle";
import { BusyContent } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { type VariantProps, cva } from "class-variance-authority";

const toggleVariants = cva(
  "group/toggle hit-area hover:bg-muted/60 focus-visible:border-ring focus-visible:ring-ring/50 aria-pressed:bg-selected-tint aria-pressed:text-foreground aria-pressed:hover:bg-selected-tint aria-invalid:border-destructive aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 data-[held=checked]:bg-selected-tint data-[held=checked]:text-foreground picked:forced-fill relative inline-flex items-center justify-center gap-1 rounded-lg text-sm font-medium whitespace-nowrap transition-colors outline-none focus-visible:ring-[3px] disabled:pointer-events-none disabled:opacity-50 aria-disabled:pointer-events-none aria-disabled:opacity-50 data-held:cursor-progress data-[held=unchecked]:bg-transparent! [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    defaultVariants: { size: "default", variant: "default" },
    variants: {
      size: { default: "h-9 min-w-9 rounded-lg px-2.5", lg: "h-10 min-w-10 px-2.5" },
      variant: {
        default: "bg-transparent data-[held=unchecked]:text-inherit!",
        // Off, a line and a quiet label; on, the pick's fill takes the line's place.
        outline:
          "border-input text-muted-foreground contrast-more:aria-pressed:border-input contrast-more:data-[held=checked]:border-input data-[held=unchecked]:border-input! data-[held=unchecked]:text-muted-foreground! border bg-transparent aria-pressed:border-transparent data-[held=checked]:border-transparent",
      },
    },
  },
);

/** A choice that's a page of its own: a link that looks as pressed on the page it opens. */
export const TOGGLE_LINK_CLASS = cn(
  toggleVariants({ variant: "outline" }),
  "group/busy aria-[current=page]:bg-selected-tint aria-[current=page]:text-foreground aria-[current=page]:hover:bg-selected-tint contrast-more:aria-[current=page]:border-input data-held:bg-selected-tint data-held:text-foreground has-data-link-pending:bg-selected-tint shrink-0 aria-[current=page]:border-transparent",
);

/**
 * Base UI's Toggle has no `focusableWhenDisabled`, so it's added here to match Button. A press made
 * before the page hydrates draws the state it asks for, its label under the spinner until the press
 * lands, as a button's is.
 */
function Toggle({
  children,
  className,
  disabled,
  focusableWhenDisabled = false,
  onPressedChange,
  variant = "default",
  size = "default",
  ...props
}: TogglePrimitive.Props &
  VariantProps<typeof toggleVariants> & { focusableWhenDisabled?: boolean }) {
  const keepsFocus = Boolean(disabled) && focusableWhenDisabled;

  return (
    <TogglePrimitive
      aria-disabled={keepsFocus || undefined}
      className={cn(toggleVariants({ className, size, variant }))}
      data-slot="toggle"
      disabled={keepsFocus ? false : disabled}
      // A press made before the page hydrates marks it held, drawn in the state it asks for.
      suppressHydrationWarning
      onPressedChange={(pressed, details) =>
        keepsFocus ? details.cancel() : onPressedChange?.(pressed, details)
      }
      {...props}
    >
      <BusyContent>{children}</BusyContent>
    </TogglePrimitive>
  );
}

export { Toggle };
