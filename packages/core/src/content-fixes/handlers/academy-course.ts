import { type TransactionClient, eq, foundRow, tables } from "@zoonk/db";
import { normalizeString } from "@zoonk/utils/string";
import { z } from "zod";
import { placeCourse, placeProblem } from "../../brands/academy/place-course";
import { PAGE_LIMITS } from "../../brands/pages/page-limits";
import { type Resolution, refuse } from "../_utils/resolved-change";
import { outlineTitle } from "./company-outline-fields";
import { defineFixHandler, idSchema } from "./fix-handler";
import { sharedRowHandler } from "./shared-row";

const MODEL = "AcademyCourse";
const NOT_ON_PAGE = "This course was never on the page. Put it there with show first.";

const wordFields = {
  line: z
    .string()
    .trim()
    .min(1)
    .max(PAGE_LIMITS.line)
    .meta({ description: "The first useful thing it teaches, given away under its title" }),
  title: outlineTitle,
};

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
        row: { line: course.academyCourse?.line ?? null, title: course.title },
        unit: { id, kind: "course" },
      }
    );
  },
  model: MODEL,
  rules:
    "A course on the company's page, by its course id: its title and the line under it, in its own language. Its address never changes, so a printed link keeps working. Its lessons change with Chapter and Lesson.",
  table: "courses",
  write: async (tx, id, values) => {
    const { line, title } = z.object(wordFields).partial().parse(values);

    foundRow(
      await tx
        .update(tables.courses)
        .set({
          ...(title && { normalizedTitle: normalizeString(title), title }),
          ...(line && { description: line }),
          // No model's anymore, as for any part people wrote.
          model: null,
          promptVersion: null,
        })
        .where(eq(tables.courses.id, id))
        .returning({ id: tables.courses.id }),
    );

    if (line) {
      foundRow(
        await tx
          .update(tables.academyCourses)
          .set({ line })
          .where(eq(tables.academyCourses.courseId, id))
          .returning({ courseId: tables.academyCourses.courseId }),
      );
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

  const { academyCourse: place, organizationId } = course;

  if (place?.originalId) {
    return refuse(`This is a translation. Name the course it comes from: ${place.originalId}.`);
  }

  if (!place) {
    const isTheirs = course.visibility === "public" && course.userId === null;

    const problem = isTheirs
      ? await placeProblem(db, { ...course, organizationId })
      : "Only your team can open this course.";

    if (op === "hide" || problem) {
      return refuse(problem ?? NOT_ON_PAGE);
    }
  } else if ((place.hiddenAt !== null) === (op === "hide")) {
    return refuse(op === "hide" ? "It's hidden already." : "It's on the page already.");
  }

  return { effects: [], ok: true, stored: { id, model: MODEL, op }, unit: { id, kind: "course" } };
}

function shownHandler<Operation extends Op>(op: Operation, rules: string) {
  return defineFixHandler<typeof MODEL, { id: string }, Shown<Operation>>({
    apply: async (tx, { id }, { now }) => {
      const course = foundRow(
        await tx.query.courses.findFirst({ where: { id }, with: { academyCourse: true } }),
      );

      if (course.academyCourse) {
        const hiddenAt = op === "hide" ? now : null;

        foundRow(
          await tx
            .update(tables.academyCourses)
            .set({ hiddenAt })
            .where(eq(tables.academyCourses.courseId, id))
            .returning({ courseId: tables.academyCourses.courseId }),
        );
      } else if (course.organizationId) {
        await placeCourse(tx, { ...course, organizationId: course.organizationId });
      }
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

export const academyCourseShow = shownHandler(
  "show",
  "A hidden course goes back to its place. One of your public courses that was never on the page, such as the answer to a customer's problem, goes last in the first group.",
);
