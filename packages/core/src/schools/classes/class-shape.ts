import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";

const MAX_NAME = 40;

export const classNameSchema = z.string().trim().min(1).max(MAX_NAME);

const SHIFTS = ["morning", "afternoon", "evening", "fullDay"] as const;
export const shiftSchema = z.enum(SHIFTS);

const ROOM_THINGS = ["projector", "tablets", "phone"] as const;

/** What a plan can count on. An empty `has` is only a board, and none at all is a room nobody described. */
export const roomThingSchema = z.enum(ROOM_THINGS).meta({ id: "RoomThing" });
export const roomSchema = z.object({ has: z.array(roomThingSchema).optional() });

/**
 * What one subject follows in each grade of its class. A grade that isn't here follows the year's own
 * choice, and `course` is a plain id.
 */
/** What one grade of a subject learns from. */
const heldCourseSchema = z.strictObject({
  course: uuidSchema().optional(),
  wantsCourse: z.literal(true).optional().describe("It was given before anybody wrote it"),
});

export const subjectGradesSchema = z.array(
  heldCourseSchema.extend({
    curriculum: z.string().optional().describe("The publisher's id of an official curriculum"),
    /** The press that gave it what it has, and what it had before. The next change of it writes over this. */
    gift: z
      .strictObject({ id: uuidSchema(), isNewSubject: z.boolean(), was: heldCourseSchema })
      .optional(),
    grade: z.string(),
  }),
);
export type SubjectGrades = z.infer<typeof subjectGradesSchema>;

const COURSE_SUBJECT = "course:";

/** A course that teaches none of the place's subjects is a subject of its own in the class. */
export function toCourseSubject(courseId: string): string {
  return `${COURSE_SUBJECT}${courseId}`;
}

export function getSubjectCourse(subjectKey: string): string | null {
  return subjectKey.startsWith(COURSE_SUBJECT) ? subjectKey.slice(COURSE_SUBJECT.length) : null;
}
