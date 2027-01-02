import { WRITING_KINDS } from "@zoonk/ai/tasks/schools/writing-task-schema";
import { z } from "zod";
import { lessonIconSchema } from "../../library/icons/lesson-icon-contract";
import { shownNameSchema } from "../day/see-class";
import { localizedSchema } from "../places/place-schema";
import { TEST_WAYS } from "../tests/test-rules";
import { textToReadFirstSchema } from "../writing/text-to-read-first";
import { assignmentKindSchema } from "./assignment-kind";
import { WORK_STATES } from "./given-rows";

const givenSchema = z.object({
  classSubjectId: z.string(),
  dueOn: z.iso.date().nullable(),
  givenOn: z.iso.date(),
  id: z.string(),
  kind: assignmentKindSchema,
  /** Whose title a lesson goes by. */
  lessonId: z.string().nullable(),
  /** The lesson's. Null for work of any other kind, which goes by its kind's. */
  picture: lessonIconSchema,
  subjectKey: z.string(),
  title: z.string(),
});

export const classWorkSchema = z.object({
  className: z.string(),
  /** The school has our lessons, and all that comes with them. */
  hasLessons: z.boolean(),
  languages: z.array(z.string()),
  mayGive: z.boolean(),
  /** The paths some of its students are on, which are theirs and never one by one in the class's work. */
  paths: z.array(
    z
      .object({
        classSubjectId: z.string(),
        /** Students who still have something to do on theirs, in the class's own order. */
        personIds: z.array(z.string()),
      })
      .meta({ id: "SubjectPaths" }),
  ),
  subjects: z.array(z.object({ id: z.string(), key: z.string(), name: localizedSchema })),
  today: z.iso.date(),
  work: z.array(
    givenSchema.extend({
      done: z.int(),
      of: z.int(),
      /** The day it opens, for a test that stays open until `dueOn`. Null for anything else. */
      opensOn: z.iso.date().nullable(),
      /** Students with something only a teacher can read. */
      toCheck: z.int(),
      /** How a class takes a test: on paper, on screens or holding up cards. Null for any other work. */
      way: z.enum(TEST_WAYS).nullable(),
    }),
  ),
});

const saidSchema = z.object({
  personIds: z.array(z.string()),
  /** Null for their own words, which only their page opens. */
  text: z.string().nullable(),
});

export const assignmentSchema = givenSchema.extend({
  /** What a whole room answered to each question at once, by cards or by hands. */
  asked: z.array(z.object({ id: z.string(), of: z.int(), right: z.int(), text: z.string() })),
  /** Nobody opened it yet and it has no grade, so giving it can be undone. */
  canTakeBack: z.boolean(),
  classId: z.string(),
  className: z.string(),
  /** What its day can be changed to. Null where it has none or this person can't. */
  days: z.object({ dueDays: z.array(z.iso.date()), lastDay: z.iso.date() }).nullable(),
  languages: z.array(z.string()),
  mayCheck: z.boolean(),
  /** What a student can be handed in for. */
  mayHandInFor: z.boolean(),
  /** A lesson the whole class was given, which this person can go through with it on its board. */
  mayShow: z.boolean(),
  prompt: z.string().nullable(),
  /** The questions most missed at first, each with what was said instead and who said it. */
  stuck: z.array(
    z.object({
      id: z.string(),
      said: z.array(saidSchema),
      /** What it asks for, when it's a question of the bank. */
      skillId: z.string().nullable(),
      text: z.string(),
    }),
  ),
  students: z.array(
    z.object({
      enrollmentId: z.string(),
      name: shownNameSchema,
      personId: z.string(),
      right: z.int(),
      state: z.enum(WORK_STATES),
      /** They weren't here the day it was given, and haven't done it. */
      wasAway: z.boolean(),
      /** Their latest try. */
      workId: z.string().nullable(),
      wrong: z.int(),
    }),
  ),
  subjectName: localizedSchema,
  /** Null for a text of any kind, and for work that isn't a text. */
  textKind: z.enum(WRITING_KINDS).nullable(),
  /** What a class reads before it writes. */
  texts: z.array(textToReadFirstSchema),
  today: z.iso.date(),
});
