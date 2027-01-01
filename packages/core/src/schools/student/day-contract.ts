import { z } from "zod";
import { lessonIconSchema } from "../../library/icons/lesson-icon-contract";
import { assignmentKindSchema } from "../work/assignment-kind";
import { mySubjectSchema } from "./list-my-work";

/** What opens something: work that's there, how a test went, or a lesson the class hasn't opened yet. */
const opensSchema = z.union([
  z.object({ assignmentId: z.string() }),
  z.object({ resultsOf: z.string() }),
  z.object({ classSubjectId: z.string(), courseId: z.string(), lessonId: z.string() }),
]);

export const ownSubjectSchema = mySubjectSchema
  .pick({ id: true, key: true, language: true, name: true })
  .meta({ id: "OwnSubject" });

export const dayItemSchema = z
  .object({
    dueOn: z.string().nullable(),
    /** The teacher wrote something about it. */
    hasWords: z.boolean(),
    /** A test they handed in and may take again. */
    isAgain: z.boolean(),
    /** A test they weren't here for that isn't on their screen: it's between them and their teacher. */
    isMissed: z.boolean(),
    /** False for a test there's nothing to press on, such as one before its time or on paper. */
    isOpen: z.boolean(),
    isStarted: z.boolean(),
    key: z.string(),
    kind: assignmentKindSchema,
    minutes: z.number().nullable(),
    opens: opensSchema,
    /** The day it opens, for a test that stays open until `dueOn`. Null for anything else. */
    opensOn: z.string().nullable(),
    /**
     * Set for a path of theirs, which is one thing to do however many activities it has: this is the next of them, under
     * the name and the picture of what the path is for.
     */
    path: z.object({ done: z.int(), of: z.int() }).nullable(),
    /** The lesson's, or of what a path is for. Null for anything else, which goes by its kind's. */
    picture: lessonIconSchema,
    subject: ownSubjectSchema,
    title: z.string(),
  })
  .meta({ id: "DayItem" });
export type DayItem = z.output<typeof dayItemSchema>;

/** A class they weren't in: what it was about, and what was on the board. */
const missedClassSchema = z
  .object({
    /** By name, each opened with the session's id. */
    photos: z.array(z.string()),
    picture: lessonIconSchema,
    sessionId: z.string(),
    subject: ownSubjectSchema,
    title: z.string().nullable(),
  })
  .meta({ id: "MissedClass" });
export type MissedClass = z.output<typeof missedClassSchema>;

/** What there is to do, in everything they're taught or in one subject. */
export const studentDaySchema = z
  .object({
    /** What the class did on the days they weren't here, in order. Null when nothing is left of it. */
    catchUp: z
      .array(
        z.object({
          /** What there's only to look at. */
          classes: z.array(missedClassSchema),
          day: z.string(),
          items: z.array(dayItemSchema),
        }),
      )
      .nullable(),
    due: z.array(dayItemSchema),
    /** A teacher has the class open on `top` right now, so it comes before anything they missed. */
    isInClass: z.boolean(),
    /** The next lesson of each subject, when there's nothing else to do. */
    next: z.array(dayItemSchema),
    replies: z.array(dayItemSchema),
    /** The languages they learn at their own pace. What's next in one is asked of the language itself. */
    speaking: z.array(z.object({ courseId: z.string(), subject: ownSubjectSchema })),
    tests: z.array(dayItemSchema),
    /** The one thing to do now. */
    top: dayItemSchema.nullable(),
  })
  .meta({ id: "StudentDay" });
export type StudentDay = z.output<typeof studentDaySchema>;
