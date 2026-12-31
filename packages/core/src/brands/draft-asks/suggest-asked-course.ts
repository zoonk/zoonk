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
import { toAddressKey } from "../documents/_utils/site-addresses";
import { loadDocumentPages } from "../documents/load-document-pages";
import { mapPages } from "../material/map-pages";
import { type SourcePage, listSections } from "../material/order-pages";
import { type Outline, toOutline } from "../material/to-outline";
import { type Failure, fail, getAsk, readNames, toAnalytics } from "./_utils/ask-place";
import { findAsk } from "./_utils/draft-ask-row";
import { draftReportSchema } from "./contract";

/** Twice the longest course we measured. A whole help center is many courses. */
const MOST_PAGES = 80;
const MOST_INDEX = 6000;
/** Four times the longest course's map, and what a suggestion's price covers. */
const MOST_MAP = 160_000;

type CoursePages = { index: string; pages: SourcePage[] };

type Document = Awaited<ReturnType<typeof loadDocumentPages>>[number];

/** The pages of the course someone picked on a site, and what its own page says of it. */
function pickPages({ base, pages }: Document, picked: string | null): CoursePages {
  const sections = base ? listSections({ base, pages }) : [];

  const section =
    sections.find(({ address }) => picked && toAddressKey(address) === toAddressKey(picked)) ??
    (sections.length === 1 ? sections[0] : undefined);

  if (!section) {
    return { index: "", pages };
  }

  const ids = new Set(section.pageIds);

  const index = pages.find(({ url }) => url && toAddressKey(url) === toAddressKey(section.address));

  return { index: index?.text ?? "", pages: pages.filter(({ id }) => ids.has(id)) };
}

function assertHasLessons({ chapters }: SuggestedCourse): void {
  if (chapters.every(({ lessons }) => lessons.length === 0)) {
    throw new NoStepsFoundError("No page has a lesson in it");
  }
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

  const [documents, { company, product }] = await Promise.all([
    loadDocumentPages({ documentIds: input.documentIds, organizationId }),
    readNames({ organizationId, productId: input.productId }),
  ]);

  const picked = documents.map((document) => pickPages(document, input.section));
  const pages = picked.flatMap((one) => one.pages);

  if (pages.length === 0) {
    return fail("unreadable");
  }

  const map = mapPages(pages);

  if (pages.length > MOST_PAGES || map.length > MOST_MAP) {
    return fail("tooMuch");
  }

  const { data, error } = await safeAsync(() =>
    suggestCompanyLessons({
      analytics: toAnalytics(ask, holdId),
      assertUsable: assertHasLessons,
      company,
      index: picked
        .map(({ index }) => index)
        .filter(Boolean)
        .join("\n\n")
        .slice(0, MOST_INDEX),
      language: input.language,
      pages: map,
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

  return { outline: toOutline({ pages, suggested: data.data }), status: "suggested" };
}

/** A line that repeats the title says nothing, so the course has none. */
const isSaying = (line: string, title: string) => normalizeString(line) !== normalizeString(title);

/**
 * The course as its team finds it: every lesson waiting, tied to its page, and no place on the page
 * yet, so nothing anyone can open leads to it. Once, however often it's asked.
 */
export async function saveAskedCourse({
  askId,
  outline: { chapters, leftOut, line, title: suggested },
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
      .values({ courseId: askId, kind: "howTo", language, position: null, productId });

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
      shots: Object.fromEntries(
        lessons.map(({ pictures }, index) => [placed[index]?.id ?? "", pictures]),
      ),
    });

    await tx
      .update(tables.brandDraftAsks)
      .set({ report, state: "ready" })
      .where(eq(tables.brandDraftAsks.id, askId));
  });

  revalidateCacheTags([brandTeamTag(organizationId)]);
}
