"use client";

import { type WrittenPractice } from "@zoonk/core/plans/written-practice-contract";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted, useFormatter } from "next-intl";
import {
  ListGroup,
  ListRowBody,
  ListRowContent,
  ListRowDescription,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "../_components/list-group";
import {
  PageSection,
  PageSectionDetail,
  PageSectionHeader,
  PageSectionTitle,
} from "../_components/page";
import { StepRow, StepRows } from "../_components/step-card";
import { FactSegments } from "../_components/task-meta";
import { useFormatIsoDate } from "../_utils/iso-date";
import { useFormatScore } from "../essay/essay-labels";
import { useWritingTaskTitle } from "../writing/writing-header";
import { useFormatPointsRange } from "../writing/writing-labels";
import { WrittenStanding } from "./subject-written-standing";
import { type SyllabusSubject } from "./syllabus-types";

export type WrittenSubject = NonNullable<WrittenPractice["subjects"]>[number];

const PERCENT = 100;
const TREND_SAMPLES = 4;
const MIN_BAR_SHARE = 0.2;

export function findWrittenSubject({
  practice,
  subject,
}: {
  practice: WrittenPractice | null;
  subject: Pick<SyllabusSubject, "writtenPart">;
}): WrittenSubject | null {
  return practice?.subjects?.find(({ points }) => subject.writtenPart === points.name) ?? null;
}

/** One small bar per answer, oldest first, the latest in full color, each against the highest. */
function TrendBars({ values }: { values: number[] }) {
  if (values.length < 2) {
    return null;
  }

  const peak = Math.max(1, ...values);

  return (
    <span aria-hidden="true" className="flex h-5 shrink-0 items-end gap-0.5">
      {values.map((value, index) => (
        <span
          className={cn(
            "rounded-meter w-1.5",
            index === values.length - 1 ? "bg-success" : "bg-success/40",
          )}
          // oxlint-disable-next-line react/no-array-index-key -- the bars are the answers in order
          key={index}
          style={{ height: `${Math.max(MIN_BAR_SHARE, value / peak) * PERCENT}%` }}
        />
      ))}
    </span>
  );
}

/** A measure's latest answers that assessed it: a question without it leaves no gap or blank. */
function TrendRow({
  label,
  last,
  values,
}: {
  label: string;
  last: (value: number) => string;
  values: (number | null)[];
}) {
  const assessed = values.filter((value): value is number => value !== null).slice(-TREND_SAMPLES);
  const latest = assessed.at(-1);

  if (latest === undefined) {
    return null;
  }

  return (
    <StepRow>
      <span className="min-w-0 flex-1">{label}</span>
      <TrendBars values={assessed} />
      <span className="w-16 shrink-0 text-right font-mono text-xs tabular-nums">
        {last(latest)}
      </span>
    </StepRow>
  );
}

function WrittenTrend({ written }: { written: WrittenSubject }) {
  const t = useExtracted();
  const format = useFormatter();

  if (written.trend.length === 0) {
    return null;
  }

  const share = (value: number) =>
    format.number(value, { maximumFractionDigits: 0, style: "percent" });

  return (
    <PageSection>
      <PageSectionHeader>
        <PageSectionTitle>{t("Your progress")}</PageSectionTitle>
      </PageSectionHeader>
      <StepRows>
        <TrendRow
          label={t("Content")}
          last={share}
          values={written.trend.map(({ contentShare }) => contentShare)}
        />
        <TrendRow
          label={t("Presentation and structure")}
          last={share}
          values={written.trend.map(({ presentationShare }) => presentationShare)}
        />
        <TrendRow
          label={t("Language errors")}
          last={(count) => t("{count, plural, one {# error} other {# errors}}", { count })}
          values={written.trend.map(({ errors }) => errors)}
        />
      </StepRows>
    </PageSection>
  );
}

type WrittenAnswer = WrittenSubject["answers"][number];

type Versions = { after: string | null; first: string };

/** An answer's result, and its latest rewrite's when both were graded the same way. */
function useAnswerVersions() {
  const formatRange = useFormatPointsRange();

  return function answerVersions({
    criteria,
    decimals,
    latestRewrite,
    range,
  }: WrittenAnswer): Versions | null {
    const rewrite = latestRewrite ?? null;

    if (range) {
      return {
        after: rewrite?.range
          ? formatRange(rewrite.range, { decimals: rewrite.decimals, kind: "estimate" })
          : null,
        first: formatRange(range, { decimals, kind: "estimate" }),
      };
    }

    return criteria
      ? {
          after: rewrite?.criteria ? String(rewrite.criteria.complete) : null,
          first: String(criteria.complete),
        }
      : null;
  };
}

/** How a result reads against its most: "16–19 of 30" or "2 of 3 criteria", shown and spoken. */
function useResultOf() {
  const t = useExtracted();
  const formatScore = useFormatScore();

  return function resultOf({ criteria, max, range }: WrittenAnswer) {
    if (range && max !== undefined) {
      const shown = (score: string) =>
        t("{range} of {max}", { max: formatScore(max), range: score });

      return { said: shown, shown };
    }

    const total = criteria?.total ?? 0;

    return {
      said: (complete: string) =>
        t({
          description:
            "A past written answer graded by level: how many of its criteria were fully met, out of all of them.",
          message:
            "{total, plural, one {{complete} of # criterion complete} other {{complete} of # criteria complete}}",
          values: { complete, total },
        }),
      shown: (complete: string) =>
        t({
          description:
            "A past written answer graded by level, at the end of its row: how many of its criteria were fully met, out of all of them.",
          message:
            "{total, plural, one {{complete} of # criterion} other {{complete} of # criteria}}",
          values: { complete, total },
        }),
    };
  };
}

/** "2 → 21 of 30": the first draft, then its latest rewrite. Screen readers hear which is which. */
function VersionScores({
  result,
  versions: { after, first },
}: {
  result: { said: (score: string) => string; shown: (score: string) => string };
  versions: Versions;
}) {
  const t = useExtracted();

  return (
    <>
      <span aria-hidden="true">{result.shown(after === null ? first : `${first} → ${after}`)}</span>
      <span className="sr-only">
        {after === null
          ? result.said(first)
          : `${t("First draft")}: ${result.said(first)}. ${t("After feedback")}: ${result.said(after)}`}
      </span>
    </>
  );
}

function AnswerRow({ answer, href }: { answer: WrittenAnswer; href: string }) {
  const formatDate = useFormatIsoDate();
  const writingTitle = useWritingTaskTitle();
  const versions = useAnswerVersions()(answer);
  const result = useResultOf()(answer);

  return (
    <ListRowLink href={href}>
      <ListRowBody>
        <ListRowContent>
          <ListRowTitle>{answer.title}</ListRowTitle>
          <ListRowDescription>
            <FactSegments
              facts={[
                answer.unit === "drill" && writingTitle({ title: null, unit: "drill" }),
                formatDate(answer.date),
              ]}
            />
          </ListRowDescription>
        </ListRowContent>
        {versions && (
          <ListRowTrailing className="font-mono text-xs">
            <VersionScores result={result} versions={versions} />
          </ListRowTrailing>
        )}
      </ListRowBody>
    </ListRowLink>
  );
}

function WrittenAnswers({
  answerHref,
  written,
}: {
  answerHref: (attemptId: string) => string;
  written: WrittenSubject;
}) {
  const t = useExtracted();

  if (written.answers.length === 0) {
    return null;
  }

  return (
    <PageSection>
      <PageSectionHeader>
        <PageSectionTitle>{t("Your answers")}</PageSectionTitle>
        <PageSectionDetail className="font-mono">{written.answers.length}</PageSectionDetail>
      </PageSectionHeader>
      <ListGroup>
        {written.answers.map((answer) => (
          <AnswerRow answer={answer} href={answerHref(answer.attemptId)} key={answer.attemptId} />
        ))}
      </ListGroup>
    </PageSection>
  );
}

/**
 * A written part's page: where the learner stands (in the aside on a computer), how the answers
 * move, and each answer.
 */
export function SubjectWrittenScore({
  answerHref,
  written,
}: {
  answerHref: (attemptId: string) => string;
  written: WrittenSubject;
}) {
  return (
    <>
      <div className="min-[72rem]:hidden">
        <WrittenStanding titled written={written} />
      </div>
      <WrittenTrend written={written} />
      <WrittenAnswers answerHref={answerHref} written={written} />
    </>
  );
}
