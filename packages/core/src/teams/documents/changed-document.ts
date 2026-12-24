import "server-only";
import { prisma } from "@zoonk/db";
import { findProduct } from "../../companies/get-company-editor";
import { systemDb } from "../access/system-db";
import { changeBrief, readBrief } from "../trainings/brief";
import { type PointCourse } from "../trainings/points/read-points";

/**
 * Internal workflow bridge: the courses written from a document whose pages changed, which nobody new gets until
 * they're read against it again. Null for a company with a public page, whose lessons are checked another way.
 */
export async function openChangedCourses({
  documentId,
  sourceIds,
}: {
  documentId: string;
  /** The pages that changed. */
  sourceIds: readonly string[];
}): Promise<PointCourse[] | null> {
  const { organizationId } = await prisma.brandDocument.findUniqueOrThrow({
    where: { id: documentId },
  });

  if ((await findProduct(organizationId)) !== "teams") {
    return null;
  }

  const trainings = await systemDb(prisma, organizationId).teamsTraining.findMany({
    include: { editions: { orderBy: [{ createdAt: "asc" }, { id: "asc" }], take: 1 } },
    where: { state: { not: "retired" } },
  });

  const written = trainings.filter(({ brief }) => {
    const { documentIds, readAt } = readBrief(brief);
    // One that was never read is being written now, and reads the pages as they are.
    return documentIds.includes(documentId) && readAt !== null;
  });

  await prisma.$transaction(async (tx) => {
    for (const { id: trainingId } of written) {
      // oxlint-disable-next-line no-await-in-loop -- An interactive transaction runs one statement at a time.
      await changeBrief(tx, { change: () => ({ readAt: null }), organizationId, trainingId });
    }

    await tx.source.updateMany({
      data: {
        noticeFailures: 0,
        unnoticedChangedAt: null,
        unnoticedChanges: null,
        unnoticedFromHash: null,
        unnoticedRevision: { increment: 1 },
      },
      where: { id: { in: [...sourceIds] }, organizationId },
    });
  });

  return written.flatMap(({ editions: [first], id: trainingId }) =>
    first ? [{ courseId: first.courseId, organizationId, trainingId }] : [],
  );
}
