import "server-only";
import { db, foundRow, matching, sql, tables } from "@zoonk/db";
import { findProduct } from "../../companies/get-company-editor";
import { systemDb } from "../access/system-db";
import { hasLivePlan } from "../has-live-plan";
import { changeBrief, readBrief } from "../trainings/brief";
import { type PointCourse } from "../trainings/points/read-points";

const IN_ORDER = [{ createdAt: "asc" as const }, { id: "asc" as const }];

function listTrainings(organizationId: string) {
  return systemDb(db, organizationId).teamsTraining.findMany({
    include: { editions: { orderBy: IN_ORDER, take: 1 } },
    where: { state: { not: "retired" } },
  });
}

/**
 * Internal workflow bridge: nobody new gets these courses until they're read against the document again. Without a plan
 * to pay for that somebody presses for it, so none is read by itself. Null for a company with a public page, whose
 * lessons are checked another way.
 */
export async function openChangedCourses({
  documentId,
  sourceIds,
}: {
  documentId: string;
  sourceIds: readonly string[];
}): Promise<PointCourse[] | null> {
  const { organizationId } = foundRow(
    await db.query.brandDocuments.findFirst({ where: { id: documentId } }),
  );

  if ((await findProduct(organizationId)) !== "teams") {
    return null;
  }

  const trainings = await listTrainings(organizationId);
  const reading = new Date().toISOString();

  const changed = trainings.filter(({ brief }) =>
    readBrief(brief).documentIds.includes(documentId),
  );

  await db.transaction(async (tx) => {
    for (const { id: trainingId } of changed) {
      // oxlint-disable-next-line no-await-in-loop -- An interactive transaction runs one statement at a time.
      await changeBrief(tx, {
        change: ({ owed }) => ({ owed: { ...owed, reading } }),
        organizationId,
        trainingId,
      });
    }

    await tx
      .update(tables.sources)
      .set({
        noticeFailures: 0,
        unnoticedChangedAt: null,
        unnoticedChanges: null,
        unnoticedFromHash: null,
        unnoticedRevision: sql`${tables.sources.unnoticedRevision} + ${1}`,
      })
      .where(matching.sources({ id: { in: [...sourceIds] }, organizationId }));
  });

  const isPaying = await hasLivePlan(organizationId);

  return changed.flatMap(({ editions: [first], id: trainingId }) =>
    first && isPaying ? [{ courseId: first.courseId, organizationId, trainingId }] : [],
  );
}

/** Internal workflow bridge, once a day: those nobody looked at since they changed, as when a reading failed. */
export async function listOwedCourses(organizationId: string): Promise<PointCourse[]> {
  const trainings = (await hasLivePlan(organizationId)) ? await listTrainings(organizationId) : [];

  return trainings.flatMap(({ brief, editions: [first], id: trainingId }) => {
    const { owed } = readBrief(brief);

    return first && (owed.check !== null || owed.reading !== null)
      ? [{ courseId: first.courseId, organizationId, trainingId }]
      : [];
  });
}
