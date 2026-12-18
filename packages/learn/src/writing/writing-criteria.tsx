"use client";

import { type WritingResult } from "@zoonk/core/exams/essays/writing-contract";
import { ArrowUpIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { Fragment } from "react";
import { Disclosure } from "../_components/disclosure";
import { CriterionItems, ItemRow } from "./writing-criterion-items";
import { WritingFixBody, getFocusCriterion } from "./writing-fix";
import { CriterionStanding, type Score } from "./writing-scored-name";

type Criterion = WritingResult["criteria"][number];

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
function isUmbrellaCriterion(grade: Pick<WritingResult, "criteria">): boolean {
  const [only, ...others] = grade.criteria;
  return others.length === 0 && (only?.items?.length ?? 0) > 0;
}

/** Where a criterion stands: its meter and points, or its level. */
export function CriterionStandingOf({
  criterion,
  grade,
}: {
  criterion: Criterion;
  grade: WritingResult;
}) {
  return (
    <CriterionStanding level={criterion.level} score={getCriterionScore(grade, criterion.id)} />
  );
}

function distinct(own: string | null | undefined, shown: string | null | undefined) {
  return own && own.trim() !== shown?.trim() ? own : null;
}

/**
 * What the grader said of a criterion and, short of full marks, the passage it's about and how it
 * could read. The criterion the next step works on also holds that step, under its title, or first
 * where the row is named by it; what the two say alike is drawn once.
 */
function CriterionFeedback({
  criterion,
  grade,
  titled = false,
}: {
  criterion: Criterion;
  grade: WritingResult;
  /** The row is named by the step's title, so the step leads it. */
  titled?: boolean;
}) {
  const step = getFocusCriterion(grade)?.id === criterion.id ? grade.nextStep : null;
  const worked = criterion.level !== "complete";

  const said = (
    <>
      <WritingFixBody
        example={worked ? distinct(criterion.example, step?.example) : null}
        quote={worked ? distinct(criterion.quote, step?.quote) : null}
        size="row"
        text={distinct(criterion.comment, step?.text)}
      />
      {criterion.limit && (
        <p className="text-muted-foreground text-sm text-pretty">{criterion.limit}</p>
      )}
    </>
  );

  const fix = step && (
    <div className="flex flex-col gap-3">
      {step.title && !titled && <h3 className="text-sm font-medium text-pretty">{step.title}</h3>}
      <WritingFixBody example={step.example} quote={step.quote} size="row" text={step.text} />
    </div>
  );

  return titled ? (
    <>
      {fix}
      {said}
    </>
  ) : (
    <>
      {said}
      {fix}
    </>
  );
}

function ImprovedMark() {
  const t = useExtracted();

  return (
    <ArrowUpIcon
      aria-label={t({
        description:
          "Read by screen readers beside a criterion a rewrite of a written answer improved.",
        message: "Better than your last version",
      })}
      className="text-success size-4 shrink-0"
      role="img"
    />
  );
}

/**
 * Every criterion as a row that opens in place, each with where it stands; or, where one criterion
 * only sums up the question's items, that criterion's feedback first and then its items.
 */
export function WritingCriterionRows({
  grade,
  open = "none",
}: {
  grade: WritingResult;
  /** `focus`: an answer opened again, with the criterion its next step works on open. */
  open?: "all" | "focus" | "none";
}) {
  const openFocus = open !== "none";
  const focus = getFocusCriterion(grade);
  const improved = new Set(grade.progress?.fixed);

  if (isUmbrellaCriterion(grade)) {
    return grade.criteria.map((criterion) => {
      const title = focus?.id === criterion.id ? grade.nextStep?.title : null;

      return (
        <Fragment key={criterion.id}>
          <Disclosure
            aside={improved.has(criterion.id) ? <ImprovedMark /> : undefined}
            defaultOpen={openFocus}
            icon={null}
            title={title ?? criterion.name}
          >
            <CriterionFeedback criterion={criterion} grade={grade} titled={Boolean(title)} />
          </Disclosure>
          {criterion.items?.map((item) => (
            <ItemRow item={item} key={item.description} />
          ))}
        </Fragment>
      );
    });
  }

  return grade.criteria.map((criterion) => (
    <Disclosure
      aside={improved.has(criterion.id) ? <ImprovedMark /> : undefined}
      defaultOpen={open === "all" || (openFocus && focus?.id === criterion.id)}
      description={<CriterionStandingOf criterion={criterion} grade={grade} />}
      icon={null}
      key={criterion.id}
      title={criterion.name}
    >
      <CriterionFeedback criterion={criterion} grade={grade} />
      {criterion.items && criterion.items.length > 0 && <CriterionItems items={criterion.items} />}
    </Disclosure>
  ));
}
