import { type CSSPropertiesWithVariables } from "@zoonk/ui/lib/css-variables";
import { cn } from "@zoonk/ui/lib/utils";

/** A whole pixel each: shares of the width round apart, so one dash would draw narrower. */
function dashWidth(total: number): CSSPropertiesWithVariables {
  return { "--dash": `round(down, calc((100% - ${total - 1} * 3px) / ${total}), 1px)` };
}

/** How far through a few steps someone is, one dash each. */
export function StepDots({
  className,
  current,
  label,
  total,
}: {
  className?: string;
  current: number;
  /** Says the same to a screen reader, such as "Step 2 of 4". */
  label: string;
  total: number;
}) {
  return (
    <div
      aria-label={label}
      className={cn("flex w-24 items-center justify-center gap-[3px]", className)}
      data-slot="step-dots"
      role="img"
      style={dashWidth(total)}
    >
      {Array.from({ length: total }, (_, index) => (
        <span
          className={cn(
            "h-1 w-(--dash) flex-none rounded-xs transition-colors motion-reduce:transition-none",
            index < current && "bg-success",
            index === current && "bg-success/40",
            index > current && "bg-surface-3",
          )}
          key={index}
        />
      ))}
    </div>
  );
}
