"use client";

import { type WritingPrompt, type WritingResult } from "@zoonk/core/exams/essays/writing-contract";
import { MeterPart, MeterParts } from "@zoonk/ui/components/meter";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { DetailsDrawer } from "../_components/details-drawer";
import {
  PageSectionDetail,
  PageSectionFooter,
  PageSectionHeader,
  PageSectionTitle,
} from "../_components/page";
import { StepRow, StepRows } from "../_components/step-card";
import { ESSAY_QUOTE_CLASS, useFormatScore } from "../essay/essay-labels";
import {
  LEVEL_CELLS,
  LEVEL_CELL_COUNT,
  useFormatPointsRange,
  useLevelName,
} from "./writing-labels";

type Points = Extract<WritingResult, { kind: "points" }>;

/**
 * A criterion's points: what's sure in full, what the range leaves open in light. Muted on a
 * zeroed answer, where they don't count.
 */
function RowMeter({
  max,
  muted,
  range,
}: {
  max: number;
  muted: boolean;
  range: { high: number; low: number };
}) {
  const low = Math.min(1, range.low / max);
  const high = Math.min(1, range.high / max);

  return (
    <MeterParts className="w-16 shrink-0 sm:w-20">
      {low > 0 && (
        <MeterPart className={muted ? "bg-muted-foreground/50" : "bg-foreground"} weight={low} />
      )}
      {high > low && (
        <MeterPart
          className={muted ? "bg-muted-foreground/20" : "bg-foreground/30"}
          weight={high - low}
        />
      )}
      {high < 1 && <MeterPart weight={1 - high} />}
    </MeterParts>
  );
}

/** A level's cells, gray on a zeroed answer, where levels don't count. */
function LevelCells({
  level,
  muted,
}: {
  level: WritingResult["criteria"][number]["level"];
  muted: boolean;
}) {
  return (
    <span aria-hidden="true" className="flex shrink-0 gap-0.5">
      {Array.from({ length: LEVEL_CELL_COUNT }, (_, index) => (
        <span
          className={cn(
            "rounded-meter size-2",
            index >= LEVEL_CELLS[level] && "bg-surface-3",
            index < LEVEL_CELLS[level] && (muted ? "bg-muted-foreground/50" : "bg-success"),
          )}
          key={index}
        />
      ))}
    </span>
  );
}

function CriterionComments({ grade }: { grade: WritingResult }) {
  return (
    <ul className="flex flex-col gap-4">
      {grade.criteria.map((criterion) => (
        <li className="flex flex-col gap-1 text-sm" key={criterion.id}>
          <p className="font-semibold">{criterion.name}</p>
          {criterion.quote && (
            <blockquote
              className={cn(ESSAY_QUOTE_CLASS, "text-muted-foreground border-border italic")}
            >
              {criterion.quote}
            </blockquote>
          )}
          <p>{criterion.comment}</p>
        </li>
      ))}
    </ul>
  );
}

function useCriteriaFooter(prompt: WritingPrompt, grade: WritingResult): string | null {
  const t = useExtracted();

  if (grade.kind === "levels" && prompt.criteria.every(({ points }) => points === null)) {
    return t("The exam notice doesn't say how many points each criterion is worth.");
  }

  if (grade.kind === "levels") {
    const turnedBack = grade.nextStep?.kind === "short" || grade.nextStep?.kind === "zero";

    return turnedBack
      ? null
      : t("Graded by level. A points estimate isn't available for this answer yet.");
  }

  return prompt.keySource === "notice"
    ? t("Criteria and points from the exam notice.")
    : t("Criteria and points from the exam notice. The answer key is ours, for practice.");
}

export function WritingCriteria({
  grade,
  prompt,
}: {
  grade: WritingResult;
  prompt: WritingPrompt;
}) {
  const t = useExtracted();
  const formatScore = useFormatScore();
  const formatPoints = useFormatPointsRange();
  const levelName = useLevelName();
  const footer = useCriteriaFooter(prompt, grade);
  const zeroed = Boolean(grade.zeroReason);
  const rows = grade.kind === "points" ? grade.rows : [];

  const scoreLabel = (row: Points["rows"][number]) => {
    const decimals = row.decimals ?? (grade.kind === "points" ? grade.decimals : undefined);

    return t("{score} of {max}", {
      max: formatScore(row.max),
      score: formatPoints(row.range ?? { high: row.earned, low: row.earned }, { decimals }),
    });
  };

  // One width for every score, so the meters before them line up whether a row is a range or not.
  const scoreWidth = `${Math.max(0, ...rows.map((row) => scoreLabel(row).length))}ch`;

  return (
    <section className="flex flex-col gap-3" data-slot="writing-criteria">
      <PageSectionHeader>
        <PageSectionTitle>{t("Criteria")}</PageSectionTitle>
        {zeroed && (
          <PageSectionDetail>
            {t({
              description:
                "Beside the criteria of a written answer the exam scores zero for breaking one of its rules: the criteria don't count toward the score.",
              message: "not counted",
            })}
          </PageSectionDetail>
        )}
      </PageSectionHeader>
      <StepRows aria-label={t("Score by criterion")}>
        {grade.criteria.map((criterion) => {
          const row = rows.find(({ id }) => id === criterion.id);

          return (
            <StepRow key={criterion.id}>
              <span className="min-w-0 flex-1 text-pretty">{criterion.name}</span>
              {row ? (
                <>
                  <RowMeter
                    max={row.max}
                    muted={zeroed}
                    range={row.range ?? { high: row.earned, low: row.earned }}
                  />
                  <span
                    className={cn(
                      "shrink-0 text-right font-mono text-xs whitespace-nowrap tabular-nums",
                      zeroed && "text-muted-foreground",
                    )}
                    style={{ minWidth: scoreWidth }}
                  >
                    {scoreLabel(row)}
                  </span>
                </>
              ) : (
                <>
                  <LevelCells level={criterion.level} muted={zeroed} />
                  <span className="text-muted-foreground w-16 shrink-0 text-right text-xs">
                    {levelName(criterion.level)}
                  </span>
                </>
              )}
            </StepRow>
          );
        })}
      </StepRows>
      <DetailsDrawer label={t("See comments")} title={t("Comments")} trigger="small">
        <CriterionComments grade={grade} />
      </DetailsDrawer>
      {footer && <PageSectionFooter>{footer}</PageSectionFooter>}
    </section>
  );
}
