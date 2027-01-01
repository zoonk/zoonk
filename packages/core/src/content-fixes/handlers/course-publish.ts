import { type TransactionClient, eq, foundRow, tables } from "@zoonk/db";
import { lockCourseHome } from "@zoonk/db/course-home";
import { z } from "zod";
import { findLastPlace } from "../../brands/academy/last-place";
import { findCourseGap } from "../../brands/courses/_utils/course-gap";
import { nameAddresses } from "../../brands/courses/_utils/name-addresses";
import { type Resolution, refuse } from "../_utils/resolved-change";
import { NOT_ON_PAGE } from "./academy-course";
import { defineFixHandler, idSchema } from "./fix-handler";

const MODEL = "AcademyCourse";

type Op = "publish" | "unpublish";

/** `position` is the place it had, so an undo that's undone puts it there again. */
type Proposed = { id: string; position?: number };

type Stored<Operation extends Op> = Proposed & {
  model: typeof MODEL;
  op: Operation;
  organizationId: string;
};

async function resolve<Operation extends Op>(
  db: TransactionClient,
  { id, op, position }: Proposed & { op: Operation },
): Promise<Resolution<Stored<Operation>>> {
  const place = await db.query.academyCourses.findFirst({
    where: { course: { archivedAt: { isNull: true } }, courseId: id },
    with: { course: { columns: { organizationId: true } } },
  });

  const organizationId = place?.course.organizationId;

  if (!organizationId || !(place.kind ?? place.originalId)) {
    return refuse(NOT_ON_PAGE);
  }

  if ((place.position !== null) === (op === "publish")) {
    return refuse(op === "publish" ? "It's published already." : "It isn't published.");
  }

  const gap = op === "publish" ? await findCourseGap(db, id) : null;
  const had = place.position ?? position;

  return gap
    ? refuse(gap.problem)
    : {
        effects: [],
        ok: true,
        stored: {
          id,
          model: MODEL,
          op,
          organizationId,
          ...(had !== undefined && { position: had }),
        },
        unit: { id, kind: "course" },
      };
}

function publishHandler<Operation extends Op>(op: Operation, rules?: string) {
  return defineFixHandler<typeof MODEL, Proposed, Stored<Operation>>({
    apply: async (tx, { id, organizationId, position }) => {
      await lockCourseHome({ homeId: organizationId, transaction: tx });
      const next = position ?? (await findLastPlace(tx, organizationId)) + 1;

      if (op === "publish") {
        await nameAddresses(tx, { courseId: id, organizationId });
      }

      foundRow(
        await tx
          .update(tables.academyCourses)
          .set({
            // It's news from the day people can open it, not from the day its team began it.
            ...(op === "publish" &&
              position === undefined && { createdAt: new Date(), hiddenAt: null }),
            position: op === "publish" ? next : null,
          })
          .where(eq(tables.academyCourses.courseId, id))
          .returning({ courseId: tables.academyCourses.courseId }),
      );
    },
    audience: "company",
    model: MODEL,
    op,
    proposal: rules
      ? {
          rules: `{ model: "${MODEL}", id, ${op}: true }. ${rules}`,
          schema: z
            .strictObject({ id: idSchema, model: z.literal(MODEL), [op]: z.literal(true) })
            .transform(({ id }) => ({ id: idSchema.parse(id) })),
        }
      : undefined,
    resolve: (db, proposed) => resolve(db, { ...proposed, op }),
    revert: (db, { id, position }) =>
      resolve(db, { id, op: op === "publish" ? "unpublish" : "publish", position }),
    stored: z.object({
      id: idSchema,
      model: z.literal(MODEL),
      op: z.literal(op),
      organizationId: idSchema,
      position: z.int().optional(),
    }),
    table: "courses",
    targets: ({ id }) => [{ id, model: MODEL, part: "published" }],
    toProposed: ({ id, position }) => ({ id, ...(position !== undefined && { position }) }),
  });
}

export const coursePublish = publishHandler(
  "publish",
  "Puts a course on the page once each of its lessons has its screens, after the lessons there. Until then nobody finds it.",
);

/** What undoes it. A course people found already is hidden instead. */
export const courseUnpublish = publishHandler("unpublish");
