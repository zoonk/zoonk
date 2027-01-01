import { AcademyCourseKind } from "@zoonk/db/enums";
import { z } from "zod";
import { coverChoiceSchema } from "../../brands/lessons/cover-icons";
import { outlineText, rowsNamedInLesson, toLessonFields } from "./company-outline-fields";
import { type CourseRow, MAX_CHAPTERS, courseProductId, courseWords } from "./course-row";
import { idSchema } from "./fix-handler";
import { writtenScreensFields } from "./lesson-screens/schema";
import {
  pageChapterFields,
  pageTitle,
  rowsNamedInPageChapter,
  toPageChapterFields,
} from "./page-outline";

export const pageCourseFields = z
  .strictObject({
    ...courseWords,
    audience: z.literal("public"),
    chapters: z
      .array(pageChapterFields)
      .min(1)
      .max(MAX_CHAPTERS)
      .optional()
      .meta({
        description:
          "A course: each chapter with its lessons, in order. A lesson is { title, screens }, or { id } for one the page has. One chapter's title shows nowhere",
      }),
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
      .length(1)
      .optional()
      .meta({ description: "One lesson by itself, instead of chapters" }),
    line: outlineText
      .optional()
      .meta({ description: "What someone has by the end of a course, never its title again" }),
    needs: outlineText
      .optional()
      .meta({
        description:
          "What people need before a course, in a sentence: You need Node.js and a free account",
      }),
    originalId: idSchema
      .optional()
      .meta({
        description:
          "The course on the page this one says in another language. It takes its place, kind and product",
      }),
    problemId: idSchema
      .optional()
      .meta({ description: "What people asked that it answers, from list_problems" }),
    productId: courseProductId.optional(),
    title: pageTitle,
  })
  .refine(({ chapters, lessons }) => (chapters === undefined) !== (lessons === undefined), {
    error: "Send lessons with one lesson, or chapters for a course.",
  });

export type PageCourseFields = z.infer<typeof pageCourseFields>;

export function rowsNamedInPageCourse({
  chapters = [],
  lessons = [],
  ...course
}: PageCourseFields) {
  return [
    course,
    lessons.map((lesson) => rowsNamedInLesson(lesson)),
    chapters.map((chapter) => rowsNamedInPageChapter(chapter)),
  ];
}

/** A lesson by itself has one chapter, which says no more than it does. */
const isAlone = ({ chapters: [chapter, another], title, waits }: CourseRow) =>
  !another &&
  !waits &&
  !chapter?.picked &&
  chapter?.lessons.length === 1 &&
  chapter.lessons[0]?.title === title;

/** What was sent, from what was stored of it. */
export function toPageCourseFields(
  row: CourseRow,
  kind: PageCourseFields["kind"],
): PageCourseFields {
  const {
    audience: _audience,
    chapters,
    description: _description,
    line,
    waits: _waits,
    ...course
  } = row;

  const taught = isAlone(row)
    ? {
        lessons: chapters.flatMap(({ lessons }) =>
          lessons.map((lesson) => {
            const { screens = [], title } = toLessonFields(lesson);
            return { screens, title };
          }),
        ),
      }
    : {
        chapters: chapters.map((chapter) =>
          toPageChapterFields({ ...chapter, toFields: toLessonFields }),
        ),
      };

  return { ...course, ...taught, audience: "public", kind, ...(line && { line }) };
}
