import { type TransactionClient, eq, foundRow, matching, tables } from "@zoonk/db";
import { normalizeString } from "@zoonk/utils/string";
import { z } from "zod";
import { toCourseLine } from "../../brands/lessons/_utils/course-line";
import { OWN_PICTURE, coverChoiceSchema } from "../../brands/lessons/cover-icons";
import { NOT_BY_COMPANY } from "../../library/courses/whole-course";
import { type Resolution, refuse } from "../_utils/resolved-change";
import { outlineText, outlineTitle } from "./company-outline-fields";
import { defineFixHandler, idSchema } from "./fix-handler";
import { renameOnlyLesson, toIcon } from "./page-course";
import { pressProposal } from "./press-proposal";
import { changesField, sharedRowHandler } from "./shared-row";

const MODEL = "AcademyCourse";

export const NOT_ON_PAGE =
  "This course was never on the page. A lesson there is made for it: describe_changes says how, with guide howTo or why.";

const cardFields = {
  cover: coverChoiceSchema.meta({
    description:
      "What stands beside its title: picture, when its first one is a photo, or a thin icon's name",
  }),
  line: outlineText
    .nullable()
    .meta({
      description:
        "What someone has by the end of a course, never its title again, or null for none",
    }),
  needs: outlineText
    .nullable()
    .meta({
      description:
        "What people need before a course, in a sentence: You need Node.js and a free account. Or null for nothing",
    }),
  title: outlineTitle,
  topicId: idSchema
    .nullable()
    .meta({ description: "The BrandTopic people find it under, or null for none" }),
};

const cardSchema = z.object(cardFields).partial();

type Rows = Parameters<typeof changesField>[0];

/** A course and every translation of it stand in one place, on one topic and under one cover. */
async function placeProblem(
  db: TransactionClient,
  { id, rows }: { id: string; rows: Rows },
): Promise<string | null> {
  const { topicId } = cardSchema.parse(rows.next);
  const isMoved = changesField(rows, "topicId");

  if (!isMoved && !changesField(rows, "cover")) {
    return null;
  }

  const course = await db.query.courses.findFirst({ where: { id }, with: { academyCourse: true } });
  const originalId = course?.academyCourse?.originalId;

  if (originalId) {
    return `This is a translation. Name the course it comes from: ${originalId}.`;
  }

  const topic =
    isMoved && topicId && course?.organizationId
      ? await db.query.brandTopics.findFirst({
          where: { id: topicId, organizationId: course.organizationId },
        })
      : null;

  return isMoved && topicId && !topic ? `No BrandTopic with id ${topicId}.` : null;
}

export const academyCourseSet = sharedRowHandler({
  audience: "everyone",
  fields: cardFields,
  load: async (db, id) => {
    const course = await db.query.courses.findFirst({
      where: { id },
      with: { academyCourse: { with: { original: true } } },
    });

    const place = course?.academyCourse?.original ?? course?.academyCourse;

    return (
      course && {
        problem: course.academyCourse ? undefined : NOT_ON_PAGE,
        row: {
          cover: place?.icon ?? OWN_PICTURE,
          line: toCourseLine(course),
          needs: course.academyCourse?.needs ?? null,
          title: course.title,
          topicId: course.brandTopicId,
        },
        unit: { id, kind: "course" },
      }
    );
  },
  model: MODEL,
  named: ({ topicId }) => topicId,
  rules:
    "A lesson on the company's page, by its course id: its title, and a course's line and what people need before it, in its own language, and the topic it's on and its cover, which the course in the page's main language decides for every one. Its address never changes, so a printed link keeps working. Its screens change with Lesson.",
  table: "courses",
  validate: (row, next, { db, id }) => placeProblem(db, { id, rows: { next, row } }),
  write: async (tx, id, values) => {
    const { cover, line, needs, title, topicId } = cardSchema.parse(values);

    if (cover || needs !== undefined) {
      foundRow(
        await tx
          .update(tables.academyCourses)
          .set({ ...(cover && { icon: toIcon(cover) }), needs })
          .where(eq(tables.academyCourses.courseId, id))
          .returning({ courseId: tables.academyCourses.courseId }),
      );
    }

    if (title || line !== undefined || topicId !== undefined) {
      const course = foundRow(await tx.query.courses.findFirst({ where: { id } }));

      foundRow(
        await tx
          .update(tables.courses)
          .set({
            ...(title && { normalizedTitle: normalizeString(title), title }),
            // Its old title, which stands for no line, would read as one under a new title.
            description: line === undefined ? toCourseLine(course) : line,
            ...(topicId !== undefined && { brandTopicId: topicId }),
          })
          .where(eq(tables.courses.id, id))
          .returning({ id: tables.courses.id }),
      );
    }

    if (title) {
      // No model's anymore, as for any part people wrote. A course the company wrote stays its own.
      await tx
        .update(tables.courses)
        .set({ model: null, promptVersion: null })
        .where(matching.courses({ ...NOT_BY_COMPANY, id }));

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

  if (place.position === null) {
    return refuse("It isn't on the page yet. AcademyCourse.publish puts it there.");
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
    proposal: pressProposal({ model: MODEL, op, rules }),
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
