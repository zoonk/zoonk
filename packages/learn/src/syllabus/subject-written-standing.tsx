"use client";

import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { PageSection } from "../_components/page";
import { StepRow, StepRows } from "../_components/step-card";
import { useFormatScore } from "../essay/essay-labels";
import { useMinimumLine } from "../exam/use-subject-score";
import { getMinimumPoints, getMinimumShare } from "../writing/minimum-points";
import { MinimumLegend, PointsMeter, PointsReadout } from "../writing/points-readout";
import { useWritingTaskName } from "../writing/writing-header";
import { useFormatPointsRange } from "../writing/writing-labels";
import { WrittenStandingLine } from "../writing/written-standing";
import { type WrittenSubject } from "./subject-written-score";

/** Where the learner stands on the written part, once an answer was graded in points. */
export function hasWrittenStanding(written: WrittenSubject | null): written is WrittenSubject {
  return written !== null && written.points.range !== null;
}

/**
 * The part's estimated points, its own minimum, and each question's share of them. The aside on a
 * computer gives it its own title, as it does Preparation.
 */
export function WrittenStanding({ titled, written }: { titled: boolean; written: WrittenSubject }) {
  const t = useExtracted();
  const formatScore = useFormatScore();
  const formatRange = useFormatPointsRange();
  const minimumLine = useMinimumLine();
  const taskName = useWritingTaskName();
  const { max, minimum, range, standing, tasks } = written.points;

  if (!range) {
    return null;
  }

  const title = t("Estimated score");

  const hasVerdict =
    minimum &&
    (standing === "met" || standing === "unmeasured") &&
    getMinimumPoints({ max, minimum }) !== null;

  const decimals = written.points.decimals ?? written.decimals;

  return (
    <PageSection aria-label={title}>
      {titled && <span className="text-muted-foreground text-sm">{title}</span>}
      <div className="flex flex-col gap-3">
        <PointsReadout decimals={decimals} max={max ?? undefined} range={range} />
        {max !== null && (
          <PointsMeter
            max={max}
            minimumShare={minimum && getMinimumShare({ max, minimum })}
            range={range}
          />
        )}
        {hasVerdict ? (
          <WrittenStandingLine part={written.points} />
        ) : (
          minimum && <MinimumLegend>{minimumLine(written.points)}</MinimumLegend>
        )}
      </div>
      {tasks.length > 1 && tasks.some((task) => task.range) && (
        <StepRows>
          {tasks.map((task) => (
            <StepRow key={task.key}>
              <span className="min-w-0 flex-1">
                {taskName({ task: task.writingTask, title: task.name })}
              </span>
              <span
                className={cn(
                  "shrink-0 font-mono text-xs tabular-nums",
                  (!task.range || task.max === null) && "text-muted-foreground font-sans",
                )}
              >
                {task.range && task.max !== null
                  ? t("{range} of {max}", {
                      max: formatScore(task.max),
                      range: formatRange(task.range, { decimals }),
                    })
                  : t("Not measured yet")}
              </span>
            </StepRow>
          ))}
        </StepRows>
      )}
    </PageSection>
  );
}
