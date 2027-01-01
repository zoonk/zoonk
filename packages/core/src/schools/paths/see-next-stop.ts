import "server-only";
import { foundRow } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { lessonIconSchema } from "../../library/icons/lesson-icon-contract";
import { listSkillPictures } from "../../library/skills/list-skill-pictures";
import { defineSchoolRead } from "../access/define-school-capability";
import { nameLessons } from "../work/name-lessons";
import { findSelfInClass } from "../work/student-in-class";
import { readPathPlace } from "./path-shape";
import { readPaths } from "./read-paths";

const nextStopSchema = z.object({
  assignmentId: z.string(),
  kind: z.enum(["lesson", "practice"]),
  lessonId: z.string().nullable(),
  picture: lessonIconSchema,
  skillId: z.string().nullable(),
  title: z.string(),
});

/** What comes after an activity of a student's path, for its end to go on to. Null for the last, and for any other work. */
export const seeNextStop = defineSchoolRead({
  area: "learning",
  audiences: ["student"],
  complete: async (stop) => {
    const [named] = stop ? await nameLessons([stop]) : [];

    const pictures =
      named?.skillId && !named.picture ? await listSkillPictures([named.skillId]) : null;

    return named
      ? { ...named, picture: pictures?.get(named.skillId ?? "") ?? named.picture }
      : null;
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

    // One they're just ending may not be saved as done yet.
    const next = own?.stops.find((stop) => !stop.isDone && stop.assignmentId !== assignmentId);
    return next ? { ...next, picture: null, title: next.title ?? "" } : null;
  },
  target: ({ assignmentId }) => ({ assignment: assignmentId }),
});
