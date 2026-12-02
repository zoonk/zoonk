import { splitQuantity } from "@zoonk/ui/lib/quantity-parts";
import { cn } from "@zoonk/ui/lib/utils";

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
          <span
            className="text-muted-foreground text-[max(0.45em,0.8125rem)] font-medium tracking-[-0.01em]"
            key={index}
          >
            {part.text}
          </span>
        ),
      )}
    </span>
  );
}
