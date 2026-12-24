import "server-only";
import { type TransactionClient } from "@zoonk/db";
import {
  getCourseCacheTag,
  getCourseCurriculumCacheTag,
  getLibraryChapterCacheTag,
  getLibraryLessonCacheTag,
} from "../../cache/tags";

type Move = { from: string; to: string };

/** Returns the cache tags of what it moved, to expire once the transaction is saved. */
async function moveMaterial(tx: TransactionClient, { from, to }: Move): Promise<string[]> {
  const data = { organizationId: to };
  await tx.brandDocument.updateMany({ data, where: { isMain: false, organizationId: from } });

  // The team's own files move with their keys, in `moveTeamContent`.
  await tx.source.updateMany({
    data,
    where: {
      brandDocuments: { some: { document: { organizationId: to, origin: "upload" } } },
      organizationId: from,
      visibility: "public",
    },
  });

  await tx.academyShelf.updateMany({ data, where: { organizationId: from } });

  const courses = await tx.$queryRaw<{ id: string }[]>`
    UPDATE courses course SET organization_id = ${to}::uuid, slug = CASE
      WHEN EXISTS (
        SELECT 1 FROM courses other WHERE other.organization_id = ${to}::uuid AND other.slug = course.slug
      ) THEN course.slug || '-' || course.id ELSE course.slug END
    FROM academy_courses listed
    WHERE listed.course_id = course.id AND course.organization_id = ${from}::uuid
    RETURNING course.id
  `;

  // Whoever runs the page next would read, list and ask them.
  const ofCourse = { homeCourse: { academyCourse: { isNot: null }, organizationId: to } };
  const lessonsOf = { homeChapter: ofCourse, organizationId: from };

  await tx.item.updateMany({
    data,
    where: { organizationId: from, skill: { lessons: { some: { lesson: lessonsOf } } } },
  });

  const lessons = await tx.lesson.updateManyAndReturn({
    data,
    select: { id: true },
    where: lessonsOf,
  });

  const chapters = await tx.chapter.updateManyAndReturn({
    data,
    select: { id: true },
    where: { ...ofCourse, organizationId: from },
  });

  return [
    ...courses.flatMap(({ id }) => [getCourseCacheTag(id), getCourseCurriculumCacheTag(id)]),
    ...chapters.map(({ id }) => getLibraryChapterCacheTag(id)),
    ...lessons.map(({ id }) => getLibraryLessonCacheTag(id)),
  ];
}

/**
 * A page that changes hands before it ever went live, whose team was told that only it saw what's
 * there: what it gave us goes with it, files, other websites and the courses written from them. The
 * next team starts from what the website itself says.
 */
export async function putSetupAway(tx: TransactionClient, { from, to }: Move): Promise<string[]> {
  const tags = await moveMaterial(tx, { from, to });

  await tx.brandProblem.updateMany({
    data: { ticketCount: 0, typedCount: 0 },
    where: { organizationId: from },
  });

  await tx.academyWrite.deleteMany({ where: { product: { organizationId: from } } });

  await tx.brandSite.updateMany({
    data: { state: "found" },
    where: { organizationId: from, state: "draft" },
  });

  return tags;
}

/**
 * When staff undo that, its academy is there to look over again. What customers ask isn't kept. A page
 * the other team took live stays live, so these courses wait, hidden, for their own team to show them.
 */
export async function bringSetupBack(tx: TransactionClient, { from, to }: Move): Promise<string[]> {
  const { state } = await tx.brandSite.findUniqueOrThrow({ where: { organizationId: to } });
  const mine = { course: { organizationId: from } };
  const courses = await tx.academyCourse.count({ where: mine });

  if (state === "ready") {
    await tx.academyCourse.updateMany({
      data: { hiddenAt: new Date() },
      where: { ...mine, hiddenAt: null },
    });
  }

  const tags = await moveMaterial(tx, { from, to });

  if (state === "found" && courses > 0) {
    await tx.brandSite.update({ data: { state: "draft" }, where: { organizationId: to } });
  }

  return tags;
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
  await tx.item.deleteMany({ where: { organizationId } });
  await tx.academyShelf.deleteMany({ where: { organizationId } });
  await tx.brandDocument.deleteMany({ where: { organizationId } });

  await tx.source.deleteMany({
    where: { id: { in: pages.map(({ id }) => id) }, lessons: { none: {} } },
  });

  return files.flatMap(({ replacementUrl, url }) => [url ?? [], replacementUrl ?? []].flat());
}
