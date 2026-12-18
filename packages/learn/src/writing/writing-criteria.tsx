"use client";

import { type WritingResult } from "@zoonk/core/exams/essays/writing-contract";
import { LineMarker } from "@zoonk/ui/components/line-marker";
import { cn } from "@zoonk/ui/lib/utils";
import { ArrowUpIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { Fragment } from "react";
import { Disclosure } from "../_components/disclosure";
import {
  ListRow,
  ListRowBody,
  ListRowContent,
  ListRowLeading,
  ListRowTitle,
  ListRowTrailing,
} from "../_components/list-group";
import { DoneMark } from "../_components/status-mark";
import { WritingFixBody, getFocusCriterion } from "./writing-fix";
import { useLevelName } from "./writing-labels";
import {
  CriterionStanding,
  LONG_NAME,
  type Score,
  ScoreValue,
  ScoredName,
  useScoresWidth,
} from "./writing-scored-name";

type Criterion = WritingResult["criteria"][number];
type Item = NonNullable<Criterion["items"]>[number];

function MarkedLine({
  children,
  className,
  label,
  mark,
  score,
}: {
  children: string;
  className?: string;
  label: string;
  mark: React.ReactNode;
  score?: Score | null;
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
      {score && <ScoreValue className="ms-auto shrink-0 ps-1.5 leading-5" score={score} />}
    </li>
  );
}

const RING_CLASS = "size-3 rounded-full ring-2 ring-inset";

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
      score={toScore(item.points)}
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
 * could read. The criterion the next step works on also holds that step, under its title; what
 * the two say alike is drawn once.
 */
function CriterionFeedback({ criterion, grade }: { criterion: Criterion; grade: WritingResult }) {
  const step = getFocusCriterion(grade)?.id === criterion.id ? grade.nextStep : null;
  const worked = criterion.level !== "complete";

  return (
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
      {step && (
        <div className="flex flex-col gap-3">
          {step.title && <h3 className="text-sm font-medium text-pretty">{step.title}</h3>}
          <WritingFixBody example={step.example} quote={step.quote} size="row" text={step.text} />
        </div>
      )}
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

function ItemRow({ item }: { item: Item }) {
  const levelName = useLevelName();
  const score = toScore(item.points);

  if (item.met === null) {
    return (
      <ListRow>
        <ListRowLeading>
          {item.level === "complete" ? (
            <DoneMark />
          ) : (
            <span
              aria-hidden="true"
              className={cn(RING_CLASS, "ring-foreground/30 size-2.5 ring-[1.5px]")}
            />
          )}
        </ListRowLeading>
        <ListRowBody>
          <ListRowContent>
            <ListRowTitle className="font-normal">
              <span className="sr-only">{`${levelName(item.level)}: `}</span>
              {item.description}
            </ListRowTitle>
          </ListRowContent>
          {score && (
            <ListRowTrailing>
              <ScoreValue score={score} />
            </ListRowTrailing>
          )}
        </ListRowBody>
      </ListRow>
    );
  }

  return (
    <Disclosure
      description={<CriterionStanding level={item.level} score={score} />}
      icon={null}
      title={item.description}
    >
      <ItemSteps item={item} />
    </Disclosure>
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
    return grade.criteria.map((criterion) => (
      <Fragment key={criterion.id}>
        <Disclosure defaultOpen={openFocus} icon={null} title={criterion.name}>
          <CriterionFeedback criterion={criterion} grade={grade} />
        </Disclosure>
        {criterion.items?.map((item) => (
          <ItemRow item={item} key={item.description} />
        ))}
      </Fragment>
    ));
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
