import "server-only";
import { type TransactionClient } from "@zoonk/db";

type Move = { from: string; to: string };

async function moveMaterial(tx: TransactionClient, { from, to }: Move): Promise<void> {
  const data = { organizationId: to };
  await tx.brandDocument.updateMany({ data, where: { isMain: false, organizationId: from } });
  await tx.academyShelf.updateMany({ data, where: { organizationId: from } });

  await tx.$executeRaw`
    UPDATE courses course SET organization_id = ${to}::uuid, slug = CASE
      WHEN EXISTS (
        SELECT 1 FROM courses other WHERE other.organization_id = ${to}::uuid AND other.slug = course.slug
      ) THEN course.slug || '-' || course.id ELSE course.slug END
    FROM academy_courses listed
    WHERE listed.course_id = course.id AND course.organization_id = ${from}::uuid
  `;
}

/**
 * A page that changes hands before it ever went live, whose team was told that only it saw what's
 * there: what it gave us goes with it, files, other websites and the courses written from them. The
 * next team starts from what the website itself says.
 */
export async function putSetupAway(tx: TransactionClient, { from, to }: Move): Promise<void> {
  await moveMaterial(tx, { from, to });

  await tx.brandProblem.updateMany({
    data: { ticketCount: 0, typedCount: 0 },
    where: { organizationId: from },
  });

  await tx.academyWrite.deleteMany({ where: { product: { organizationId: from } } });

  await tx.brandSite.updateMany({
    data: { state: "found" },
    where: { organizationId: from, state: "draft" },
  });
}

/**
 * When staff undo that, its academy is there to look over again. What customers ask isn't kept. A page
 * the other team took live stays live, so these courses wait, hidden, for their own team to show them.
 */
export async function bringSetupBack(tx: TransactionClient, { from, to }: Move): Promise<void> {
  const { state } = await tx.brandSite.findUniqueOrThrow({ where: { organizationId: to } });
  const mine = { course: { organizationId: from } };
  const courses = await tx.academyCourse.count({ where: mine });

  if (state === "ready") {
    await tx.academyCourse.updateMany({
      data: { hiddenAt: new Date() },
      where: { ...mine, hiddenAt: null },
    });
  }

  await moveMaterial(tx, { from, to });

  if (state === "found" && courses > 0) {
    await tx.brandSite.update({ data: { state: "draft" }, where: { organizationId: to } });
  }
}

/**
 * Deletes for good what `putSetupAway` left in a hidden company, with the lessons its courses had by
 * then and the text only those were written from. Returns the files to delete.
 */
export async function deleteSetup(
  tx: TransactionClient,
  organizationId: string,
): Promise<string[]> {
  const courses = { academyCourse: { isNot: null }, organizationId };
  const documents = { document: { organizationId } };

  const [files, pages] = await Promise.all([
    tx.brandDocument.findMany({ where: { organizationId, origin: "upload" } }),
    tx.source.findMany({
      select: { id: true },
      where: { brandDocuments: { every: documents, some: {} } },
    }),
  ]);

  await tx.lesson.deleteMany({ where: { homeChapter: { homeCourse: courses } } });
  await tx.chapter.deleteMany({ where: { homeCourse: courses } });
  await tx.course.deleteMany({ where: courses });
  await tx.academyShelf.deleteMany({ where: { organizationId } });
  await tx.brandDocument.deleteMany({ where: { organizationId } });

  await tx.source.deleteMany({
    where: { id: { in: pages.map(({ id }) => id) }, lessons: { none: {} } },
  });

  return files.flatMap(({ replacementUrl, url }) => [url ?? [], replacementUrl ?? []].flat());
}
