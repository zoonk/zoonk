import { type ProblemSummary } from "@zoonk/core/brands/problems/list-brand-problems";
import { Surface } from "@zoonk/learn/_components/surface";
import { LearnLink } from "@zoonk/learn/learn-link";
import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { buttonVariants } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { useAskedLabel } from "./asked-count";

/** What to do first: the problem most people have that no lesson answers. */
export function TopProblem({ problem }: { problem: ProblemSummary }) {
  const t = useExtracted();
  const asked = useAskedLabel(problem);

  return (
    <Surface className="flex flex-col gap-5 p-5 sm:flex-row sm:items-end sm:justify-between sm:p-7">
      <div className="flex min-w-0 flex-col gap-1.5">
        <BigQuantity>{asked}</BigQuantity>
        <h2 className="text-base font-medium text-balance wrap-anywhere">
          <LearnLink
            className="soft-link hit-area relative"
            href={`/dashboard/problems/${problem.id}`}
          >
            {problem.title}
          </LearnLink>
        </h2>
      </div>
      <LearnLink
        className={cn(buttonVariants({ size: "lg" }), "shrink-0")}
        href={`/dashboard/problems/${problem.id}`}
      >
        {t("View problem")}
      </LearnLink>
    </Surface>
  );
}
