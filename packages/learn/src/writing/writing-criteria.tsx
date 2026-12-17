"use client";

import { type WritingResult } from "@zoonk/core/exams/essays/writing-contract";
import { LineMarker } from "@zoonk/ui/components/line-marker";
import { cn } from "@zoonk/ui/lib/utils";
import { ArrowUpIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { PageSectionTitle } from "../_components/page";
import { DoneMark } from "../_components/status-mark";
import { ESSAY_QUOTE_CLASS } from "../essay/essay-labels";
import { type NextStep } from "./next-step";
import { useExampleLine, useLevelName } from "./writing-labels";
import { LONG_NAME, type Score, ScoredName, useScoresWidth } from "./writing-scored-name";

type Criterion = WritingResult["criteria"][number];
type Item = NonNullable<Criterion["items"]>[number];

function MarkedLine({
  children,
  className,
  label,
  mark,
}: {
  children: string;
  className?: string;
  label: string;
  mark: React.ReactNode;
}) {
  return (
    <li className={cn("flex items-start gap-2.5 text-sm", className)}>
      <LineMarker>
        <span aria-hidden="true" className="flex size-4 items-center justify-center">
          {mark}
        </span>
      </LineMarker>
      <span className="min-w-0 text-pretty">
        <span className="sr-only">{`${label}: `}</span>
        {children}
      </span>
    </li>
  );
}

const RING_CLASS = "size-3 rounded-full ring-2 ring-inset";

/** Where the answer is on an item's steps, then what a full one does. */
function ItemSteps({ item }: { item: Item }) {
  const t = useExtracted();

  return (
    <ul className="flex flex-col gap-2">
      {item.met && (
        <MarkedLine
          label={t("Your answer")}
          mark={item.next ? <span className={cn(RING_CLASS, "ring-success")} /> : <DoneMark />}
        >
          {item.met}
        </MarkedLine>
      )}
      {item.next && (
        <MarkedLine
          className="text-muted-foreground"
          label={t("For full marks")}
          mark={<ArrowUpIcon className="size-4" />}
        >
          {item.next}
        </MarkedLine>
      )}
    </ul>
  );
}

function CheckItem({ item }: { item: Item }) {
  const levelName = useLevelName();

  return (
    <MarkedLine
      className={cn(
        "py-1.25 first:pt-0 last:pb-0",
        item.level !== "complete" && "text-muted-foreground",
      )}
      label={levelName(item.level)}
      mark={
        item.level === "complete" ? (
          <DoneMark />
        ) : (
          <span className={cn(RING_CLASS, "ring-foreground/30 size-2.5 ring-[1.5px]")} />
        )
      }
    >
      {item.description}
    </MarkedLine>
  );
}

function toScore(points: Item["points"]): Score | null {
  return points && points.max > 0
    ? {
        decimals: points.decimals,
        max: points.max,
        range: { high: points.earned, low: points.earned },
      }
    : null;
}

/** The answer key's items, in its order: one with steps shows them, one made or not is a mark. */
function CriterionItems({ items }: { items: readonly Item[] }) {
  const scoresWidth = useScoresWidth()(items.map(({ points }) => toScore(points)));

  const stacked = items.some(({ description, met }) => met && description.length > LONG_NAME);

  if (items.length === 0) {
    return null;
  }

  return (
    <ul className="flex flex-col">
      {items.map((item) =>
        item.met === null ? (
          <CheckItem item={item} key={item.description} />
        ) : (
          <li
            className="border-border flex flex-col gap-3 border-b py-4 first:pt-0 last:border-b-0 last:pb-0"
            key={item.description}
          >
            <ScoredName
              level={item.level}
              name={item.description}
              score={toScore(item.points)}
              scoresWidth={scoresWidth}
              stacked={stacked}
            />
            <ItemSteps item={item} />
          </li>
        ),
      )}
    </ul>
  );
}

/**
 * What the grader said of a criterion and, short of full marks, the passage it's about and how it
 * could read. The criterion the next step is about shows those there, not twice.
 */
function CriterionFeedback({ criterion, step }: { criterion: Criterion; step: NextStep }) {
  const exampleLine = useExampleLine();
  const focus = step.kind === "criterion" ? step : null;
  const isFocus = focus?.criterionId === criterion.id;
  const worked = !isFocus && criterion.level !== "complete";
  const comment = isFocus && focus?.text === criterion.comment ? null : criterion.comment;

  return (
    <>
      {comment && <p className="text-sm text-pretty">{comment}</p>}
      {criterion.limit && (
        <p className="text-muted-foreground text-sm text-pretty">{criterion.limit}</p>
      )}
      {worked && criterion.quote && (
        <blockquote
          className={cn(ESSAY_QUOTE_CLASS, "text-muted-foreground border-border text-sm italic")}
        >
          {criterion.quote}
        </blockquote>
      )}
      {worked && criterion.example && (
        <p className="text-muted-foreground text-sm text-pretty">
          {exampleLine(criterion.example)}
        </p>
      )}
    </>
  );
}

function getCriterionScore(grade: WritingResult, id: string): Score | null {
  if (grade.kind !== "points") {
    return null;
  }

  const row = grade.rows.find((candidate) => candidate.id === id);

  return row
    ? {
        decimals: row.decimals ?? grade.decimals,
        max: row.max,
        range: row.range ?? { high: row.earned, low: row.earned },
      }
    : null;
}

/** An exam whose one criterion only sums up the question's items: the items are what it marks. */
export function isUmbrellaCriterion(grade: WritingResult): boolean {
  const [only, ...others] = grade.criteria;
  return others.length === 0 && (only?.items?.length ?? 0) > 0;
}

/** What each thing the board marks got, and why, in the exam's order. */
export function WritingCriteria({ grade, step }: { grade: WritingResult; step: NextStep }) {
  const t = useExtracted();

  const scoresWidth = useScoresWidth()(
    grade.criteria.map(({ id }) => getCriterionScore(grade, id)),
  );

  const stacked = grade.criteria.some(({ name }) => name.length > LONG_NAME);

  // A zeroed answer's criteria don't count, and one too short to grade has none marked.
  if (step.kind === "zero" || step.kind === "short" || grade.criteria.length === 0) {
    return null;
  }

  return (
    <section className="flex flex-col gap-3" data-slot="writing-criteria">
      <PageSectionTitle>{t("Grading criteria")}</PageSectionTitle>
      {isUmbrellaCriterion(grade) ? (
        grade.criteria.map((criterion) => (
          <div className="flex flex-col gap-6" key={criterion.id}>
            <div className="flex flex-col gap-3 empty:hidden">
              <CriterionFeedback criterion={criterion} step={step} />
            </div>
            <CriterionItems items={criterion.items ?? []} />
          </div>
        ))
      ) : (
        <ul className="flex flex-col">
          {grade.criteria.map((criterion) => (
            <li
              className="border-border flex flex-col gap-3 border-b py-4 first:pt-1 last:border-b-0 last:pb-0"
              key={criterion.id}
            >
              <ScoredName
                level={criterion.level}
                name={criterion.name}
                score={getCriterionScore(grade, criterion.id)}
                scoresWidth={scoresWidth}
                stacked={stacked}
              />
              <CriterionFeedback criterion={criterion} step={step} />
              <CriterionItems items={criterion.items ?? []} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
