import { type AskedProblem } from "@zoonk/core/brands/problems/list-brand-problems";
import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { useAskedLabel } from "./asked-count";

/** What visitors sent and what support answered are different facts, so each has its own number. */
export function ProblemReadout({ problem: { asks, tickets } }: { problem: AskedProblem }) {
  const asksLabel = useAskedLabel({ asks, tickets: 0 });
  const ticketsLabel = useAskedLabel({ asks: 0, tickets });

  return (
    <div className="flex flex-wrap gap-x-10 gap-y-4">
      {asks > 0 && <BigQuantity>{asksLabel}</BigQuantity>}
      {tickets > 0 && <BigQuantity>{ticketsLabel}</BigQuantity>}
    </div>
  );
}
