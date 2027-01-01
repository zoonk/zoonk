"use client";

import { type GoalStop } from "@zoonk/core/stops/goal-next-contract";
import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { Meter, MeterFill } from "@zoonk/ui/components/meter";
import { useExtracted } from "next-intl";
import { QuietDisclosure } from "../_components/quiet-disclosure";
import { useFormatProgressShare, useFormatShare } from "../_utils/percent";
import { type SyllabusSectionView } from "../syllabus/syllabus-section-view";
import { LeadScore, WrittenRows } from "./exam-score";
import { useLeadScore } from "./lead-score";
import { NextStopRow } from "./next-stop-row";
import { getPlanTopics } from "./study-counts";
import {
  type Lessons,
  type Preparation,
  type PreparationPart,
  useExamParts,
  useProgressParts,
} from "./use-preparation-parts";
import { useScoreSource } from "./use-score-source";

function ShareReadout({ share, value }: { share: number; value: string }) {
  return (
    <div className="flex flex-col gap-2" data-slot="share-readout">
      <BigQuantity>{value}</BigQuantity>
      <Meter>
        <MeterFill className="bg-success" share={share} />
      </Meter>
    </div>
  );
}

function PartRows({ parts }: { parts: readonly PreparationPart[] }) {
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

/** A number's sheet: the number, the one thing to do next, and how it's worked out for who asks. */
function NumberDetails({
  children,
  next,
  notes,
  parts,
}: {
  children: React.ReactNode;
  next: GoalStop | null;
  notes: readonly (string | null)[];
  parts: readonly PreparationPart[];
}) {
  const t = useExtracted();

  return (
    <div className="flex flex-col gap-6">
      {children}
      {next && <NextStopRow stop={next} />}
      <QuietDisclosure label={t("How it’s calculated")}>
        <div className="flex flex-col gap-2 pt-2">
          <PartRows parts={parts} />
          {notes.map(
            (note) =>
              note && (
                <p className="text-muted-foreground text-compact leading-normal" key={note}>
                  {note}
                </p>
              ),
          )}
        </div>
      </QuietDisclosure>
    </div>
  );
}

/**
 * Core keeps each subject under 75% until the exam's first mock, or first review of every topic for a
 * learner without mock exams, so only they read about it.
 */
function useExamNote({ components: { mocks } }: Preparation) {
  const t = useExtracted();

  if (mocks.taken > 0 || mocks.kind === "weeklyChallenges") {
    return t(
      "Each subject counts as much as it’s worth on the exam. Its number grows as you study more of it and answer better.",
    );
  }

  return mocks.kind === "fullReviews"
    ? t(
        "Each subject counts as much as it’s worth on the exam. Its number grows as you study more of it and answer better, and stays under 75% until you review every topic once.",
      )
    : t(
        "Each subject counts as much as it’s worth on the exam. Its number grows as you study more of it and answer better, and stays under 75% until you take a mock exam.",
      );
}

/** How ready the learner is for the exam: their likely score once there is one, how prepared until then. */
export function ExamPreparationDetails({
  next,
  preparation,
  subjectHref,
  syllabus,
}: {
  next: GoalStop | null;
  preparation: Preparation;
  subjectHref: (key: string) => string;
  syllabus: SyllabusSectionView | null;
}) {
  const formatShare = useFormatShare();
  const source = useScoreSource(preparation);
  const note = useExamNote(preparation);
  const subjects = syllabus?.subjects ?? [];
  const lead = useLeadScore({ preparation, subjects });

  const parts = useExamParts({
    preparation,
    showsShare: lead !== null,
    topics: syllabus && getPlanTopics(syllabus),
  });

  return (
    <NumberDetails next={next} notes={[source, note]} parts={parts}>
      <div className="flex flex-col gap-3">
        {lead ? (
          <LeadScore part={lead} />
        ) : (
          <ShareReadout share={preparation.value} value={formatShare(preparation.value)} />
        )}
        <WrittenRows
          lead={lead}
          projection={preparation.writtenProjection}
          subjectHref={subjectHref}
          subjects={subjects}
        />
      </div>
    </NumberDetails>
  );
}

export function GoalProgressDetails({
  lessons,
  next,
  preparation,
  share,
}: {
  lessons: Lessons | null;
  next: GoalStop | null;
  preparation: Preparation;
  share: number;
}) {
  const t = useExtracted();
  const formatShare = useFormatProgressShare();
  const parts = useProgressParts({ lessons, preparation });

  return (
    <NumberDetails
      next={next}
      notes={[
        t(
          "The share of your plan’s lessons you’ve studied or already knew. Right answers, what you remember and your Trickster fights show how well you know them.",
        ),
      ]}
      parts={parts}
    >
      <ShareReadout share={share} value={formatShare(share)} />
    </NumberDetails>
  );
}
