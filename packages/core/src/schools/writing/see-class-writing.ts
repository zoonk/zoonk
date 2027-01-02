import { foundRow } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolRead } from "../access/define-school-capability";
import { readInClassNow } from "../attendance/expected-students";
import { readAssignmentContent } from "../work/assignment-content";
import { readPointLevels } from "./point-levels";
import { stepsSchema } from "./rubric-point";
import { TOP_LEVEL } from "./writing-points";

/** How many texts back a child's last one is looked for. */
const MOST_BEFORE = 20;

const whoSchema = z.array(z.string());

const pointSchema = z.object({
  criterion: z.string(),
  description: z.string(),
  id: uuidSchema(),
  /** Who stands at each step, the lowest first. */
  levels: z.array(z.object({ level: z.int(), personIds: whoSchema })),
  steps: stepsSchema,
  /** Who stands higher than in their own text before, whatever that one was about. */
  upIds: whoSchema,
});

const classWritingSchema = z.object({
  points: z.array(pointSchema),
  /** Read for its points so far. */
  texts: z.int(),
});
export type ClassWriting = z.output<typeof classWritingSchema>;

const READ_WORK = { columns: { decision: true, personId: true, try: true } } as const;

/** How a class wrote one text, point by point. Never an average, and never in an order of students. */
export const seeClassWriting = defineSchoolRead({
  area: "work",
  input: z.strictObject({ assignmentId: uuidSchema() }),
  name: "seeClassWriting",
  needsLessons: true,
  output: classWritingSchema,
  run: async ({ db, now, school }, { assignmentId }) => {
    const { classId, classSubjectId, content, createdAt, givenById, kind, works } = foundRow(
      await db.query.assignments.findFirst({
        where: { id: assignmentId },
        with: { works: READ_WORK },
      }),
    );

    if (kind !== "writing" || !givenById) {
      return { points: [], texts: 0 };
    }

    const { rubric } = readAssignmentContent({ content, kind });
    const keys = new Set(rubric.flatMap(({ key }) => key ?? []));

    const enrollments = await db.query.enrollments.findMany({
      columns: { personId: true },
      where: await readInClassNow({ classId, db, now, school }),
    });

    const inClass = new Set(enrollments.map(({ personId }) => personId));

    const earlier =
      keys.size > 0
        ? await db.query.assignments.findMany({
            limit: MOST_BEFORE,
            orderBy: { createdAt: "desc" },
            where: {
              classSubjectId,
              createdAt: { lt: createdAt },
              givenById: { isNotNull: true },
              kind: "writing",
            },
            with: { works: READ_WORK },
          })
        : [];

    // Oldest first, so each child's own last text is the one that stays.
    const before = earlier
      .toReversed()
      .flatMap((text) =>
        readAssignmentContent({ content: text.content, kind }).rubric.map(({ id, key }) => ({
          key,
          levels: readPointLevels({ rowId: id, works: text.works }),
        })),
      );

    const points = rubric.map(({ criterion, description, id, key, steps }) => {
      const stand = [...readPointLevels({ rowId: id, works })].filter(([who]) => inClass.has(who));

      const was = new Map(
        before.flatMap((point) => (key && point.key === key ? [...point.levels] : [])),
      );

      return {
        criterion,
        description,
        id,
        levels: Array.from({ length: TOP_LEVEL }, (_, index) => ({
          level: index + 1,
          personIds: stand.flatMap(([who, level]) => (level === index + 1 ? [who] : [])),
        })),
        steps,
        upIds: stand.flatMap(([who, level]) => (level > (was.get(who) ?? level) ? [who] : [])),
      };
    });

    const read = new Set(
      points.flatMap(({ levels }) => levels.flatMap(({ personIds }) => personIds)),
    );

    return { points: read.size > 0 ? points : [], texts: read.size };
  },
  target: ({ assignmentId }) => ({ assignment: assignmentId }),
});
