"use client";

import { type PathProgressView } from "@zoonk/core/view-models/progress/get-progress-view";
import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { Meter, MeterFill, MeterTick } from "@zoonk/ui/components/meter";
import { RowChevron } from "@zoonk/ui/components/row-chevron";
import { useExtracted, useFormatter } from "next-intl";
import { KindDot, KindMark } from "../../_components/kind-tile";
import { QuietDisclosure } from "../../_components/quiet-disclosure";
import { SectionLabel } from "../../_components/section-label";
import { useScoreRange } from "../../_utils/use-score-range";
import { LearnLink } from "../../learn-link";
import {
  type Lessons,
  type PlanTopics,
  type Preparation,
  usePreparationParts,
} from "./use-preparation-parts";
import { type StillNeededItem, useStillNeeded } from "./use-still-needed";
import { WrittenProjectionScore } from "./written-projection";

function EstimateWaits({ preparation }: { preparation: Preparation }) {
  const t = useExtracted();
  const { mocks } = preparation.components;

  if (preparation.estimatesScore === false || mocks.kind !== "mockExams" || mocks.taken === 0) {
    return null;
  }

  return (
    <p
      className="text-muted-foreground flex items-baseline gap-3 text-sm"
      data-slot="estimate-waits"
    >
      <KindDot className="-translate-y-px" kind="mock" />
      {t("Answer more mock exam questions across subjects to get an estimated score.")}
    </p>
  );
}

/** Core counts a mock exam as a review of every topic, so a learner without mock exams reads the row's name. */
function useEstimateSource({ count, preparation }: { count: number; preparation: Preparation }) {
  const t = useExtracted();

  if (preparation.components.mocks.kind === "fullReviews") {
    return t(
      "{count, plural, one {Based on # review of every topic} other {Based on # reviews of every topic}}",
      { count },
    );
  }

  return t(
    "{count, plural, one {Based on your last mock exam} other {Based on your last # mock exams}}",
    { count },
  );
}

/** Always a range labeled "Estimated", so it never reads as a promise. */
function EstimatedScore({ preparation }: { preparation: Preparation }) {
  const t = useExtracted();
  const scoreRange = useScoreRange();
  const score = preparation.estimatedScore;
  const source = useEstimateSource({ count: score?.mocks ?? 0, preparation });

  if (preparation.writtenProjection) {
    return (
      <WrittenProjectionScore
        estimatesScore={preparation.estimatesScore}
        goalId={preparation.goalId}
        mocks={score?.mocks}
        projection={preparation.writtenProjection}
        source={score && preparation.writtenProjection.objectiveSource === "recent" ? source : null}
      />
    );
  }

  if (!score) {
    return <EstimateWaits preparation={preparation} />;
  }

  return (
    <div className="flex flex-col" data-slot="estimated-score">
      <p className="flex min-w-0 flex-col gap-1">
        <span className="text-label">{t("Estimated score")}</span>
        <BigQuantity>{scoreRange(score)}</BigQuantity>
        <span className="text-muted-foreground text-xs">{source}</span>
      </p>
    </div>
  );
}

/** A learner without mock exams reads the review their day names "Review", never a mock. */
function useMeasureNote({ forExam, preparation }: { forExam: boolean; preparation: Preparation }) {
  const t = useExtracted();

  if (forExam && preparation.components.mocks.kind === "fullReviews") {
    return t(
      "Each subject counts as much as it’s worth on the exam. Its number grows as you study more of it and answer better, and stays under 75% until you review every topic once.",
    );
  }

  return forExam
    ? t(
        "Each subject counts as much as it’s worth on the exam. Its number grows as you study more of it and answer better, and stays under 75% until you take a mock exam.",
      )
    : t(
        "The share of your plan’s lessons you’ve studied or already knew. Right answers, what you remember and your Trickster fights show how well you know them.",
      );
}

/** Core keeps an exam's study progress under this share until its first mock exam or full review. */
const UNTESTED_LIMIT = 0.75;

function Readout({
  forExam,
  limit,
  scoreFirst,
  share,
  value,
}: {
  forExam: boolean;
  limit: number | null;
  scoreFirst: boolean;
  share: number;
  value: string;
}) {
  const t = useExtracted();

  return (
    <div className="flex flex-col gap-2" data-slot="preparation-readout">
      {forExam && <span className="text-label">{t("Study progress")}</span>}
      <BigQuantity className={scoreFirst ? "text-xl leading-tight" : undefined}>
        {value}
      </BigQuantity>
      <div className="relative">
        <Meter>
          <MeterFill className="bg-success" share={share} />
        </Meter>
        {limit !== null && <MeterTick share={limit} />}
      </div>
    </div>
  );
}

function PreparationParts({
  forExam,
  lessons,
  preparation,
  topics,
}: {
  forExam: boolean;
  lessons: Lessons | null;
  preparation: Preparation;
  topics: PlanTopics | null;
}) {
  const parts = usePreparationParts({
    lessons: forExam ? null : lessons,
    preparation,
    topics: forExam ? topics : null,
  });

  return (
    <dl className="flex flex-col text-sm [&>div+div]:border-t" data-slot="preparation-parts">
      {parts.map((part) => (
        <div
          className="flex min-h-11 items-center justify-between gap-4 py-2"
          data-part={part.key}
          key={part.key}
        >
          <dt className="text-muted-foreground">{part.label}</dt>
          <dd className="font-mono tabular-nums">{part.value}</dd>
        </div>
      ))}
    </dl>
  );
}

function StillNeededRow({ examHref, item }: { examHref: string | null; item: StillNeededItem }) {
  const format = useFormatter();

  const content = (
    <>
      <KindMark kind={item.kind} />
      <span className="min-w-0 flex-1 text-sm font-medium">{item.label}</span>
    </>
  );

  if (item.key === "test" && item.kind === "mock" && examHref) {
    return (
      <LearnLink
        className="hover:bg-muted/70 focus-visible:ring-ring/50 -mx-bleed px-bleed flex min-h-12 items-center gap-3 rounded-lg py-1.5 transition-colors outline-none focus-visible:ring-[3px]"
        href={examHref}
      >
        {content}
        <RowChevron />
      </LearnLink>
    );
  }

  return (
    <p className="flex items-baseline justify-between gap-4 text-sm">
      {item.label}
      {item.count !== null && (
        <span className="font-mono tabular-nums">{format.number(item.count)}</span>
      )}
    </p>
  );
}

function StillNeeded({
  examHref,
  preparation,
  stillNeeded,
}: {
  examHref: string | null;
  preparation: Preparation;
  stillNeeded: PathProgressView["stillNeeded"];
}) {
  const t = useExtracted();
  const items = useStillNeeded({ preparation, stillNeeded });

  if (items.length === 0) {
    return null;
  }

  return (
    <section aria-labelledby="still-needed-title" className="flex flex-col gap-2">
      <SectionLabel id="still-needed-title">
        {t({
          description:
            '[next-steps-heading] A section heading over the next steps toward the learner\'s goal, such as "Take your first mock exam". Not a button.',
          id: "preparationNextSteps",
          message: "Next",
        })}
      </SectionLabel>
      <ul className="flex flex-col gap-3">
        {items.map((item) => (
          <li key={item.key}>
            <StillNeededRow examHref={examHref} item={item} />
          </li>
        ))}
      </ul>
    </section>
  );
}

export function PreparationDetails({
  examHref,
  forExam,
  lessons,
  preparation,
  share,
  stillNeeded,
  topics,
  value,
}: {
  examHref: string | null;
  forExam: boolean;
  lessons: Lessons | null;
  preparation: Preparation;
  share: number;
  stillNeeded: PathProgressView["stillNeeded"];
  topics: PlanTopics | null;
  value: string;
}) {
  const t = useExtracted();
  const note = useMeasureNote({ forExam, preparation });
  const projection = preparation.writtenProjection;

  const leadWithScore =
    forExam &&
    (preparation.estimatedScore ||
      projection?.objective ||
      projection?.parts.some((part) => part.range));

  const { mocks } = preparation.components;
  const untested = forExam && mocks.kind !== "weeklyChallenges" && mocks.taken === 0;

  const estimate = <EstimatedScore preparation={preparation} />;

  return (
    <div className="flex flex-col gap-6">
      {leadWithScore && estimate}
      <Readout
        forExam={forExam}
        limit={untested ? UNTESTED_LIMIT : null}
        scoreFirst={Boolean(leadWithScore)}
        share={share}
        value={value}
      />
      {!leadWithScore && estimate}
      <PreparationParts
        forExam={forExam}
        lessons={lessons}
        preparation={preparation}
        topics={topics}
      />
      <StillNeeded examHref={examHref} preparation={preparation} stillNeeded={stillNeeded} />
      <QuietDisclosure label={t("How it’s calculated")}>
        <p className="text-muted-foreground text-compact pt-2 leading-normal">{note}</p>
      </QuietDisclosure>
    </div>
  );
}
