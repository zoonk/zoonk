"use client";

import { type WrittenProjection } from "@zoonk/core/exams/scoring/written-points-contract";
import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { useExtracted } from "next-intl";
import {
  ListGroup,
  ListRow,
  ListRowBody,
  ListRowContent,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "../_components/list-group";
import { useScoreRange } from "../_utils/use-score-range";
import { useFormatScore } from "../essay/essay-labels";
import { type SyllabusSectionView } from "../syllabus/syllabus-section-view";
import { getMinimumShare } from "../writing/minimum-points";
import { PointsMeter, PointsReadout } from "../writing/points-readout";
import { useFormatPointsRange } from "../writing/writing-labels";
import { WrittenStandingLine } from "../writing/written-standing";
import { type Preparation } from "./use-preparation-parts";

type WrittenPart = WrittenProjection["parts"][number];

const PERCENT = 100;
const UNMEASURED = "–";

type ScorePart = Pick<WrittenPart, "decimals" | "max" | "range"> & {
  /** Opens where the part is practiced. */
  href: string | null;
  name: string;
  scale?: WrittenProjection["objectiveScale"];
  /** The exam's written test, which has its own minimum. */
  written: WrittenPart | null;
};

/** A written part goes by its subject's name, as the page behind the sheet lists it. */
function useScoreParts({
  subjectHref,
  subjects,
}: {
  subjectHref: (key: string) => string;
  subjects: SyllabusSectionView["subjects"];
}) {
  const t = useExtracted();

  return ({
    estimatesScore,
    projection,
  }: {
    estimatesScore: Preparation["estimatesScore"];
    projection: WrittenProjection;
  }): ScorePart[] => {
    const written = projection.parts.map((part): ScorePart => {
      const subject = subjects.find(({ writtenPart }) => writtenPart === part.name);

      return {
        decimals: part.decimals,
        href: subject ? subjectHref(subject.key) : null,
        max: part.max,
        name: subject ? (subject.shortName ?? subject.name) : part.name,
        range: part.range,
        written: part,
      };
    });

    if (estimatesScore === false && !projection.objective) {
      return written;
    }

    return [
      {
        href: null,
        max: projection.objectiveMax,
        name: t("Objective test"),
        range: projection.objective,
        scale: projection.objectiveScale,
        written: null,
      },
      ...written,
    ];
  };
}

/** Where the scale ends, which a percent has without the exam giving one. */
function getScaleEnd({ max, scale }: ScorePart): number | null {
  return scale === "percent" && max === null ? PERCENT : max;
}

/** The sheet's one big number: the total once every part has points, else the first part that does. */
function LeadScore({ part }: { part: ScorePart & { range: NonNullable<ScorePart["range"]> } }) {
  const scoreRange = useScoreRange();
  const { decimals, max, name, range, scale, written } = part;
  const end = getScaleEnd(part);

  return (
    <div className="flex flex-col gap-2" data-slot="lead-score">
      <span className="text-sm font-medium">{name}</span>
      {max === null ? (
        <BigQuantity>{scoreRange({ ...range, scale: scale ?? "irt" })}</BigQuantity>
      ) : (
        <PointsReadout decimals={decimals} max={max} range={range} />
      )}
      {end !== null && (
        <PointsMeter
          max={end}
          minimumShare={
            written?.minimum ? getMinimumShare({ max: end, minimum: written.minimum }) : null
          }
          range={range}
        />
      )}
      {written && <WrittenStandingLine part={written} />}
    </div>
  );
}

function PartValue({ decimals, max, range, scale, written }: ScorePart) {
  const t = useExtracted();
  const formatRange = useFormatPointsRange();
  const formatScore = useFormatScore();
  const scoreRange = useScoreRange();

  if (!range) {
    return (
      <>
        <span aria-hidden="true">{UNMEASURED}</span>
        <span className="sr-only">{t("Not measured yet")}</span>
      </>
    );
  }

  return max === null
    ? scoreRange({ ...range, scale: scale ?? "irt" })
    : t("{range} of {max}", {
        max: formatScore(max),
        range: formatRange(range, { decimals, kind: written ? "estimate" : undefined }),
      });
}

function PartRow({ part }: { part: ScorePart }) {
  const content = (
    <ListRowBody>
      <ListRowContent>
        <ListRowTitle>{part.name}</ListRowTitle>
        {part.written && <WrittenStandingLine part={part.written} />}
      </ListRowContent>
      <ListRowTrailing>
        <PartValue {...part} />
      </ListRowTrailing>
    </ListRowBody>
  );

  return part.href ? (
    <ListRowLink href={part.href}>{content}</ListRowLink>
  ) : (
    <ListRow>{content}</ListRow>
  );
}

function isMeasured(
  part: ScorePart,
): part is ScorePart & { range: NonNullable<ScorePart["range"]> } {
  return part.range !== null;
}

/** Whether any part of the exam has a score yet, so there's one to show. */
export function hasExamScore({ estimatedScore, writtenProjection }: Preparation): boolean {
  return writtenProjection
    ? writtenProjection.objective !== null ||
        writtenProjection.parts.some(({ range }) => range !== null)
    : estimatedScore !== null;
}

/**
 * What the learner would likely score: one big range, never 0 for a part nobody measured, and the
 * parts it leaves out as rows under it.
 */
export function ExamScore({
  preparation: { estimatedScore, estimatesScore, writtenProjection: projection },
  ...pages
}: {
  preparation: Preparation;
  subjectHref: (key: string) => string;
  subjects: SyllabusSectionView["subjects"];
}) {
  const t = useExtracted();
  const listParts = useScoreParts(pages);
  const estimated = { href: null, name: t("Estimated score"), written: null };

  if (!projection) {
    const { scale } = estimatedScore ?? {};

    return (
      estimatedScore && (
        <LeadScore part={{ ...estimated, max: null, range: estimatedScore, scale }} />
      )
    );
  }

  const parts = listParts({ estimatesScore, projection });

  const total =
    projection.combined && projection.max !== null
      ? { ...estimated, decimals: 0, max: projection.max, range: projection.combined }
      : null;

  const lead = total ?? parts.find((part) => isMeasured(part));

  if (!lead) {
    return null;
  }

  const rest = parts.filter((part) => part !== lead);

  return (
    <div className="flex flex-col gap-3" data-slot="exam-score">
      <LeadScore part={lead} />
      {rest.length > 0 && (
        <ListGroup>
          {rest.map((part) => (
            <PartRow key={part.name} part={part} />
          ))}
        </ListGroup>
      )}
    </div>
  );
}
