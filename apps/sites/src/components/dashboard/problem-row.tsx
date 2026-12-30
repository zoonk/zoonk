import { type AskedProblem } from "@zoonk/core/brands/problems/list-brand-problems";
import {
  ListRowContent,
  ListRowDescription,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { Meter, MeterFill } from "@zoonk/ui/components/meter";
import { CheckIcon } from "lucide-react";
import { countAsks, useAskedLabel, useAskedNumber } from "./asked-count";

/**
 * Something people ask, with the lesson that answers it once there is one. Its bar is on the scale
 * `most` sets: null with nothing to compare.
 */
export function ProblemRow({ most, problem }: { most: number | null; problem: AskedProblem }) {
  const asked = useAskedLabel(problem);
  const toNumber = useAskedNumber();
  const { id, language, lesson, title } = problem;

  return (
    <ListRowLink href={`/dashboard/problems/${id}`}>
      <ListRowContent>
        <ListRowTitle lang={language}>{title}</ListRowTitle>
        {lesson && (
          <ListRowDescription className="flex items-center gap-1.5">
            <CheckIcon aria-hidden="true" className="text-success size-3.5 shrink-0" />
            <span className="truncate">{lesson.title}</span>
          </ListRowDescription>
        )}
      </ListRowContent>
      {most !== null && (
        <Meter as="span" className="h-2 w-20 shrink-0 self-center bg-transparent sm:w-48 lg:w-80">
          <MeterFill
            as="span"
            className={lesson ? "bg-foreground/15" : "bg-success"}
            share={countAsks(problem) / most}
          />
        </Meter>
      )}
      <ListRowTrailing className="min-w-8 justify-end">
        <span aria-hidden="true">{toNumber(problem)}</span>
        <span className="sr-only">{asked}</span>
      </ListRowTrailing>
    </ListRowLink>
  );
}
