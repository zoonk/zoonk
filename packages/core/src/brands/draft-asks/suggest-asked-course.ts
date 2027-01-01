import "server-only";
import { NoStepsFoundError } from "@zoonk/ai/tasks/brands/drafted-lesson";
import {
  type SuggestedCourse,
  suggestCompanyLessons,
} from "@zoonk/ai/tasks/brands/suggest-company-lessons";
import { db, eq, sql, tables } from "@zoonk/db";
import { lockCourseHome } from "@zoonk/db/course-home";
import { safeAsync } from "@zoonk/utils/error";
import { normalizeString } from "@zoonk/utils/string";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { brandTeamTag } from "../../cache/tags";
import { FIRST_LEVEL } from "../../content-fixes/handlers/company-outline-fields";
import {
  companyProvenance,
  insertChapters,
} from "../../content-fixes/handlers/company-outline-rows";
import { type FixContext } from "../../content-fixes/handlers/fix-handler";
import { newRowIds } from "../../content-fixes/handlers/new-row-ids";
import { getAvailableCourseSlug } from "../../library/_utils/available-course-slug";
import { COMPANY_WRITER } from "../../library/courses/whole-course";
import { loadDocumentPages } from "../documents/load-document-pages";
import { COVER_ICONS } from "../lessons/cover-icons";
import { mapPages } from "../material/map-pages";
import { type SourcePage } from "../material/order-pages";
import { type Outline, toOutline } from "../material/to-outline";
import { type Failure, fail, getAsk, readNames, toAnalytics } from "./_utils/ask-place";
import { fitBeside, pickCoursePages } from "./_utils/course-pages";
import { findAsk } from "./_utils/draft-ask-row";
import { openAttachments } from "./_utils/open-attachments";
import { draftReportSchema } from "./contract";

/** Twice the longest course we measured. A whole help center is many courses. */
const MOST_PAGES = 80;
const MOST_INDEX = 6000;
/** Four times the longest course's map, and what a suggestion's price covers. */
const MOST_MAP = 160_000;
/** The same of its words. */
const MOST_TEXT = 2_000_000;

/** Null for more than one course can be made of. */
function mapCourse(pages: readonly SourcePage[], beside: readonly SourcePage[]): string | null {
  const all = [...pages, ...beside];

  if (all.length > MOST_PAGES || all.reduce((sum, { text }) => sum + text.length, 0) > MOST_TEXT) {
    return null;
  }

  const map = mapPages(pages, beside);
  return map.length > MOST_MAP ? null : map;
}

function assertHasLessons({ chapters }: SuggestedCourse): void {
  if (chapters.every(({ lessons }) => lessons.length === 0)) {
    throw new NoStepsFoundError("No page has a lesson in it");
  }
}

/** An icon tells a course from the page's others, so each has its own while there are plenty. */
async function listFreeIcons(organizationId: string): Promise<readonly string[]> {
  const places = await db.query.academyCourses.findMany({
    columns: { icon: true },
    where: { course: { archivedAt: { isNull: true }, organizationId } },
  });

  const taken = new Set(places.map(({ icon }) => icon));
  const free = COVER_ICONS.filter((icon) => !taken.has(icon));
  return free.length * 2 > COVER_ICONS.length ? free : COVER_ICONS;
}

/** Internal workflow bridge, one model call: the lessons a company's pages can become. */
export async function suggestAskedCourse({
  askId,
  holdId,
}: {
  askId: string;
  holdId: string | null;
}): Promise<Failure | { outline: Outline; status: "suggested" }> {
  const { ask, input } = await getAsk(askId, "course");
  const { organizationId } = ask;

  const [documents, { company, product }, icons] = await Promise.all([
    loadDocumentPages({ documentIds: input.documentIds, organizationId }),
    readNames({ organizationId, productId: input.productId }),
    listFreeIcons(organizationId),
  ]);

  const picked = pickCoursePages(documents, input.section);
  const { index, pages } = picked;

  if (pages.length === 0) {
    return fail("unreadable");
  }

  const fitting = fitBeside(picked, MOST_PAGES);
  const whole = mapCourse(pages, fitting);
  const beside = whole ? fitting : [];
  const map = whole ?? mapCourse(pages, beside);

  if (!map) {
    return fail("tooMuch");
  }

  const pictures = await openAttachments({ organizationId, pictureIds: input.pictureIds });

  const { data, error } = await safeAsync(() =>
    suggestCompanyLessons({
      analytics: toAnalytics(ask, holdId),
      assertUsable: assertHasLessons,
      company,
      hasBeside: beside.length > 0,
      icons,
      index: index?.text.slice(0, MOST_INDEX) ?? "",
      language: input.language,
      pages: map,
      pictures,
      product,
      task: input.title.trim(),
    }),
  );

  if (error instanceof NoStepsFoundError) {
    return fail("noLesson");
  }

  if (error) {
    throw error;
  }

  return {
    outline: toOutline({ beside, intro: index?.id, pages, suggested: data.data }),
    status: "suggested",
  };
}

/** A line that repeats the title says nothing, so the course has none. */
const isSaying = (line: string, title: string) => normalizeString(line) !== normalizeString(title);

/**
 * The course as its team finds it: every lesson waiting, tied to its page, and no place on the page
 * yet, so nothing anyone can open leads to it. Once, however often it's asked.
 */
export async function saveAskedCourse({
  askId,
  outline: { chapters, icon, leftOut, line, needs, pictures, title: suggested },
}: {
  askId: string;
  outline: Outline;
}): Promise<void> {
  const { ask, input } = await getAsk(askId, "course");
  const { organizationId } = ask;
  const { language, productId } = input;
  const title = suggested || input.title.trim() || (chapters[0]?.title ?? "");
  const lessons = chapters.flatMap((chapter) => chapter.lessons);

  await db.transaction(async (tx) => {
    await lockCourseHome({ homeId: organizationId, transaction: tx });
    await tx.execute(sql`SELECT id FROM brand_draft_asks WHERE id = ${askId}::uuid FOR UPDATE`);

    if ((await findAsk({ id: askId }, tx))?.state !== "reading") {
      return;
    }

    const ids = await newRowIds(tx, chapters.length + lessons.length * 2);
    const takeId = () => ids.shift() ?? crypto.randomUUID();

    const rows = chapters.map((chapter) => ({
      description: "",
      id: takeId(),
      lessons: chapter.lessons.map((lesson) => ({
        description: "",
        id: takeId(),
        skillId: takeId(),
        title: lesson.title,
      })),
      title: chapter.title || title,
    }));

    const context: FixContext = {
      copies: new Map(),
      fixId: askId,
      media: new Map(),
      now: new Date(),
      writer: COMPANY_WRITER,
    };

    await tx
      .insert(tables.courses)
      .values({
        ...companyProvenance(context),
        description: isSaying(line, title) ? line : "",
        format: "core",
        id: askId,
        isPublished: false,
        language,
        normalizedTitle: normalizeString(title),
        organizationId,
        outlineStatus: "completed",
        productId,
        slug: await getAvailableCourseSlug(tx, { home: { organizationId }, language, title }),
        title,
        visibility: "public",
      });

    await insertChapters(tx, {
      chapters: rows,
      context,
      courseId: askId,
      home: {
        language,
        level: FIRST_LEVEL,
        organizationId,
        targetLanguage: null,
        visibility: "public",
      },
    });

    await tx
      .insert(tables.academyCourses)
      .values({
        courseId: askId,
        icon,
        kind: "howTo",
        language,
        needs: needs || null,
        position: null,
        productId,
      });

    const placed = rows.flatMap((chapter) => chapter.lessons);

    await tx
      .insert(tables.lessonSources)
      .values(
        lessons.map(({ pageId, parts }, index) => ({
          articles: parts,
          lessonId: placed[index]?.id ?? "",
          sourceId: pageId,
        })),
      );

    const report = draftReportSchema.parse({
      pages: leftOut,
      pictures: pictures.flatMap(({ pageId, picture }) => {
        const id = input.pictureIds[picture - 1];
        return id ? [{ id, pageId }] : [];
      }),
    });

    await tx
      .update(tables.brandDraftAsks)
      .set({ report, state: "ready" })
      .where(eq(tables.brandDraftAsks.id, askId));
  });

  revalidateCacheTags([brandTeamTag(organizationId)]);
}
