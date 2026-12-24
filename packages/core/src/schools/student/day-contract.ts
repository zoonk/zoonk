import { z } from "zod";
import { assignmentKindSchema } from "../work/assignment-kind";
import { mySubjectSchema } from "./list-my-work";

/** What opens something: work that's there, or a lesson the class hasn't opened yet. */
const opensSchema = z.union([
  z.object({ assignmentId: z.string() }),
  z.object({ classSubjectId: z.string(), courseId: z.string(), lessonId: z.string() }),
]);

export const ownSubjectSchema = mySubjectSchema
  .pick({ id: true, key: true, name: true })
  .meta({ id: "OwnSubject" });

export const dayItemSchema = z
  .object({
    dueOn: z.string().nullable(),
    /** The teacher wrote something about it. */
    hasWords: z.boolean(),
    /** False for a test before its time, which is only a day to know about. */
    isOpen: z.boolean(),
    isStarted: z.boolean(),
    key: z.string(),
    kind: assignmentKindSchema,
    minutes: z.number().nullable(),
    opens: opensSchema,
    subject: ownSubjectSchema,
    title: z.string(),
  })
  .meta({ id: "DayItem" });
export type DayItem = z.output<typeof dayItemSchema>;

export const studentDaySchema = z.object({
  /** What the class did on the days they weren't here, in order. Null when nothing is left of it. */
  catchUp: z.array(z.object({ day: z.string(), items: z.array(dayItemSchema) })).nullable(),
  due: z.array(dayItemSchema),
  /** A teacher has the class open on `top` right now, so it comes before anything they missed. */
  isInClass: z.boolean(),
  /** The next lesson of each subject, when there's nothing else to do. */
  next: z.array(dayItemSchema),
  replies: z.array(dayItemSchema),
  tests: z.array(dayItemSchema),
  /** The one thing to do now. */
  top: dayItemSchema.nullable(),
});
export type StudentDay = z.output<typeof studentDaySchema>;
