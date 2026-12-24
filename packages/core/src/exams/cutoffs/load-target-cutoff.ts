import { type ExamBlueprint, prisma } from "@zoonk/db";
import "server-only";
import { readLearnerExamBlueprint } from "../../library/exams/read-exam-blueprint";
import {
  type LearnerBlueprint,
  loadLearnerExamCaptionReader,
  readLearnerExamStructure,
} from "../../library/exams/words/learner-exam";
import { type CutoffTarget, getCutoffTarget } from "./cutoff-target";
import { type TargetCutoff } from "./target-cutoff-contract";

type NoticeScale = { max: number; min: number } | null;

function findMaxScore({
  maxScore,
  noticeScale,
  score,
}: {
  maxScore: number | null;
  noticeScale: NoticeScale;
  score: number;
}): number | null {
  if (maxScore !== null) {
    return maxScore;
  }

  return noticeScale && score >= noticeScale.min && score <= noticeScale.max
    ? noticeScale.max
    : null;
}

export async function loadTargetCutoff({
  blueprint: knownBlueprint,
  details,
  examBlueprintId,
  language,
}: {
  blueprint?: LearnerBlueprint<
    Pick<ExamBlueprint, "id" | "language" | "ownerId" | "role" | "structure">
  > | null;
  details: unknown;
  examBlueprintId: string | null | undefined;
  language: string;
}): Promise<TargetCutoff | null> {
  if (!examBlueprintId) {
    return null;
  }

  const blueprint =
    knownBlueprint === undefined
      ? await readLearnerExamBlueprint({ blueprintId: examBlueprintId, language })
      : knownBlueprint;

  const target =
    blueprint && !blueprint.ownerId
      ? getCutoffTarget({ details, role: blueprint.officialRole })
      : null;

  if (!target || !blueprint) {
    return null;
  }

  const noticeScale = readLearnerExamStructure(blueprint)?.mock?.scoring.scale ?? null;

  const cutoff = await findCutoff({ examBlueprintId, noticeScale, target });

  if (!cutoff) {
    return null;
  }

  const say = await loadLearnerExamCaptionReader({ blueprint, language });

  const caption = (value: string | null) =>
    value ? say({ kind: "cutoffCaption", text: value }) : null;

  return {
    ...cutoff,
    edition: caption(cutoff.edition),
    position: cutoff.position && (blueprint.role ?? cutoff.position),
    quota: caption(cutoff.quota),
    source: { ...cutoff.source, title: caption(cutoff.source.title) },
  };
}

async function findCutoff({
  examBlueprintId,
  noticeScale,
  target,
}: {
  examBlueprintId: string;
  noticeScale: NoticeScale;
  target: CutoffTarget;
}): Promise<TargetCutoff | null> {
  const row = await prisma.orm.public.TargetCutoff.where({
    examBlueprintId,
    status: "found",
    targetKey: target.key,
  })
    .orderBy((cutoff) => cutoff.year.desc())
    .first();

  if (!row || row.score === null || !row.sourceUrl) {
    return null;
  }

  const maxScore = findMaxScore({ maxScore: row.maxScore, noticeScale, score: row.score });

  if (maxScore === null) {
    return null;
  }

  return {
    course: target.course,
    edition: row.edition,
    institution: target.institution,
    maxScore,
    position: target.position,
    quota: row.quota,
    score: row.score,
    source: { title: row.sourceTitle, url: row.sourceUrl },
  };
}
