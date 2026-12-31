import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { ROOM_THINGS } from "./room-things";

const MAX_NAME = 40;

export const classNameSchema = z.string().trim().min(1).max(MAX_NAME);

const SHIFTS = ["morning", "afternoon", "evening", "fullDay"] as const;
export const shiftSchema = z.enum(SHIFTS);

/** What a plan can count on. An empty `has` is only a board, and none at all is a room nobody described. */
export const roomThingSchema = z.enum(ROOM_THINGS).meta({ id: "RoomThing" });
export const roomSchema = z.object({ has: z.array(roomThingSchema).optional() });

/**
 * What was picked for one subject in each grade of its class. A grade that isn't here follows the year's own
 * choice, and learns from the course its curriculum has.
 */
export const subjectGradesSchema = z.array(
  z.strictObject({
    course: uuidSchema().optional().describe("One of Zoonk's own courses, as a plain id"),
    curriculum: z.string().optional().describe("The publisher's id of an official curriculum"),
    gift: uuidSchema().optional().describe("The press that added the course, which Undo names"),
    grade: z.string(),
    language: z
      .strictObject({
        check: z.boolean(),
        from: z.string(),
        stage: z.literal("youngTeens").nullable(),
        suggest: z.int().optional(),
        to: z.string(),
      })
      .optional(),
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
