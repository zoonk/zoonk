import { type TransactionClient, tables } from "@zoonk/db";
import { lockCourseHome } from "@zoonk/db/course-home";
import { isJsonObject } from "@zoonk/utils/json";
import { normalizeString } from "@zoonk/utils/string";
import { z } from "zod";
import { getAvailableCourseSlug } from "../../library/_utils/available-course-slug";
import { findJoinProblem, makeCourseTraining } from "../../teams/trainings/course-training";
import { ONLY_THEIR_PEOPLE, toAudience } from "../_utils/fix-scope";
import { courseArchive } from "./company-content-archive";
import { createHandler } from "./company-create";
import {
  FIRST_LEVEL,
  allocateChapters,
  chapterFields,
  lessonRules,
  outlineText,
  rowsNamedInChapter,
  teamsLessonRules,
  toChapterFields,
  toPrepared,
} from "./company-outline-fields";
import { companyProvenance, insertChapters } from "./company-outline-rows";
import {
  type Company,
  type CourseRow,
  MAX_CHAPTERS,
  courseProductId,
  courseRow,
  courseWords,
} from "./course-row";
import { idSchema } from "./fix-handler";
import { placeOnPage } from "./page-course";
import {
  type PageCourseFields,
  pageCourseFields,
  rowsNamedInPageCourse,
  toPageCourseFields,
} from "./page-course-fields";
import { preparePageCourse } from "./page-course-prepare";

const teamCourseFields = z.strictObject({
  ...courseWords,
  audience: z.literal("team").optional(),
  chapters: z.array(chapterFields).min(1).max(MAX_CHAPTERS),
  description: outlineText,
  productId: courseProductId.optional(),
  trainingId: idSchema
    .optional()
    .meta({
      description:
        "The training this is another language of, from list_trainings. Without it, it's a new one",
    }),
});

type TeamCourseFields = z.infer<typeof teamCourseFields>;

/** Only a team's course has a description, so one sent without an audience is the page's or says so itself. */
const courseFields: z.ZodType<PageCourseFields | TeamCourseFields> = z.preprocess(
  (value) =>
    isJsonObject(value) && ("kind" in value || !("description" in value))
      ? { audience: "public", ...value }
      : value,
  z.discriminatedUnion("audience", [pageCourseFields, teamCourseFields]),
);

async function prepareTeamCourse(
  db: TransactionClient,
  fields: TeamCourseFields,
  { allocated, scope }: Company,
) {
  const { language, trainingId } = fields;

  if (toAudience({ asked: fields.audience, scope }) !== "team") {
    return {
      problem:
        'kind: say why or howTo for the page, or audience: "team" for a course only your team opens.',
    };
  }

  const problem = trainingId && (await findJoinProblem(db, { language, scope, trainingId }));

  if (problem) {
    return { problem };
  }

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
      readers: { language, page: null, scope, targetLanguage: null, teamOnly: true },
    }),
    (chapters): CourseRow => ({ ...fields, audience: "team", chapters }),
  );
}

function toCourseFields(row: CourseRow): PageCourseFields | TeamCourseFields {
  const {
    audience: _audience,
    chapters,
    cover: _cover,
    kind,
    line: _line,
    needs: _needs,
    waits: _waits,
    ...course
  } = row;

  return kind
    ? toPageCourseFields(row, kind)
    : {
        ...course,
        audience: "team",
        chapters: chapters.map((chapter) => toChapterFields(chapter)),
      };
}

export const courseCreate = createHandler({
  fields: courseFields,
  model: "Course",
  named: (fields) => {
    if (fields.audience === "public") {
      return rowsNamedInPageCourse(fields);
    }

    // A training isn't content: `findJoinProblem` checks its id.
    const { chapters, trainingId: _trainingId, ...course } = fields;
    return [course, chapters.map((chapter) => rowsNamedInChapter(chapter))];
  },
  prepare: (db, { allocated, fields, organizationId, scope }) => {
    const company = { allocated, organizationId, scope };

    if (fields.audience !== "public") {
      return prepareTeamCourse(db, fields, company);
    }

    return toAudience({ asked: fields.audience, scope }) === "public"
      ? preparePageCourse(db, fields, company)
      : Promise.resolve({ problem: ONLY_THEIR_PEOPLE });
  },
  row: courseRow,
  rules: `A lesson on the company's page: create: { kind, title, language, cover, lessons: [{ screens }], productId?, problemId?, originalId? }. kind is why or howTo, and describe_changes with guide: why, howTo or code says how to make one: read it first. title is what people get, as they'd say it: "Send an invoice". Its last screen can have action: { label, url }, which opens the product. originalId: the same lesson in another language. A course on the page, lessons in order that add up to one bigger thing: create: { kind, title, line, needs, language, chapters: [{ title, lessons: [{ title, screens } or { id }] }], productId? }. { id } is a lesson the page has, which stays there too. It's on the page once every lesson has its screens; one sent without them waits for Lesson.setScreens, and AcademyCourse.publish then puts the course there. In another language, originalId names the course, and one in each chapter and lesson what it says again. A course only the company's team opens: create: { audience: "team", title, description, language, chapters, productId? }, up to 20 chapters with up to 10 lessons each. ${lessonRules} guide: lesson says how.`,
  table: "courses",
  teams: {
    example: {
      chapters: [
        {
          description: "Get a bike ready for a first ride.",
          lessons: [
            { description: "Set the saddle so your knees don't hurt.", title: "Saddle height" },
          ],
          title: "Before you ride",
        },
      ],
      description: "Everything to do before a first ride.",
      language: "en",
      title: "Your first ride",
    },
    rules: `create: { title, description, language, chapters, trainingId? } adds a course for the company's own people, up to 20 chapters with up to 10 lessons each. Its title says what they'll be able to do: "Give a refund after 30 days". It's a draft: nobody gets it before a person there read every lesson and said yes. ${teamsLessonRules}`,
  },
  toFields: toCourseFields,
  undo: courseArchive.undoCreate,
  unit: (id) => ({ id, kind: "course" }),
  write: async (tx, { id, organizationId, row }, context) => {
    await lockCourseHome({ homeId: organizationId, transaction: tx });
    const visibility = row.audience === "team" ? "private" : "public";
    const { cover, kind, language, needs, originalId, problemId, title, waits } = row;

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
        needs,
        organizationId,
        originalId,
        problemId,
        productId: row.productId,
        waits,
      });
    }

    await makeCourseTraining(tx, {
      courseId: id,
      deciderId: context.deciderId,
      organizationId,
      title,
      trainingId: row.trainingId,
    });
  },
});
