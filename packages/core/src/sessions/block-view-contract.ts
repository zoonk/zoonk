import { StudyBlockKind, StudyBlockStatus } from "@zoonk/db/enums";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { writingAvailabilitySchema, writingTaskSchema } from "../exams/essays/writing-contract";
import {
  areaIdSchema,
  blockScreenSchema,
  checkpointRefSchema,
  returningLessonSchema,
} from "./block-identity";
import { unitCallBlockSchema } from "./block-payload";
import { WEEKLY_ACTIVITIES } from "./brain-power";
import { studyMapRefSchema } from "./map-review-contract";

const idSchema = uuidSchema();

const checkpointDetails = {
  call: z
    .boolean()
    .meta({ description: "A live call in the language the learner studies, with no questions" }),
  passMark: z.int().min(0),
  timeLimitMinutes: z.int().min(0).nullable(),
  unitCall: unitCallBlockSchema.optional(),
  weeklyActivity: z.enum(WEEKLY_ACTIVITIES).optional(),
};

export const studyCheckpointSchema = z
  .discriminatedUnion("mock", [
    checkpointRefSchema.options[0].extend(checkpointDetails),
    checkpointRefSchema.options[1].extend(checkpointDetails),
  ])
  .meta({ id: "StudyCheckpoint" });

export const lessonGenerationStatusSchema = z
  .enum(["ready", "generating", "notStarted", "failed"])
  .meta({ id: "LessonGenerationStatus" });

const studyBlockLessonSchema = z
  .object({ setAside: z.boolean(), status: lessonGenerationStatusSchema })
  .meta({ id: "StudyBlockLesson" });

export const studyBlockSchema = z
  .object({
    answered: z.number().int().min(0),
    areaId: areaIdSchema
      .nullable()
      .meta({
        description:
          "The area a chapter's \"Practice now\" practices: the chapter's id, or `phase:N` for skills not in a chapter yet. Null for every other block",
      }),
    areas: z
      .array(z.string())
      .meta({
        description:
          "The areas most of a practice block asks about, at most two, as the plan names them. Empty for other blocks",
      }),
    brainPower: z.number().int().min(0).meta({ description: "Brain Power the block earned" }),
    canDo: z.string().nullable().meta({ description: "What the learner will be able to do" }),
    canTestOut: z
      .boolean()
      .meta({
        description:
          "True while this lesson's chapter test is available: it wasn't failed today without a lesson studied in that chapter since. A failed one is available again on the next learner-local day. False for blocks without a lesson chapter",
      }),
    capsules: z.array(
      z.object({
        format: z.enum(["rapidFire", "matchPairs", "swipe"]),
        key: z.string(),
        lessonId: idSchema.nullable(),
        opened: z.boolean(),
        questions: z.number().int().min(0),
        title: z.string(),
      }),
    ),
    chapterId: idSchema
      .nullable()
      .meta({ description: "A chapter whose lesson is written just in time" }),
    checkpoint: studyCheckpointSchema.nullable(),
    estimatedBrainPower: z.number().int().min(0),
    estimatedMinutes: z
      .number()
      .int()
      .min(0)
      .meta({
        description:
          "Personal lesson estimate, rounded when the block is planned. For pending or active mistake practice, the estimate covers the assigned questions that are still playable. Other blocks use their planned duration.",
      }),
    fullReview: z
      .boolean()
      .meta({
        description: "A full review: every topic, in place of a mock the plan doesn't have",
      }),
    goalConnection: z
      .string()
      .nullable()
      .meta({
        description:
          "On a lesson of a goal that asks one narrow question: what the lesson settles in that question. Null otherwise",
      }),
    hasWritingDraft: z
      .boolean()
      .optional()
      .describe(
        "The writing block has nonblank saved text for an admission that has not been graded",
      ),
    id: idSchema,
    kind: z.enum(StudyBlockKind),
    lesson: studyBlockLessonSchema
      .nullable()
      .describe(
        "Saved generation state of the lesson this block teaches. Null when there is no lesson or the response does not read lesson state.",
      ),
    lessonId: idSchema.nullable(),
    maps: z
      .array(studyMapRefSchema)
      .nullable()
      .describe(
        "The ordered mind map deck on the eve of an exam. Pending blocks contain a preview, and started blocks retain their selected deck. Null for other work.",
      ),
    mistakesOnly: z
      .boolean()
      .meta({
        description:
          "A practice block that only fixes the learner's mistakes (their drills, no practice questions), unlike mixed practice",
      }),
    netScored: z
      .boolean()
      .meta({
        description:
          "Practice scored net (a wrong answer cancels a right one, as in Cebraspe exams): statements can be answered with dontKnow to leave them blank. Swipe capsules are scored net on their own",
      }),
    oftenTested: z
      .boolean()
      .meta({
        description: "An exam topic the board asks a lot in past papers: tiles tag it Often tested",
      }),
    opensInPlayer: z
      .boolean()
      .describe("Written work that can navigate to the player before the combined start admits it"),
    patternId: idSchema.nullable(),
    planItemId: idSchema.nullable(),
    planItemKey: z
      .string()
      .nullable()
      .describe("Logical plan work identity; never a database UUID"),
    position: z.number().int().min(0),
    questions: z
      .number()
      .int()
      .min(0)
      .describe(
        "Question count. For pending or active mistake practice, counts only the assigned questions that are still playable.",
      ),
    refresh: z
      .boolean()
      .meta({
        description:
          "Content's \"Review\" (`POST /v1/goals/{goalId}/refresh-practice`): bonus practice on the goal's skills that are fading or due today",
      }),
    reinforcement: z.boolean().meta({ description: "A short lesson before a boss rematch" }),
    returning: returningLessonSchema.nullable(),
    screen: blockScreenSchema.meta({
      description:
        "Where a tap on the block opens it. `session`: the session screen, which plays questions and shows the wait of a lesson not written yet (or not picked yet). `lesson`: the lesson player, since its lesson is written. `challenge`: its own screen (a checkpoint or a mock), on its intro while it hasn't started. `essay`: the writing screen. `mistakesPractice`: mistake practice scoped to this block. `pattern`: the existing pattern drill identified by patternId. `unknown`: a lesson block whose lesson this response didn't check (a block's questions read on their own): ask for its lesson's readiness (`GET /v1/library/lessons/{lessonId}/readiness`) before opening it",
    }),
    status: z.enum(StudyBlockStatus),
    subject: z
      .string()
      .nullable()
      .meta({
        description:
          "The goal's subject the block studies, by its short name (as `GET /v1/goals/{goalId}/syllabus` names it). Null for blocks that mix subjects, and for goals with fewer than two subjects",
      }),
    subjectExtra: z
      .enum(["notice", "optional"])
      .optional()
      .describe(
        "The optional exam study a lesson belongs to, with or without an official guide respectively.",
      ),
    title: z.string().nullable(),
    topics: z
      .array(z.string())
      .meta({
        description:
          "A practice block's topics as the plan names them, most asked first. A practice mixes them, so none of them names it. Empty for other blocks",
      }),
    writingAvailability: writingAvailabilitySchema.optional(),
    writingTask: writingTaskSchema.optional(),
    writingUnit: z
      .enum(["drill", "answer"])
      .optional()
      .describe("The size of this writing block, when it is a writing drill or a whole answer"),
  })
  .meta({ id: "StudyBlock" });
