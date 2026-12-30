import { cn } from "@zoonk/ui/lib/utils";
import { splitQuantity } from "../lib/quantity-parts";

/** A readout's unit: small and muted beside its number. */
export const QUANTITY_UNIT_CLASS =
  "text-muted-foreground text-[max(0.45em,0.8125rem)] font-medium tracking-[-0.01em]";

/**
 * Keep the figure together. A range wider than the column can wrap at its dash. `figure` stands in
 * the number's place, wherever the language puts it: a field to type another.
 */
export function BigQuantity({
  children,
  className,
  figure,
}: {
  children: string;
  className?: string;
  figure?: React.ReactNode;
}) {
  return (
    <span className={cn("text-readout font-sans", className)} data-slot="big-quantity">
      {splitQuantity(children).map((part, index) =>
        part.numeric ? (
          <span className="inline-block max-w-full" key={index}>
            {figure ?? part.text}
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
