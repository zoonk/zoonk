import { type AskedProblem } from "@zoonk/core/brands/problems/list-brand-problems";
import { Surface } from "@zoonk/learn/_components/surface";
import { LearnLink } from "@zoonk/learn/learn-link";
import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { useAskedLabel } from "./asked-count";
import { MakeLessonLink } from "./make-lesson";

/** What to do first: what people ask most that no lesson answers. */
export function TopProblem({ problem }: { problem: AskedProblem }) {
  const asked = useAskedLabel(problem);

  return (
    <Surface className="flex flex-col gap-5 p-5 sm:flex-row sm:items-end sm:justify-between sm:p-7">
      <div className="flex min-w-0 flex-col gap-1.5">
        <BigQuantity>{asked}</BigQuantity>
        <h2 className="text-base font-medium text-balance wrap-anywhere" lang={problem.language}>
          <LearnLink
            className="soft-link hit-area relative"
            href={`/dashboard/problems/${problem.id}`}
          >
            {problem.title}
          </LearnLink>
        </h2>
      </div>
      <MakeLessonLink problemId={problem.id} />
    </Surface>
  );
}
