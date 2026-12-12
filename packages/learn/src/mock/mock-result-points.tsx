"use client";

import { FACT_SEPARATOR } from "@zoonk/utils/facts";
import { CheckIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { StepRow, StepRows } from "../_components/step-card";
import { useFormatScore } from "../essay/essay-labels";
import { useFormatPointsRange } from "../writing/writing-labels";
import { WrittenStandingLine } from "../writing/written-standing";
import { useMockScreen } from "./mock-context";
import { useMockNumber, useMockPercent } from "./mock-labels";
import { useMockRange } from "./mock-result-breakdown";
import { ResultSection } from "./mock-result-section";
import {
  type MockPoints,
  type TestRow,
  type WrittenPart,
  getWrittenRows,
  toTestRows,
} from "./mock-result-test-rows";

type Minimum = MockPoints["unjudged"][number]["minimum"];

const POINT_DECIMALS = 100;

function round(value: number): number {
  return Math.round(value * POINT_DECIMALS) / POINT_DECIMALS;
}

function useFormatMinimum() {
  const points = useMockNumber();
  const percent = useMockPercent();

  return (minimum: Minimum) =>
    minimum.unit === "percent" ? percent(minimum.value) : points(minimum.value);
}

/** The least a test asks for, said the same way whether or not the mock exam reached it. */
export function useMinimumLine() {
  const t = useExtracted();
  const formatMinimum = useFormatMinimum();

  return (minimum: Minimum): string =>
    t({
      description:
        'On a mock exam\'s result: the least points, like "60", or share, like "40%", an exam or one of its tests asks for to pass.',
      message: "Minimum: {minimum}",
      values: { minimum: formatMinimum(minimum) },
    });
}

function TestRowScore({ row }: { row: TestRow }) {
  const t = useExtracted();
  const points = useMockNumber();

  return (
    <span className="shrink-0 text-sm tabular-nums">
      {row.projected === null
        ? t("{correct} of {total}", {
            correct: points(row.earned),
            total: points(row.max ?? row.asked),
          })
        : t("About {correct} of {total}", {
            correct: points(Math.round(row.projected)),
            total: points(row.max ?? row.asked),
          })}
    </span>
  );
}

function TestRowLines({ row }: { row: TestRow }) {
  const t = useExtracted();
  const minimumLine = useMinimumLine();

  const lines = [
    row.minimum && minimumLine(row.minimum),
    row.qualifying && t("Doesn't count toward the total"),
  ].filter((line) => typeof line === "string");

  if (lines.length === 0) {
    return null;
  }

  return (
    <span className="text-muted-foreground flex items-center gap-1 text-xs">
      {row.met === true && <CheckIcon aria-hidden="true" className="size-3.5 shrink-0" />}
      {lines.join(FACT_SEPARATOR)}
    </span>
  );
}

function TestRowItem({ row, single }: { row: TestRow; single: boolean }) {
  const t = useExtracted();

  return (
    <StepRow className="justify-between">
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className="font-medium">
          {row.name ?? (single ? t("Objective test") : t("Objective tests together"))}
        </span>
        <TestRowLines row={row} />
      </span>
      <TestRowScore row={row} />
    </StepRow>
  );
}

function ProjectedLine({ points }: { points: MockPoints }) {
  const t = useExtracted();
  const number = useMockNumber();
  const { max, projected } = points;

  if (points.written?.length || projected === null || max === null) {
    return null;
  }

  return (
    <p className="text-muted-foreground text-xs">
      {t("About {projected} of {max} points on the whole exam.", {
        max: number(max),
        projected: number(Math.round(projected)),
      })}
    </p>
  );
}

function UnjudgedLine({ entry }: { entry: MockPoints["unjudged"][number] }) {
  const t = useExtracted();
  const formatMinimum = useFormatMinimum();

  const values = {
    minimum: formatMinimum(entry.minimum),
    name: entry.name ?? "",
    unit: entry.minimum.unit,
    value: round(entry.minimum.value),
  };

  return (
    <p>
      {entry.name === null
        ? t(
            "The objective tests together need {unit, select, percent {{minimum} of their points} other {{value, plural, one {# point} other {# points}}}}, and this mock exam doesn't have them all.",
            values,
          )
        : t(
            "{name} needs {unit, select, percent {{minimum} of its points} other {{value, plural, one {# point} other {# points}}}} and isn't in this mock exam.",
            values,
          )}
    </p>
  );
}

function WrittenRowItem({ part }: { part: WrittenPart }) {
  const t = useExtracted();
  const minimumLine = useMinimumLine();
  const formatRange = useFormatPointsRange();
  const formatScore = useFormatScore();
  const { max, range } = part;

  return (
    <StepRow className="justify-between">
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className="font-medium">{part.name}</span>
        {range && max !== null ? (
          <WrittenStandingLine part={part} />
        ) : (
          <span className="text-muted-foreground text-xs">
            {[
              part.minimum && minimumLine(part.minimum),
              part.pending ? t("Awaiting grade") : t("No points estimate yet"),
            ]
              .filter(Boolean)
              .join(FACT_SEPARATOR)}
          </span>
        )}
      </span>
      <span aria-hidden={!range || max === null} className="shrink-0 text-sm tabular-nums">
        {range && max !== null
          ? t("{range} of {max}", {
              max: formatScore(max),
              range: formatRange(range, { decimals: part.decimals }),
            })
          : "—"}
      </span>
    </StepRow>
  );
}

export function TestRows({
  rows,
  single,
  written,
}: {
  rows: TestRow[];
  single: boolean;
  written: WrittenPart[];
}) {
  return (
    <>
      {rows.map((row) => (
        <TestRowItem key={row.name ?? "total"} row={row} single={single} />
      ))}
      {written.map((part) => (
        <WrittenRowItem key={part.name} part={part} />
      ))}
    </>
  );
}

export function MockResultPoints({ points }: { points: MockPoints }) {
  const t = useExtracted();
  const number = useMockNumber();
  const range = useMockRange();
  const { runner } = useMockScreen();
  const { total } = runner.view.scoreNotes;
  const rows = toTestRows(points);
  const written = getWrittenRows(points);

  return (
    <ResultSection rows title={t("By test")}>
      <div className="flex flex-col gap-3">
        {(rows.length > 0 || written.length > 0) && (
          <StepRows>
            <TestRows rows={rows} single={points.parts.length === 0} written={written} />
            {total && (
              <StepRow className="justify-between">
                <span className="font-semibold">{t("The full exam")}</span>
                <span className="shrink-0 text-sm font-semibold tabular-nums">
                  {t("{correct} of {total}", { correct: range(total), total: number(total.max) })}
                </span>
              </StepRow>
            )}
          </StepRows>
        )}

        <ProjectedLine points={points} />

        {points.unjudged.length > 0 && (
          <div className="text-muted-foreground flex flex-col gap-1 text-xs">
            {points.unjudged.map((entry) => (
              <UnjudgedLine entry={entry} key={entry.name ?? "total"} />
            ))}
          </div>
        )}
      </div>
    </ResultSection>
  );
}
