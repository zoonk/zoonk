import "server-only";
import { foundRow } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { toIdKey } from "../../library/_utils/shared-rows";
import { lessonIconSchema } from "../../library/icons/lesson-icon-contract";
import { listSkillPictures } from "../../library/skills/list-skill-pictures";
import { defineSchoolRead } from "../access/define-school-capability";
import { nameLessons } from "../work/name-lessons";
import { findSelfInClass } from "../work/student-in-class";
import { readPathPlace } from "./path-shape";
import { readPaths } from "./read-paths";

const nextStopSchema = z.object({
  /** Null after the last one. */
  next: z
    .object({
      assignmentId: z.string(),
      kind: z.enum(["lesson", "practice"]),
      lessonId: z.string().nullable(),
      picture: lessonIconSchema,
      /** What a practice is on. */
      skillId: z.string().nullable(),
      title: z.string(),
    })
    .meta({ id: "NextStop" })
    .nullable(),
});

/** What comes after an activity of a student's path, for its end to go on to. Null for work that's on no path. */
export const seeNextStop = defineSchoolRead({
  area: "learning",
  audiences: ["student"],
  complete: async (seen) => {
    if (!seen?.next) {
      return seen;
    }

    const { skillId } = seen.next;

    const [[named], pictures] = await Promise.all([
      nameLessons([seen.next]),
      listSkillPictures(toIdKey([skillId])),
    ]);

    return named
      ? { next: { ...named, picture: named.picture ?? pictures.get(skillId ?? "") ?? null } }
      : seen;
  },
  input: z.strictObject({ assignmentId: uuidSchema() }),
  isOnPhone: true,
  name: "seeNextStop",
  needsLessons: true,
  output: nextStopSchema.nullable(),
  run: async (given, { assignmentId }) => {
    const { db } = given;
    const found = await findSelfInClass(given);

    const assignment = foundRow(
      await db.query.assignments.findFirst({
        columns: { classId: true, path: true },
        where: { id: assignmentId },
      }),
    );

    const place = readPathPlace(assignment);

    if (!found || !place) {
      return null;
    }

    const paths = await readPaths({
      classId: assignment.classId,
      db,
      enrollmentIds: [found.student.id],
    });

    const own = paths.find(({ id }) => id === place.id);

    // The one it's asked from may be ending right now, and not be saved as done yet.
    const next = own?.stops.find((stop) => !stop.isDone && stop.assignmentId !== assignmentId);
    return { next: next ? { ...next, picture: null, title: next.title ?? "" } : null };
  },
  target: ({ assignmentId }) => ({ assignment: assignmentId }),
});
