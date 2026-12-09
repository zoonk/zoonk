import { cn } from "@zoonk/ui/lib/utils";

const PERCENT = 100;

type MeterElement = "div" | "span";

export function Meter({
  as: Element = "div",
  className,
  ...props
}: React.HTMLAttributes<HTMLElement> & { as?: MeterElement }) {
  return (
    <Element
      aria-hidden="true"
      className={cn("bg-surface-3 rounded-meter block h-1.5 overflow-hidden", className)}
      data-slot="meter"
      {...props}
    />
  );
}

/** `share` is 0 to 1. */
export function MeterFill({
  as: Element = "div",
  className,
  share,
  style,
  ...props
}: React.HTMLAttributes<HTMLElement> & { as?: MeterElement; share: number }) {
  return (
    <Element
      className={cn("bg-foreground rounded-meter block h-full", className)}
      data-slot="meter-fill"
      style={{ ...style, width: `${Math.min(1, Math.max(0, share)) * PERCENT}%` }}
      {...props}
    />
  );
}

export const METER_PARTS_CLASS = "flex h-1.5 w-full gap-0.5";

export function MeterParts({
  as: Element = "div",
  className,
  ...props
}: React.HTMLAttributes<HTMLElement> & { as?: MeterElement }) {
  return (
    <Element
      aria-hidden="true"
      className={cn(METER_PARTS_CLASS, className)}
      data-slot="meter-parts"
      {...props}
    />
  );
}

/** `dashed` is a part with nothing behind it yet, such as a phase the time left can't cover. */
export function MeterPart({
  as: Element = "div",
  className,
  dashed = false,
  style,
  weight = 1,
  ...props
}: React.HTMLAttributes<HTMLElement> & { as?: MeterElement; dashed?: boolean; weight?: number }) {
  return (
    <Element
      className={cn(
        "rounded-meter block h-full min-w-1 basis-0",
        dashed ? "border-foreground/35 border border-dashed" : "bg-surface-3",
        className,
      )}
      data-dashed={dashed || undefined}
      data-slot="meter-part"
      style={{ ...style, flexGrow: Math.max(0, weight) }}
      {...props}
    />
  );
}

/** A notch across a meter at `share` (0 to 1), such as a minimum to reach; its parent is `relative`. */
export function MeterTick({
  className,
  share,
  style,
  ...props
}: React.HTMLAttributes<HTMLSpanElement> & { share: number }) {
  return (
    <span
      aria-hidden="true"
      className={cn("bg-foreground absolute -inset-y-1 -ms-px w-0.5 rounded-full", className)}
      data-slot="meter-tick"
      style={{ ...style, insetInlineStart: `${Math.min(1, Math.max(0, share)) * PERCENT}%` }}
      {...props}
    />
  );
}
