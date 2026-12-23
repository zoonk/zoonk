import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";

const MAX_NAME = 40;

export const classNameSchema = z.string().trim().min(1).max(MAX_NAME);

export const SHIFTS = ["morning", "afternoon", "evening", "fullDay"] as const;
export type Shift = (typeof SHIFTS)[number];
export const shiftSchema = z.enum(SHIFTS);

export const ROOM_THINGS = ["projector", "tablets", "phone"] as const;
export type RoomThing = (typeof ROOM_THINGS)[number];

/** What a plan can count on. An empty `has` is only a board, and none at all is a room nobody described. */
export const roomSchema = z.object({ has: z.array(z.enum(ROOM_THINGS)).optional() });
export type Room = z.infer<typeof roomSchema>;

/**
 * What one subject follows in each grade of its class. A grade that isn't here follows the year's own
 * choice, and `course` is a plain id.
 */
export const subjectGradesSchema = z.array(
  z.strictObject({
    course: uuidSchema().optional(),
    curriculum: z.string().optional().describe("The publisher's id of an official curriculum"),
    grade: z.string(),
    wantsCourse: z.literal(true).optional().describe("It was given before anybody wrote it"),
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
