import "server-only";
import { prisma } from "@zoonk/db";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { getExamBlueprintCacheTag } from "../../cache/tags";
import { type ReadingProblem, examEditionSchema, examStructureSchema } from "./blueprint-contract";
import { type ExamIdentity, buildExamIdentityKey, findExamBlueprintByKey } from "./exam-identity";
import { listOpenProblems } from "./reading-check";

/** `subjects`: the names the stored reading of this same notice gave its subjects. */
export type NoticeReading = { problems: ReadingProblem[]; read: boolean; subjects: string[] };

export async function findNoticeReading({
  identity,
  sourceId,
}: {
  identity: ExamIdentity;
  sourceId: string;
}): Promise<NoticeReading> {
  const [blueprint, source] = await Promise.all([
    findExamBlueprintByKey({
      identityKey: buildExamIdentityKey(identity),
      language: identity.language,
    }),
    prisma.source.findUnique({ select: { contentHash: true }, where: { id: sourceId } }),
  ]);

  const edition = blueprint ? examEditionSchema.safeParse(blueprint.edition).data : undefined;
  const structure = blueprint ? examStructureSchema.safeParse(blueprint.structure).data : undefined;

  const open = (problems: ReadingProblem[]) =>
    structure ? listOpenProblems({ problems, structure }) : problems;

  const isStored = Boolean(edition && source && edition.sourceHash === source.contentHash);
  const subjects = isStored ? (structure?.subjects.map((subject) => subject.name) ?? []) : [];

  if (edition?.setAside && edition.setAside.sourceHash === source?.contentHash) {
    return { problems: open(edition.setAside.problems), read: true, subjects };
  }

  if (!isStored) {
    return { problems: [], read: false, subjects: [] };
  }

  return { problems: open(edition?.check?.problems ?? []), read: true, subjects };
}

/**
 * Records a notice version whose reading kept contradicting itself on the blueprint it would have
 * updated, which keeps its last reading, so research and freshness checks don't pay to read that
 * version again. A new exam has no blueprint to record it on.
 */
export async function setAsideNoticeReading({
  identity,
  problems,
  sourceHash,
}: {
  identity: ExamIdentity;
  problems: ReadingProblem[];
  sourceHash: string;
}): Promise<string | null> {
  const blueprint = await findExamBlueprintByKey({
    identityKey: buildExamIdentityKey(identity),
    language: identity.language,
  });

  if (!blueprint) {
    return null;
  }

  const setAside = { checkedAt: new Date().toISOString(), problems, sourceHash };

  await prisma.$executeRaw`
    UPDATE exam_blueprints
    SET edition = jsonb_set(edition, '{setAside}', ${JSON.stringify(setAside)}::jsonb)
    WHERE id = ${blueprint.id}::uuid AND edition IS NOT NULL
  `;

  revalidateCourseContent([getExamBlueprintCacheTag(blueprint.id)]);

  return blueprint.id;
}
