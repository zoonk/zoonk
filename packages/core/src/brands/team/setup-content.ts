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
import { fontFilesSchema } from "../look/look-contract";

type Move = { from: string; to: string };

/**
 * Moves courses of a page with the lessons made in them, or only the ones nobody published. Returns
 * the cache tags of what it moved, to expire once the transaction is saved.
 */
async function moveCourses(
  tx: TransactionClient,
  { from, onlyUnpublished = false, to }: Move & { onlyUnpublished?: boolean },
): Promise<string[]> {
  const data = { organizationId: to };
  const isListed = onlyUnpublished ? sql`listed.position IS NULL` : sql`true`;

  const courses = (
    await tx.execute<{ id: string }>(sql`
    UPDATE courses course SET organization_id = ${to}::uuid, slug = CASE
      WHEN EXISTS (
        SELECT 1 FROM courses other WHERE other.organization_id = ${to}::uuid AND other.slug = course.slug
      ) THEN course.slug || '-' || course.id ELSE course.slug END
    FROM academy_courses listed
    WHERE listed.course_id = course.id AND course.organization_id = ${from}::uuid AND ${isListed}
    RETURNING course.id
  `)
  ).rows;

  // One that people find in another course of the page stays, and is that course's from now on.
  await tx.execute(sql`
    UPDATE library_lessons lesson SET home_chapter_id = place.chapter_id, slug = CASE
      WHEN EXISTS (
        SELECT 1 FROM library_lessons other
        WHERE other.home_chapter_id = place.chapter_id AND other.slug = lesson.slug
      ) THEN lesson.slug || '-' || lesson.id ELSE lesson.slug END
    FROM library_chapters home JOIN courses gone ON gone.id = home.home_course_id, (
      SELECT DISTINCT ON (placed.lesson_id) placed.lesson_id, placed.chapter_id
      FROM chapter_lessons placed
      JOIN course_chapters taught ON taught.chapter_id = placed.chapter_id
      JOIN academy_courses listed ON listed.course_id = taught.course_id
      JOIN courses course ON course.id = taught.course_id
      WHERE course.organization_id = ${from}::uuid
      ORDER BY placed.lesson_id, placed.chapter_id
    ) place
    WHERE place.lesson_id = lesson.id AND home.id = lesson.home_chapter_id
      AND gone.organization_id = ${to}::uuid AND lesson.organization_id = ${from}::uuid
  `);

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

/** Typefaces nobody saw on the page. What it wears stays, as the lessons people find there do. */
async function moveUnwornFonts(tx: TransactionClient, { from, to }: Move): Promise<void> {
  await tx.execute(sql`
    UPDATE brand_fonts font SET organization_id = ${to}::uuid
    WHERE font.organization_id = ${from}::uuid AND NOT EXISTS (
      SELECT 1 FROM brand_sites site
      WHERE site.organization_id = ${from}::uuid
        AND font.id::text IN (site.look -> 'text' ->> 'fontId', site.look -> 'title' ->> 'fontId')
    )
  `);
}

async function moveMaterial(tx: TransactionClient, move: Move): Promise<string[]> {
  const { from, to } = move;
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

  const tags = await moveCourses(tx, move);

  // What stays was grouped by the topics that left.
  await tx
    .update(tables.courses)
    .set({ brandTopicId: null })
    .where(matching.courses({ brandTopicId: { isNotNull: true }, organizationId: from }));

  await moveUnwornFonts(tx, move);
  return tags;
}

/** What a live page's team never showed anyone leaves with it: courses it still made, and typefaces. */
export async function putUnseenAway(tx: TransactionClient, move: Move): Promise<string[]> {
  await moveUnwornFonts(tx, move);
  return moveCourses(tx, { ...move, onlyUnpublished: true });
}

/**
 * A page that changes hands before it ever went live, whose team was told that only it saw what's
 * there: what it gave us goes with it, files, other websites and its lessons. The
 * next team starts from what the website itself says.
 */
export async function putSetupAway(tx: TransactionClient, { from, to }: Move): Promise<string[]> {
  const tags = await moveMaterial(tx, { from, to });

  await tx
    .update(tables.brandProblems)
    .set({ ticketCount: 0, typedCount: 0 })
    .where(eq(tables.brandProblems.organizationId, from));

  await tx
    .update(tables.brandSites)
    .set({ state: "found" })
    .where(matching.brandSites({ organizationId: from, state: "draft" }));

  return tags;
}

/**
 * When staff undo that, its lessons are there again. What customers ask isn't kept. A page
 * the other team took live stays live, so these courses wait, hidden, for their own team to show them.
 */
export async function bringSetupBack(tx: TransactionClient, { from, to }: Move): Promise<string[]> {
  const { state } = foundRow(
    await tx.query.brandSites.findFirst({ where: { organizationId: to } }),
  );

  if (state === "ready") {
    await tx
      .update(tables.academyCourses)
      .set({ hiddenAt: new Date() })
      .where(
        matching.academyCourses({ course: { organizationId: from }, hiddenAt: { isNull: true } }),
      );
  }

  return moveMaterial(tx, { from, to });
}

/**
 * Deletes for good what `putSetupAway` or `putUnseenAway` left in a hidden company, with the lessons its courses had by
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

  await tx
    .delete(tables.lessons)
    .where(matching.lessons({ homeChapter: { homeCourse: courses }, organizationId }));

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

  const fonts = await tx
    .delete(tables.brandFonts)
    .where(eq(tables.brandFonts.organizationId, organizationId))
    .returning();

  return [
    ...files.flatMap(({ replacementUrl, url }) => [url ?? [], replacementUrl ?? []].flat()),
    ...fonts.flatMap((font) => fontFilesSchema.parse(font.files).map(({ pathname }) => pathname)),
  ];
}
