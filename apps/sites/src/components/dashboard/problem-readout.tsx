import { type ProblemSummary } from "@zoonk/core/brands/problems/list-brand-problems";
import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { useExtracted } from "next-intl";

/** People and tickets are different facts here, so each has its own number. */
export function ProblemReadout({ problem }: { problem: ProblemSummary }) {
  const t = useExtracted();
  const { people, tickets } = problem;

  return (
    <div className="flex flex-wrap gap-x-10 gap-y-4">
      {people > 0 && (
        <BigQuantity>
          {t("{people, plural, =0 {# people} one {# person} other {# people}}", { people })}
        </BigQuantity>
      )}
      {tickets > 0 && (
        <BigQuantity>
          {t("{tickets, plural, one {# ticket} other {# tickets}}", { tickets })}
        </BigQuantity>
      )}
    </div>
  );
}
