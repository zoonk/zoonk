import "server-only";
import {
  type Filter,
  type TransactionClient,
  eq,
  foundRow,
  matching,
  sql,
  tables,
} from "@zoonk/db";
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

  await tx
    .update(tables.brandDocuments)
    .set(data)
    .where(matching.brandDocuments({ isMain: false, organizationId: from }));

  // The team's own files move with their keys, in `moveTeamContent`.
  await tx
    .update(tables.sources)
    .set(data)
    .where(
      matching.sources({
        brandDocuments: { document: { organizationId: to, origin: "upload" } },
        organizationId: from,
        visibility: "public",
      }),
    );

  await tx.update(tables.brandTopics).set(data).where(eq(tables.brandTopics.organizationId, from));

  const courses = (
    await tx.execute<{ id: string }>(sql`
    UPDATE courses course SET organization_id = ${to}::uuid, slug = CASE
      WHEN EXISTS (
        SELECT 1 FROM courses other WHERE other.organization_id = ${to}::uuid AND other.slug = course.slug
      ) THEN course.slug || '-' || course.id ELSE course.slug END
    FROM academy_courses listed
    WHERE listed.course_id = course.id AND course.organization_id = ${from}::uuid
    RETURNING course.id
  `)
  ).rows;

  // What stays was grouped by the topics that left.
  await tx
    .update(tables.courses)
    .set({ brandTopicId: null })
    .where(matching.courses({ brandTopicId: { isNotNull: true }, organizationId: from }));

  await tx
    .update(tables.productUses)
    .set({ topicId: null })
    .where(
      matching.productUses({ product: { organizationId: from }, topicId: { isNotNull: true } }),
    );

  // Whoever runs the page next would read, list and ask them.
  const ofCourse = {
    homeCourse: { academyCourse: true, organizationId: to },
  } satisfies Filter<"chapters">;

  const lessonsOf = { homeChapter: ofCourse, organizationId: from } satisfies Filter<"lessons">;

  await tx
    .update(tables.items)
    .set(data)
    .where(matching.items({ organizationId: from, skill: { lessons: { lesson: lessonsOf } } }));

  const lessons = await tx
    .update(tables.lessons)
    .set(data)
    .where(matching.lessons(lessonsOf))
    .returning({ id: tables.lessons.id });

  const chapters = await tx
    .update(tables.chapters)
    .set(data)
    .where(matching.chapters({ ...ofCourse, organizationId: from }))
    .returning({ id: tables.chapters.id });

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

  await tx
    .update(tables.brandProblems)
    .set({ ticketCount: 0, typedCount: 0 })
    .where(eq(tables.brandProblems.organizationId, from));

  await tx
    .delete(tables.academyWrites)
    .where(matching.academyWrites({ product: { organizationId: from } }));

  await tx
    .update(tables.brandSites)
    .set({ state: "found" })
    .where(matching.brandSites({ organizationId: from, state: "draft" }));

  return tags;
}

/**
 * When staff undo that, its academy is there to look over again. What customers ask isn't kept. A page
 * the other team took live stays live, so these courses wait, hidden, for their own team to show them.
 */
export async function bringSetupBack(tx: TransactionClient, { from, to }: Move): Promise<string[]> {
  const { state } = foundRow(
    await tx.query.brandSites.findFirst({ where: { organizationId: to } }),
  );

  const mine = { course: { organizationId: from } } satisfies Filter<"academyCourses">;
  const courses = await tx.$count(tables.academyCourses, matching.academyCourses(mine));

  if (state === "ready") {
    await tx
      .update(tables.academyCourses)
      .set({ hiddenAt: new Date() })
      .where(matching.academyCourses({ ...mine, hiddenAt: { isNull: true } }));
  }

  const tags = await moveMaterial(tx, { from, to });

  if (state === "found" && courses > 0) {
    foundRow(
      await tx
        .update(tables.brandSites)
        .set({ state: "draft" })
        .where(eq(tables.brandSites.organizationId, to))
        .returning({ id: tables.brandSites.id }),
    );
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
  const courses = { academyCourse: true, organizationId } satisfies Filter<"courses">;
  const documents = { document: { organizationId } } satisfies Filter<"brandDocumentSources">;

  const [files, pages] = await Promise.all([
    tx.query.brandDocuments.findMany({ where: { organizationId, origin: "upload" } }),
    tx.query.sources.findMany({
      columns: { id: true },
      where: { NOT: { brandDocuments: { NOT: documents } }, brandDocuments: true },
    }),
  ]);

  await tx.delete(tables.lessons).where(matching.lessons({ homeChapter: { homeCourse: courses } }));
  await tx.delete(tables.chapters).where(matching.chapters({ homeCourse: courses }));
  await tx.delete(tables.courses).where(matching.courses(courses));
  await tx.delete(tables.items).where(eq(tables.items.organizationId, organizationId));

  await tx.delete(tables.brandTopics).where(eq(tables.brandTopics.organizationId, organizationId));

  await tx
    .delete(tables.brandDocuments)
    .where(eq(tables.brandDocuments.organizationId, organizationId));

  await tx
    .delete(tables.sources)
    .where(matching.sources({ id: { in: pages.map(({ id }) => id) }, lessons: false }));

  return files.flatMap(({ replacementUrl, url }) => [url ?? [], replacementUrl ?? []].flat());
}
