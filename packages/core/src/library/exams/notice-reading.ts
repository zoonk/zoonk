import "server-only";
import { db, sql } from "@zoonk/db";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { getExamBlueprintCacheTag } from "../../cache/tags";
import { type ConfirmedReading, toConfirmedReading } from "./blueprint-confirmed";
import { type ReadingProblem, examEditionSchema, examStructureSchema } from "./blueprint-contract";
import { type ExamIdentity, buildExamIdentityKey, findExamBlueprintByKey } from "./exam-identity";
import { listOpenProblems } from "./reading-check";

/** `confirmed`: the subjects and choices the stored reading of this same notice holds. */
export type NoticeReading = {
  confirmed: ConfirmedReading | null;
  problems: ReadingProblem[];
  read: boolean;
};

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
    db.query.sources.findFirst({ columns: { contentHash: true }, where: { id: sourceId } }),
  ]);

  const edition = blueprint ? examEditionSchema.safeParse(blueprint.edition).data : undefined;
  const structure = blueprint ? examStructureSchema.safeParse(blueprint.structure).data : undefined;

  const open = (problems: ReadingProblem[]) =>
    structure ? listOpenProblems({ problems, structure }) : problems;

  const isStored = Boolean(edition && source && edition.sourceHash === source.contentHash);

  const confirmed =
    isStored && edition && structure ? toConfirmedReading({ edition, structure }) : null;

  if (edition?.setAside && edition.setAside.sourceHash === source?.contentHash) {
    return { confirmed, problems: open(edition.setAside.problems), read: true };
  }

  if (!isStored) {
    return { confirmed: null, problems: [], read: false };
  }

  return { confirmed, problems: open(edition?.check?.problems ?? []), read: true };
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

  await db.execute(sql`
    UPDATE exam_blueprints
    SET edition = jsonb_set(edition, '{setAside}', ${JSON.stringify(setAside)}::jsonb)
    WHERE id = ${blueprint.id}::uuid AND edition IS NOT NULL
  `);

  revalidateCourseContent([getExamBlueprintCacheTag(blueprint.id)]);

  return blueprint.id;
}

/** A notice without the exam's role is set aside as such a reading is, with no problems to fix. */
export async function setAsideNotice({
  identity,
  sourceId,
}: {
  identity: ExamIdentity;
  sourceId: string;
}): Promise<void> {
  const notice = await db.query.sources.findFirst({
    columns: { contentHash: true },
    where: { id: sourceId },
  });

  if (notice) {
    await setAsideNoticeReading({ identity, problems: [], sourceHash: notice.contentHash });
  }
}
