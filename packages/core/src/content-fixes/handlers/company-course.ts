import { type TransactionClient, tables } from "@zoonk/db";
import { lockCourseHome } from "@zoonk/db/course-home";
import { AcademyCourseKind } from "@zoonk/db/enums";
import { isJsonObject } from "@zoonk/utils/json";
import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { normalizeString } from "@zoonk/utils/string";
import { z } from "zod";
import { coverChoiceSchema } from "../../brands/lessons/cover-icons";
import { PAGE_LESSON_LIMITS } from "../../brands/lessons/page-lesson-limits";
import { getAvailableCourseSlug } from "../../library/_utils/available-course-slug";
import { type FixScope } from "../_utils/fix-scope";
import { courseArchive } from "./company-content-archive";
import { createHandler } from "./company-create";
import {
  FIRST_LEVEL,
  allocateChapters,
  chapterFields,
  chapterRow,
  lessonRules,
  outlineText,
  outlineTitle,
  rowsNamedInChapter,
  rowsNamedInLesson,
  toChapterFields,
  toLessonFields,
  toPrepared,
} from "./company-outline-fields";
import { companyProvenance, insertChapters } from "./company-outline-rows";
import { idSchema } from "./fix-handler";
import { writtenScreensFields } from "./lesson-screens/schema";
import {
  answerProblem,
  describeLesson,
  findLessonProduct,
  findOriginal,
  languageProblem,
  placeOnPage,
  roomProblem,
} from "./page-course";

const MAX_CHAPTERS = 20;
const MAX_PAGE_LESSONS = 10;

const pageTitle = outlineTitle.max(PAGE_LESSON_LIMITS.title);
const courseWords = { language: z.enum(SUPPORTED_LOCALES), title: outlineTitle };
const productId = idSchema.meta({ description: "The product it's about, from list_products" });

const NO_COVER =
  "cover: say what stands beside its title: picture, when its first one is a photo, or the name of an icon when it's a screenshot.";

const pageCourseFields = z.strictObject({
  ...courseWords,
  audience: z.literal("public"),
  cover: coverChoiceSchema
    .optional()
    .meta({
      description:
        "What stands beside its title on the page: picture, when its first one is a photo, or one of these thin icons when it's a screenshot. A translation takes the other's",
    }),
  kind: z
    .enum(AcademyCourseKind)
    .meta({
      description:
        "why: why the product is worth it, for someone deciding. howTo: one task, for someone who has it",
    }),
  lessons: z
    .array(
      z.strictObject({
        screens: writtenScreensFields.screens.unwrap(),
        title: pageTitle.optional(),
      }),
    )
    .min(1)
    .max(MAX_PAGE_LESSONS),
  originalId: idSchema
    .optional()
    .meta({
      description:
        "The course on the page this one says in another language. It takes its place, kind and product",
    }),
  problemId: idSchema
    .optional()
    .meta({ description: "What people asked that it answers, from list_problems" }),
  productId: productId.optional(),
  title: pageTitle,
});

const teamCourseFields = z.strictObject({
  ...courseWords,
  audience: z.literal("team"),
  chapters: z.array(chapterFields).min(1).max(MAX_CHAPTERS),
  description: outlineText,
  productId: productId.optional(),
});

type PageCourseFields = z.infer<typeof pageCourseFields>;
type TeamCourseFields = z.infer<typeof teamCourseFields>;

const courseFields: z.ZodType<PageCourseFields | TeamCourseFields> = z.preprocess(
  (value) => (isJsonObject(value) ? { audience: "public", ...value } : value),
  z.discriminatedUnion("audience", [pageCourseFields, teamCourseFields]),
);

const courseRow = z.strictObject({
  ...courseWords,
  audience: z.enum(["public", "team"]).default("public"),
  chapters: z.array(chapterRow).min(1),
  cover: coverChoiceSchema.optional(),
  description: outlineText,
  kind: z.enum(AcademyCourseKind).optional(),
  originalId: idSchema.optional(),
  problemId: idSchema.optional(),
  productId: idSchema.optional(),
});

type CourseRow = z.infer<typeof courseRow>;

type Company = { allocated?: CourseRow; organizationId: string; scope: FixScope };

/**
 * One name and one line for the lesson, its chapter and its course, which people see as one thing. A
 * lesson alone has no other name, since whoever approves it reads only that one.
 */
function toPageChapter({ lessons, title }: PageCourseFields) {
  const isAlone = lessons.length === 1;

  const description = (screens: PageCourseFields["lessons"][number]["screens"]) =>
    describeLesson(screens) || title;

  return {
    description: description(lessons[0]?.screens ?? []),
    lessons: lessons.map((lesson) => ({
      description: description(lesson.screens),
      screens: lesson.screens,
      title: isAlone ? title : (lesson.title ?? title),
    })),
    title,
  };
}

async function preparePageCourse(
  db: TransactionClient,
  fields: PageCourseFields,
  { allocated, organizationId, scope }: Company,
) {
  const { cover, language, lessons, originalId, problemId, ...course } = fields;
  const adds = originalId ? 0 : lessons.length;

  // First, since it also makes two of one language approved at once wait for each other.
  const problem =
    (allocated ? await roomProblem(db, { adds, organizationId }) : null) ??
    (await languageProblem(db, { language, organizationId })) ??
    (problemId ? await answerProblem(db, { language, problemId }) : null) ??
    (originalId || cover ? null : NO_COVER);

  if (problem) {
    return { problem };
  }

  const original = originalId
    ? await findOriginal(db, { language, lessonCount: lessons.length, originalId })
    : fields;

  if ("problem" in original) {
    return original;
  }

  const { kind } = original;

  const product = await findLessonProduct(db, { organizationId, productId: original.productId });

  if ("problem" in product) {
    return product;
  }

  const chapter = toPageChapter(fields);

  return toPrepared(
    await allocateChapters(db, {
      allocated: allocated?.chapters,
      chapters: [chapter],
      readers: { language, page: kind, scope, targetLanguage: null, teamOnly: false },
    }),
    (chapters): CourseRow => ({
      ...course,
      chapters,
      ...(cover && !originalId && { cover }),
      description: chapter.description,
      kind,
      language,
      ...(originalId && { originalId }),
      ...(problemId && { problemId }),
      productId: product.id,
    }),
  );
}

async function prepareTeamCourse(
  db: TransactionClient,
  fields: TeamCourseFields,
  { allocated, scope }: Company,
) {
  const product = fields.productId
    ? await db.query.products.findFirst({
        columns: { archivedAt: true },
        where: { id: fields.productId },
      })
    : null;

  if (product?.archivedAt) {
    return { problem: "That product is archived. Restore it, or leave productId out." };
  }

  return toPrepared(
    await allocateChapters(db, {
      allocated: allocated?.chapters,
      chapters: fields.chapters,
      readers: {
        language: fields.language,
        page: null,
        scope,
        targetLanguage: null,
        teamOnly: true,
      },
    }),
    (chapters): CourseRow => ({ ...fields, chapters }),
  );
}

function toCourseFields(row: CourseRow): PageCourseFields | TeamCourseFields {
  const {
    audience: _audience,
    chapters,
    description,
    kind,
    originalId,
    problemId,
    ...course
  } = row;

  return kind
    ? {
        ...course,
        audience: "public",
        kind,
        lessons: chapters.flatMap(({ lessons }) =>
          lessons.map((lesson) => {
            const { screens = [], title } = toLessonFields(lesson);
            return { screens, title };
          }),
        ),
        ...(originalId && { originalId }),
        ...(problemId && { problemId }),
      }
    : {
        ...course,
        audience: "team",
        chapters: chapters.map((chapter) => toChapterFields(chapter)),
        description,
      };
}

export const courseCreate = createHandler({
  fields: courseFields,
  model: "Course",
  named: (fields) => {
    if (fields.audience === "public") {
      const { lessons, ...course } = fields;
      return [course, lessons.map((lesson) => rowsNamedInLesson(lesson))];
    }

    const { chapters, ...course } = fields;
    return [course, chapters.map((chapter) => rowsNamedInChapter(chapter))];
  },
  prepare: (db, { allocated, fields, organizationId, scope }) => {
    const company = { allocated, organizationId, scope };

    return fields.audience === "public"
      ? preparePageCourse(db, fields, company)
      : prepareTeamCourse(db, fields, company);
  },
  row: courseRow,
  rules: `A lesson on the company's page: create: { kind, title, language, cover, lessons: [{ screens }], productId?, problemId?, originalId? }. kind is why or howTo, and describe_changes with guide: why, howTo or code says how to make one: read it first. title is what people get, as they'd say it: "Send an invoice". Its last screen can have action: { label, url }, which opens the product. Send one lesson; more than one, each with its own title, only when someone has to take them in order. originalId: the same lesson in another language. A course only the company's team opens: create: { audience: "team", title, description, language, chapters, productId? }, up to 20 chapters with up to 10 lessons each. ${lessonRules} guide: lesson says how.`,
  table: "courses",
  toFields: toCourseFields,
  undo: courseArchive.undoCreate,
  unit: (id) => ({ id, kind: "course" }),
  write: async (tx, { id, organizationId, row }, context) => {
    await lockCourseHome({ homeId: organizationId, transaction: tx });
    const visibility = row.audience === "team" ? "private" : "public";
    const { cover, kind, language, originalId, problemId, title } = row;

    await tx.insert(tables.courses).values({
      ...companyProvenance(context),
      description: row.description,
      format: "core",
      id,
      // It's on the company's page, and never a course someone starts from zoonk.com's catalog.
      isPublished: false,
      language,
      normalizedTitle: normalizeString(title),
      organizationId,
      outlineStatus: "completed",
      productId: row.productId,
      slug: await getAvailableCourseSlug(tx, { home: { organizationId }, language, title }),
      title,
      visibility,
    });

    await insertChapters(tx, {
      chapters: row.chapters,
      context,
      courseId: id,
      home: { language, level: FIRST_LEVEL, organizationId, targetLanguage: null, visibility },
    });

    if (kind && row.productId) {
      await placeOnPage(tx, {
        cover,
        id,
        kind,
        language,
        organizationId,
        originalId,
        problemId,
        productId: row.productId,
      });
    }
  },
});
