"use client";

import { type WrittenProjection } from "@zoonk/core/exams/scoring/written-points-contract";
import { cn } from "@zoonk/ui/lib/utils";
import { FACT_SEPARATOR } from "@zoonk/utils/facts";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { EnterButton } from "../../_components/enter-button";
import { useScoreRange } from "../../_utils/use-score-range";
import { useFormatScore } from "../../essay/essay-labels";
import { useWriteNow } from "../../learn-context";
import { getMinimumShare } from "../../writing/minimum-points";
import { PointsMeter, PointsReadout } from "../../writing/points-readout";
import { useWritingTaskName } from "../../writing/writing-header";
import { useFormatPointsRange } from "../../writing/writing-labels";
import { WrittenStandingLine } from "../../writing/written-standing";
import { getProjectionWriteTask } from "./projection-write-task";

type Range = { high: number; low: number };

type Part = WrittenProjection["parts"][number];

/** A server from before `scale` says a part is in points by having measured it in points. */
function getPartScale(part: Part): "levels" | "points" {
  return part.scale ?? (part.range ? "points" : "levels");
}

function ScoreRow({
  children,
  decimals,
  levels = false,
  max,
  minimumShare = null,
  name,
  primary = false,
  range,
  scale,
  written = false,
}: {
  children?: React.ReactNode;
  decimals?: number;
  /** Graded by level: no points to wait for. */
  levels?: boolean;
  max: number | null;
  minimumShare?: number | null;
  name: string;
  primary?: boolean;
  range: Range | null;
  scale?: WrittenProjection["objectiveScale"];
  written?: boolean;
}) {
  const t = useExtracted();
  const formatRange = useFormatPointsRange();
  const formatScore = useFormatScore();

  const scoreRange = useScoreRange();

  const value = () => {
    if (range && max === null) {
      return scoreRange({ ...range, scale: scale ?? "irt" });
    }

    if (range && max !== null) {
      return t("{range} of {max}", {
        max: formatScore(max),
        range: formatRange(range, { decimals, kind: written ? "estimate" : undefined }),
      });
    }

    return levels ? t("Graded by level") : t("Not measured yet");
  };

  return (
    <div className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0" data-slot="score-row">
      {primary && range && max !== null ? (
        <>
          <span className="text-sm font-medium">{name}</span>
          <PointsReadout decimals={decimals} max={max} range={range} />
        </>
      ) : (
        <p className="flex items-baseline justify-between gap-4 text-sm">
          <span className="font-medium">{name}</span>
          <span
            className={cn(
              "font-mono text-xs tabular-nums",
              range && max === null && !written && "text-readout font-sans text-3xl",
              !range && "text-muted-foreground font-sans",
            )}
          >
            {value()}
          </span>
        </p>
      )}
      {max !== null && <PointsMeter max={max} minimumShare={minimumShare} range={range} />}
      {children}
    </div>
  );
}

/** Each question's share of a part with several, so one measured question shows before the rest. */
function TaskRows({ part }: { part: Part }) {
  const t = useExtracted();
  const formatRange = useFormatPointsRange();
  const formatScore = useFormatScore();
  const taskName = useWritingTaskName();

  if (part.tasks.length < 2) {
    return null;
  }

  return (
    <ul className="flex flex-col gap-1">
      {part.tasks.map((task) => (
        <li className="flex items-baseline justify-between gap-4 text-xs" key={task.key}>
          <span className="text-muted-foreground min-w-0">
            {taskName({ task: task.writingTask, title: task.name })}
          </span>
          <span
            className={cn(
              "font-mono tabular-nums",
              !task.range && "text-muted-foreground font-sans",
            )}
          >
            {task.range && task.max !== null
              ? t("{range} of {max}", {
                  max: formatScore(task.max),
                  range: formatRange(task.range, { decimals: part.decimals ?? 0 }),
                })
              : t("Not measured yet")}
          </span>
        </li>
      ))}
    </ul>
  );
}

function ObjectiveSource({
  mocks,
  projection,
  source,
}: {
  mocks?: number;
  projection: WrittenProjection;
  source: string | null;
}) {
  const t = useExtracted();

  const label = () => {
    if (projection.objectiveSource === "short") {
      const evidence = mocks
        ? t(
            "{count, plural, one {From your last shorter mock exam} other {From your last # shorter mock exams}}",
            { count: mocks },
          )
        : t("From shorter mock exams");

      return projection.max === null
        ? evidence
        : [evidence, t("Full mock exam needed for a combined score")].join(FACT_SEPARATOR);
    }

    return projection.objectiveSource === "full" ? t("From full mock exams") : source;
  };

  const text = label();
  return text && <p className="text-muted-foreground text-xs">{text}</p>;
}

function WriteAction({ goalId, taskKey }: { goalId: string; taskKey?: string }) {
  const t = useExtracted();
  const writeNow = useWriteNow();
  const [busy, setBusy] = useState(false);

  if (!writeNow) {
    return null;
  }

  return (
    <EnterButton
      busy={busy}
      className="w-full"
      onClick={async () => {
        setBusy(true);
        const opened = await writeNow({ goalId, taskKey });

        if (!opened) {
          setBusy(false);
        }
      }}
      size="lg"
    >
      {t("Write")}
    </EnterButton>
  );
}

/**
 * The exam's projected score with its written part: a total once every part is measured, the part
 * still missing otherwise. Never 0, never the objective's percent copied.
 */
export function WrittenProjectionScore({
  goalId,
  mocks,
  projection,
  source,
}: {
  goalId: string;
  mocks?: number;
  projection: WrittenProjection;
  source: string | null;
}) {
  const t = useExtracted();
  const write = getProjectionWriteTask(projection);

  return (
    <section className="flex flex-col gap-6" data-slot="written-projection">
      {projection.combined && projection.max !== null && (
        <div className="flex flex-col gap-1">
          <span className="text-label">{t("Estimated score")}</span>
          <PointsReadout decimals={0} max={projection.max} range={projection.combined} />
        </div>
      )}

      <div className="flex flex-col [&>div+div]:border-t">
        <ScoreRow
          max={projection.objectiveMax}
          name={t("Objective test")}
          primary={!projection.combined}
          range={projection.objective}
          scale={projection.objectiveScale}
        >
          {projection.objective && (
            <ObjectiveSource mocks={mocks} projection={projection} source={source} />
          )}
        </ScoreRow>
        {projection.parts.map((part) => (
          <ScoreRow
            decimals={part.decimals}
            key={part.name}
            levels={getPartScale(part) === "levels"}
            max={part.max}
            minimumShare={part.minimum && getMinimumShare({ max: part.max, minimum: part.minimum })}
            name={part.name}
            primary={!projection.combined && !projection.objective && projection.parts.length === 1}
            range={part.range}
            written
          >
            {getPartScale(part) === "points" && <TaskRows part={part} />}
            <WrittenStandingLine part={part} />
          </ScoreRow>
        ))}
      </div>

      {write && <WriteAction goalId={goalId} taskKey={write.taskKey} />}
    </section>
  );
}
