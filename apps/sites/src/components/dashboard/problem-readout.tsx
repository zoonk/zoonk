import { type ProblemSummary } from "@zoonk/core/brands/problems/list-brand-problems";
import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { useAskedLabel } from "./asked-count";

/** People and tickets are different facts here, so each has its own number. */
export function ProblemReadout({ problem }: { problem: ProblemSummary }) {
  const { people, tickets } = problem;
  const peopleLabel = useAskedLabel({ people, tickets: 0 });
  const ticketsLabel = useAskedLabel({ people: 0, tickets });

  return (
    <div className="flex flex-wrap gap-x-10 gap-y-4">
      {people > 0 && <BigQuantity>{peopleLabel}</BigQuantity>}
      {tickets > 0 && <BigQuantity>{ticketsLabel}</BigQuantity>}
    </div>
  );
}
