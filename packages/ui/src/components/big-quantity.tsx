import { splitQuantity } from "@zoonk/ui/lib/quantity-parts";
import { cn } from "@zoonk/ui/lib/utils";

/** A readout's unit: small and muted beside its number. */
export const QUANTITY_UNIT_CLASS =
  "text-muted-foreground text-[max(0.45em,0.8125rem)] font-medium tracking-[-0.01em]";

/** A number never breaks across lines, a range's dash included; its unit may wrap under it. */
export function BigQuantity({ children, className }: { children: string; className?: string }) {
  return (
    <span className={cn("text-readout font-sans", className)} data-slot="big-quantity">
      {splitQuantity(children).map((part, index) =>
        part.numeric ? (
          <span className="whitespace-nowrap" key={index}>
            {part.text}
          </span>
        ) : (
          <span className={QUANTITY_UNIT_CLASS} key={index}>
            {part.text}
          </span>
        ),
      )}
    </span>
  );
}
