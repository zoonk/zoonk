"use client";

import { type WrittenProjection } from "@zoonk/core/exams/scoring/written-points-contract";
import { useExtracted } from "next-intl";
import { useScoreRange } from "../_utils/use-score-range";
import { useFormatScore } from "../essay/essay-labels";
import { type SyllabusSectionView } from "../syllabus/syllabus-section-view";
import { useFormatPointsRange } from "../writing/writing-labels";
import { type Preparation } from "./use-preparation-parts";

export type WrittenPart = WrittenProjection["parts"][number];

type Range = { high: number; low: number };

export type ScorePart = Pick<WrittenPart, "decimals" | "max"> & {
  name: string;
  range: Range;
  scale?: WrittenProjection["objectiveScale"];
  written?: WrittenPart;
};

export type Subjects = SyllabusSectionView["subjects"];

/** A written part goes by its subject's name, as the exam's page lists it. */
export function findSubject({ part, subjects }: { part: WrittenPart; subjects: Subjects }) {
  return subjects.find(({ writtenPart }) => writtenPart === part.name);
}

export function getPartName(props: { part: WrittenPart; subjects: Subjects }): string {
  const subject = findSubject(props);
  return subject ? (subject.shortName ?? subject.name) : props.part.name;
}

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
