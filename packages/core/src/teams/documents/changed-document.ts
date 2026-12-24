import "server-only";
import { prisma } from "@zoonk/db";
import { findProduct } from "../../companies/get-company-editor";
import { systemDb } from "../access/system-db";
import { hasLivePlan } from "../has-live-plan";
import { changeBrief, isGoing, readBrief } from "../trainings/brief";
import { type PointCourse } from "../trainings/points/read-points";
import { findWhatsLeft } from "../trainings/whats-left";

const IN_ORDER = [{ createdAt: "asc" as const }, { id: "asc" as const }];

/**
 * Internal workflow bridge: nobody new gets these courses until they're read against the document again. None without
 * a plan to pay for that, and null for a company with a public page, whose lessons are checked another way.
 */
export async function openChangedCourses({
  documentId,
  sourceIds,
}: {
  documentId: string;
  sourceIds: readonly string[];
}): Promise<PointCourse[] | null> {
  const { organizationId } = await prisma.brandDocument.findUniqueOrThrow({
    where: { id: documentId },
  });

  if ((await findProduct(organizationId)) !== "teams") {
    return null;
  }

  const trainings = (await hasLivePlan(organizationId))
    ? await systemDb(prisma, organizationId).teamsTraining.findMany({
        include: { editions: { orderBy: IN_ORDER, take: 1 } },
        where: { state: { not: "retired" } },
      })
    : [];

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

/**
 * Internal workflow bridge, once a day: those whose document changed and whose reading failed, or found no room on the
 * bill. One that isn't whole is left to the run that writes it.
 */
export async function listUnreadCourses(organizationId: string): Promise<PointCourse[]> {
  if (!(await hasLivePlan(organizationId))) {
    return [];
  }

  const trainings = await systemDb(prisma, organizationId).teamsTraining.findMany({
    include: { editions: { orderBy: IN_ORDER, take: 1 } },
    where: { state: { not: "retired" } },
  });

  const unread = trainings.flatMap(({ editions: [first], id: trainingId, ...training }) => {
    const brief = readBrief(training.brief);
    const isUnread = brief.documentIds.length > 0 && brief.readAt === null;

    return first && isUnread && !isGoing(brief, first.courseId)
      ? [{ courseId: first.courseId, organizationId, trainingId }]
      : [];
  });

  const left = await Promise.all(unread.map((course) => findWhatsLeft(prisma, course)));

  return unread.filter((_, index) => {
    const course = left[index];
    return course && !course.isEmpty && course.unwritten.length === 0;
  });
}
