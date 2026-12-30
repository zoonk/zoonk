import { type TransactionClient, eq, foundRow, tables } from "@zoonk/db";
import { normalizeString } from "@zoonk/utils/string";
import { z } from "zod";
import { type Resolution, refuse } from "../_utils/resolved-change";
import { outlineTitle } from "./company-outline-fields";
import { defineFixHandler, idSchema } from "./fix-handler";
import { renameOnlyLesson } from "./page-course";
import { changesField, sharedRowHandler } from "./shared-row";

const MODEL = "AcademyCourse";

const NOT_ON_PAGE =
  "This course was never on the page. A lesson there is made for it: describe_changes says how, with guide howTo or why.";

const wordFields = {
  title: outlineTitle,
  topicId: idSchema
    .nullable()
    .meta({ description: "The BrandTopic people find it under, or null for none" }),
};

/** A course and every translation of it stand in one place, on one of its own page's topics. */
async function topicProblem(
  db: TransactionClient,
  { id, topicId }: { id: string; topicId: string | null },
): Promise<string | null> {
  const course = await db.query.courses.findFirst({ where: { id }, with: { academyCourse: true } });
  const originalId = course?.academyCourse?.originalId;

  if (originalId) {
    return `This is a translation. Name the course it comes from: ${originalId}.`;
  }

  const topic =
    topicId && course?.organizationId
      ? await db.query.brandTopics.findFirst({
          where: { id: topicId, organizationId: course.organizationId },
        })
      : null;

  return topicId && !topic ? `No BrandTopic with id ${topicId}.` : null;
}

export const academyCourseSet = sharedRowHandler({
  audience: "everyone",
  fields: wordFields,
  load: async (db, id) => {
    const course = await db.query.courses.findFirst({
      where: { id },
      with: { academyCourse: true },
    });

    return (
      course && {
        problem: course.academyCourse ? undefined : NOT_ON_PAGE,
        row: { title: course.title, topicId: course.brandTopicId },
        unit: { id, kind: "course" },
      }
    );
  },
  model: MODEL,
  named: ({ topicId }) => topicId,
  rules:
    "A lesson on the company's page, by its course id: its title, in its own language, and the topic it's on, which the course in the page's main language decides for every one. Its address never changes, so a printed link keeps working. Its screens change with Lesson.",
  table: "courses",
  validate: async (row, next, { db, id }) =>
    changesField({ next, row }, "topicId")
      ? topicProblem(db, { id, topicId: wordFields.topicId.parse(next.topicId ?? null) })
      : null,
  write: async (tx, id, values) => {
    const { title, topicId } = z.object(wordFields).partial().parse(values);

    foundRow(
      await tx
        .update(tables.courses)
        .set({
          // No model's anymore, as for any part people wrote.
          ...(title && {
            model: null,
            normalizedTitle: normalizeString(title),
            promptVersion: null,
            title,
          }),
          ...(topicId !== undefined && { brandTopicId: topicId }),
        })
        .where(eq(tables.courses.id, id))
        .returning({ id: tables.courses.id }),
    );

    if (title) {
      await renameOnlyLesson(tx, {
        courseId: id,
        title: { normalizedTitle: normalizeString(title), title },
      });
    }
  },
});

type Op = "hide" | "show";
type Shown<Operation extends Op> = { id: string; model: typeof MODEL; op: Operation };

/** A course where it stands on the page, or why it can't be shown or hidden. */
async function resolveShown<Operation extends Op>(
  db: TransactionClient,
  { id, op }: { id: string; op: Operation },
): Promise<Resolution<Shown<Operation>>> {
  const course = await db.query.courses.findFirst({ where: { id }, with: { academyCourse: true } });

  if (!course?.organizationId || course.archivedAt) {
    return refuse(`No course with id ${id}.`);
  }

  const { academyCourse: place } = course;

  if (!place) {
    return refuse(NOT_ON_PAGE);
  }

  if (place.originalId) {
    return refuse(`This is a translation. Name the course it comes from: ${place.originalId}.`);
  }

  if ((place.hiddenAt !== null) === (op === "hide")) {
    return refuse(op === "hide" ? "It's hidden already." : "It's on the page already.");
  }

  return { effects: [], ok: true, stored: { id, model: MODEL, op }, unit: { id, kind: "course" } };
}

function shownHandler<Operation extends Op>(op: Operation, rules: string) {
  return defineFixHandler<typeof MODEL, { id: string }, Shown<Operation>>({
    apply: async (tx, { id }, { now }) => {
      foundRow(
        await tx
          .update(tables.academyCourses)
          .set({ hiddenAt: op === "hide" ? now : null })
          .where(eq(tables.academyCourses.courseId, id))
          .returning({ courseId: tables.academyCourses.courseId }),
      );
    },
    audience: "company",
    model: MODEL,
    op,
    proposal: {
      rules: `{ model: "${MODEL}", id, ${op}: true }. ${rules}`,
      schema: z
        .strictObject({ id: idSchema, model: z.literal(MODEL), [op]: z.literal(true) })
        .transform(({ id }) => ({ id: idSchema.parse(id) })),
    },
    resolve: (db, { id }) => resolveShown(db, { id, op }),
    revert: (db, { id }) => resolveShown(db, { id, op: op === "hide" ? "show" : "hide" }),
    stored: z.object({ id: idSchema, model: z.literal(MODEL), op: z.literal(op) }),
    table: "courses",
    targets: ({ id }) => [{ id, model: MODEL, part: "hidden" }],
    toProposed: ({ id }) => ({ id }),
  });
}

export const academyCourseHide = shownHandler(
  "hide",
  "It leaves the page in every language, and people who started it keep it.",
);

export const academyCourseShow = shownHandler("show", "A hidden lesson goes back to its place.");
