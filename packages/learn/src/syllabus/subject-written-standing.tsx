"use client";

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

const UNMEASURED = "—";

/**
 * Whether the part can be estimated in points. A server from before `scale` says so by having
 * measured something in points; otherwise answers are graded by level.
 */
export function getWrittenScale(written: WrittenSubject): "levels" | "points" {
  if (written.scale) {
    return written.scale;
  }

  return written.points.range || written.answers.some(({ range }) => range) ? "points" : "levels";
}

/** No points estimate for this test yet: say how answers are graded instead of "not measured". */
function LevelsScale({ written }: { written: WrittenSubject }) {
  const t = useExtracted();
  const minimumLine = useMinimumLine()(written.points);

  return (
    <div className="flex flex-col gap-2 text-sm">
      <p className="text-muted-foreground text-pretty">
        {t(
          "Your answers are graded by level. A points estimate isn't available for this test yet.",
        )}
      </p>
      {minimumLine && <p className="text-muted-foreground">{minimumLine}</p>}
    </div>
  );
}

/** The part's estimated points, its own minimum, and each question's share of them. */
function PointsScale({ written }: { written: WrittenSubject }) {
  const t = useExtracted();
  const formatScore = useFormatScore();
  const formatRange = useFormatPointsRange();
  const minimumLine = useMinimumLine();
  const taskName = useWritingTaskName();
  const { max, minimum, range, standing, tasks } = written.points;

  const hasVerdict =
    range &&
    minimum &&
    (standing === "met" || standing === "unmeasured") &&
    getMinimumPoints({ max, minimum }) !== null;

  const decimals = written.points.decimals ?? written.decimals;

  return (
    <>
      <div className="flex flex-col gap-3">
        {range ? (
          <PointsReadout decimals={decimals} max={max ?? undefined} range={range} />
        ) : (
          <p className="text-muted-foreground flex items-center gap-3 text-sm">
            <span aria-hidden="true" className="text-readout text-foreground text-4xl leading-none">
              {UNMEASURED}
            </span>
            {t("Not measured yet")}
          </p>
        )}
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
          minimum &&
          (range ? (
            <MinimumLegend>{minimumLine(written.points)}</MinimumLegend>
          ) : (
            <p className="text-muted-foreground text-xs">{minimumLine(written.points)}</p>
          ))
        )}
      </div>
      {tasks.length > 1 && (
        <StepRows>
          {tasks.map((task) => (
            <StepRow key={task.key}>
              <span className="min-w-0 flex-1">
                {taskName({ task: task.writingTask, title: task.name })}
              </span>
              <span className="text-muted-foreground shrink-0 font-mono text-xs tabular-nums">
                {task.range && task.max !== null ? (
                  t("{range} of {max}", {
                    max: formatScore(task.max),
                    range: formatRange(task.range, { decimals }),
                  })
                ) : (
                  <span aria-label={t("Not measured yet")} role="img">
                    {UNMEASURED}
                  </span>
                )}
              </span>
            </StepRow>
          ))}
        </StepRows>
      )}
    </>
  );
}

/**
 * Where the learner stands on the written part: its points when it can be estimated in points,
 * else how it's graded. The aside on a computer gives it its own title, as it does Preparation.
 */
export function WrittenStanding({ titled, written }: { titled: boolean; written: WrittenSubject }) {
  const t = useExtracted();
  const levels = getWrittenScale(written) === "levels";
  const title = levels ? t("Grading") : t("Estimated score");

  return (
    <PageSection aria-label={title}>
      {titled && !levels && <span className="text-muted-foreground text-sm">{title}</span>}
      {levels ? <LevelsScale written={written} /> : <PointsScale written={written} />}
    </PageSection>
  );
}
