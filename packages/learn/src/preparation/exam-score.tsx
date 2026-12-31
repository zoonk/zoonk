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

type Range = { high: number; low: number };

type ScorePart = Pick<WrittenPart, "decimals" | "max"> & {
  name: string;
  range: Range;
  scale?: WrittenProjection["objectiveScale"];
  /** The exam's written test, which has its own minimum. */
  written?: WrittenPart;
};

type Subjects = SyllabusSectionView["subjects"];

/** A written part goes by its subject's name, as the exam's page lists it. */
function findSubject({ part, subjects }: { part: WrittenPart; subjects: Subjects }) {
  return subjects.find(({ writtenPart }) => writtenPart === part.name);
}

function getPartName(props: { part: WrittenPart; subjects: Subjects }): string {
  const subject = findSubject(props);
  return subject ? (subject.shortName ?? subject.name) : props.part.name;
}

/** The objective test's likely score, which the sheet's details list when the total leads. */
export function useObjectiveScore({ writtenProjection: projection }: Preparation) {
  const t = useExtracted();

  return (
    projection?.objective && {
      max: projection.objectiveMax,
      name: t("Objective test"),
      range: projection.objective,
      scale: projection.objectiveScale,
    }
  );
}

/**
 * What the learner would likely score: the total once every part has points, else the first part that
 * does. Null until one does.
 */
export function useLeadScore({
  preparation,
  subjects,
}: {
  preparation: Preparation;
  subjects: Subjects;
}): ScorePart | null {
  const t = useExtracted();
  const objective = useObjectiveScore(preparation);
  const { estimatedScore, writtenProjection: projection } = preparation;
  const name = t("Estimated score");

  if (!projection) {
    return (
      estimatedScore && { max: null, name, range: estimatedScore, scale: estimatedScore.scale }
    );
  }

  if (projection.combined && projection.max !== null) {
    return { decimals: 0, max: projection.max, name, range: projection.combined };
  }

  const part = projection.parts.find(({ range }) => range !== null);

  return (
    objective ??
    (part?.range
      ? {
          decimals: part.decimals,
          max: part.max,
          name: getPartName({ part, subjects }),
          range: part.range,
          written: part,
        }
      : null)
  );
}

/** A score in one line, "21–37 of 90", always a range so it never reads as a promise. */
export function useScoreText() {
  const t = useExtracted();
  const formatRange = useFormatPointsRange();
  const formatScore = useFormatScore();
  const scoreRange = useScoreRange();

  return ({ decimals, max, range, scale }: Omit<ScorePart, "name">): string =>
    max === null
      ? scoreRange({ ...range, scale: scale ?? "irt" })
      : t("{range} of {max}", {
          max: formatScore(max),
          range: formatRange(range, { decimals, kind: "estimate" }),
        });
}

/** Where the scale ends, which a percent has without the exam giving one. */
function getScaleEnd({ max, scale }: Pick<ScorePart, "max" | "scale">): number | null {
  return scale === "percent" && max === null ? PERCENT : max;
}

/** The sheet's one big number. */
function LeadScore({ part }: { part: ScorePart }) {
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

/** An exam's written test the big number leaves out or adds up, which opens where it's practiced. */
function WrittenRow({
  part,
  subjectHref,
  subjects,
}: {
  part: WrittenPart;
  subjectHref: (key: string) => string;
  subjects: Subjects;
}) {
  const t = useExtracted();
  const scoreText = useScoreText();
  const subject = findSubject({ part, subjects });
  const { range } = part;

  const content = (
    <ListRowBody>
      <ListRowContent>
        <ListRowTitle>{getPartName({ part, subjects })}</ListRowTitle>
        <WrittenStandingLine part={part} />
      </ListRowContent>
      <ListRowTrailing>
        {range ? (
          scoreText({ decimals: part.decimals, max: part.max, range })
        ) : (
          <>
            <span aria-hidden="true">{UNMEASURED}</span>
            <span className="sr-only">{t("Not measured yet")}</span>
          </>
        )}
      </ListRowTrailing>
    </ListRowBody>
  );

  return subject ? (
    <ListRowLink href={subjectHref(subject.key)}>{content}</ListRowLink>
  ) : (
    <ListRow>{content}</ListRow>
  );
}

/** The likely score, and under it the written tests that aren't the big number itself. */
export function ExamScore({
  lead,
  projection,
  subjectHref,
  subjects,
}: {
  lead: ScorePart;
  projection: Preparation["writtenProjection"];
  subjectHref: (key: string) => string;
  subjects: Subjects;
}) {
  const written = projection?.parts.filter((part) => part !== lead.written) ?? [];

  return (
    <div className="flex flex-col gap-3" data-slot="exam-score">
      <LeadScore part={lead} />
      {written.length > 0 && (
        <ListGroup>
          {written.map((part) => (
            <WrittenRow key={part.name} part={part} subjectHref={subjectHref} subjects={subjects} />
          ))}
        </ListGroup>
      )}
    </div>
  );
}
