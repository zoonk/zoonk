"use client";

import { Switch as SwitchPrimitive } from "@base-ui/react/switch";
import { BusySpinner } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";

/**
 * Off is quiet, a pale track with its knob at the start; on is the text color. The knob's place says
 * the state, so the off track turns dark only when the device asks for more contrast. A press made
 * before the page hydrates (`data-held`) draws the state it asks for at once, with the spinner in the
 * knob until the press lands, so it never looks saved before it is.
 */
function Switch({
  className,
  size = "default",
  ...props
}: SwitchPrimitive.Root.Props & { size?: "sm" | "default" }) {
  return (
    <SwitchPrimitive.Root
      className={cn(
        "peer group/switch focus-visible:border-ring focus-visible:ring-ring/50 aria-invalid:border-destructive aria-invalid:ring-destructive/20 data-checked:bg-primary data-unchecked:bg-foreground/15 contrast-more:data-unchecked:bg-foreground/50 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40 hit-area relative inline-flex shrink-0 items-center rounded-full border border-transparent transition-colors outline-none focus-visible:ring-[3px] aria-invalid:ring-[3px] data-disabled:cursor-not-allowed data-disabled:opacity-50 data-[size=default]:h-[18.4px] data-[size=default]:w-[32px] data-[size=sm]:h-[14px] data-[size=sm]:w-[24px] forced-colors:data-checked:bg-[Highlight]",
        "data-[held=checked]:bg-primary! data-[held=unchecked]:bg-foreground/15! contrast-more:data-[held=unchecked]:bg-foreground/50! data-held:cursor-progress forced-colors:data-[held=checked]:bg-[Highlight]! forced-colors:data-[held=unchecked]:bg-[Canvas]!",
        className,
      )}
      data-size={size}
      data-slot="switch"
      // A press made before the page hydrates marks it held.
      suppressHydrationWarning
      {...props}
    >
      <SwitchPrimitive.Thumb
        className={cn(
          "bg-background dark:data-unchecked:bg-muted-foreground pointer-events-none relative block rounded-full shadow-xs ring-0 transition-transform group-data-[size=default]/switch:size-[16px] group-data-[size=sm]/switch:size-[12px] group-data-[size=default]/switch:data-checked:translate-x-[calc(100%-2px)] group-data-[size=sm]/switch:data-checked:translate-x-[calc(100%-2px)] group-data-[size=default]/switch:data-unchecked:translate-x-0 group-data-[size=sm]/switch:data-unchecked:translate-x-0 dark:shadow-none forced-colors:bg-[ButtonText]!",
          "dark:group-data-[held=checked]/switch:bg-background! dark:group-data-[held=unchecked]/switch:bg-muted-foreground! group-data-[held=checked]/switch:translate-x-[calc(100%-2px)]! group-data-[held=unchecked]/switch:translate-x-0!",
        )}
        data-slot="switch-thumb"
      >
        <BusySpinner iconClassName="text-muted-foreground dark:text-foreground dark:group-data-[held=unchecked]/switch:text-background forced-colors:text-[ButtonFace] size-3/4" />
      </SwitchPrimitive.Thumb>
    </SwitchPrimitive.Root>
  );
}

/** A switch drawn as a value beside a row that opens its page, where it can't be pressed. */
function SwitchMark({ checked, className }: { checked: boolean; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-flex h-[18.4px] w-[32px] shrink-0 items-center rounded-full",
        checked ? "bg-primary" : "bg-foreground/15 contrast-more:bg-foreground/50",
        className,
      )}
      data-slot="switch-mark"
    >
      <span
        className={cn(
          "block size-[16px] rounded-full shadow-xs dark:shadow-none",
          checked
            ? "bg-background translate-x-[calc(100%-1px)]"
            : "bg-background dark:bg-muted-foreground translate-x-px",
        )}
      />
    </span>
  );
}

export { Switch, SwitchMark };
