import { trueFalseLabelsSchema } from "@zoonk/core/library/exams/true-false-labels";
import {
  alternativeStudyBlockPositionSchema,
  studyBlockSchema,
} from "@zoonk/core/sessions/block-view-contract";
import { questionAnswerSchema } from "@zoonk/core/sessions/completion-contract";
import { studyNextHoldSchema } from "@zoonk/core/sessions/completion-queue-contract";
import { missionSchema } from "@zoonk/core/sessions/mission-contract";
import { sessionMinutesSchema } from "@zoonk/core/sessions/session-minutes";
import { StudyFreshStart, StudySessionStatus } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { catchUpSchema } from "./catch-up";
import { checkpointAnsweredQuestionsSchema } from "./checkpoint-evidence";
import {
  dayStateSchema,
  emptyDaySchema,
  examTomorrowSchema,
  lessonPlaceholderSchema,
  lessonsComingSchema,
  lessonsToPrepareSchema,
} from "./day-lessons";
import { listeningTranscriptSchema } from "./item-set";
import { lessonReplaySchema } from "./mistakes";
import { studyBlockQuestionSchema } from "./study-block-question";

const EXAMPLE_DAILY_MINUTES = 15;

export const logicalDateSchema = z.iso.date().meta({ description: "Learner-local calendar date" });

export const studyWeekDaySchema = z
  .object({
    completed: z
      .int()
      .nonnegative()
      .meta({ description: "Completed day blocks, excluding extra work." }),
    date: logicalDateSchema,
    goalMinutes: z
      .number()
      .min(0)
      .meta({
        description:
          "What this goal's plan gives the day, in exact minutes, which may be fractional; 0 on a day without study",
        examples: [EXAMPLE_DAILY_MINUTES],
      }),
    hitGoal: z
      .boolean()
      .meta({
        description:
          "The session first finished, or the day has no day blocks and the learner studied.",
      }),
    isToday: z.boolean(),
    kind: z
      .enum(["afterEnd", "beforeStart", "deadline", "exam", "rest", "study"])
      .meta({
        description:
          "What this goal's plan makes of the day: a study day, a rest day they chose, the exam's day or the goal's date, or a day with nothing planned before the goal began (`beforeStart`) or after its date (`afterEnd`). An `afterEnd` day is after the goal's date; a plan whose date came with lessons left continues once the learner moves its date",
      }),
    minutes: z
      .number()
      .int()
      .min(0)
      .meta({
        description:
          "Recorded time for this goal on this learner-local day, rounded down to whole minutes. Any positive time counts as at least one minute.",
      }),
    studied: z
      .boolean()
      .meta({ description: "Any study of this goal counts, partial days included" }),
    total: z
      .int()
      .nonnegative()
      .meta({
        description: "Day blocks not skipped, excluding extra work; zero without a session.",
      }),
  })
  .meta({ id: "StudyWeekDay" });

const idSchema = uuidSchema();

const hyperdriveSchema = z.object({
  level: z.number().int().min(1),
  streak: z.number().int().min(0),
});

export const extraTimeSchema = z
  .object({
    available: z.boolean(),
    lessons: z
      .array(z.object({ minutes: z.number().int().min(0), title: z.string() }))
      .meta({
        description:
          "The next lessons in plan order. On a mock day, up to three lessons are available to study one at a time; empty when it adds practice instead (every lesson is done), when it isn't available, and on a day with lessons of its own still to come (`lessonsComing`, `lessonsToPrepare`, `emptyDay`) or with nothing new",
      }),
    maps: z
      .int()
      .positive()
      .nullable()
      .describe(
        "The number of mind maps in the exam-eve extra study offer. Null for other offers and when extra time is unavailable.",
      ),
    minutes: z.number().int().min(0),
    reason: z
      .enum(["dayOver", "nothingToStudy", "sessionNotFinished"])
      .nullable()
      .meta({
        description:
          "Why it isn't offered: the session's day is over (more time goes to today's), nothing is left to practice or learn, or the session isn't finished (scheduled mocks and their preparation reviews allow extra study)",
      }),
  })
  .meta({ id: "StudyExtraTime" });

export const studySessionResponseSchema = z
  .object({
    alternativePosition: alternativeStudyBlockPositionSchema,
    blocks: z.array(studyBlockSchema),
    brainPower: z.number().int().min(0),
    catchUp: catchUpSchema,
    current: z
      .boolean()
      .meta({
        description:
          "Whether this is the learner's day now: today's session, or the day before's they're still in after midnight. An earlier day's session has nothing left to open; continue with today's",
      }),
    dayEndsAt: z
      .number()
      .int()
      .nonnegative()
      .describe(
        "Epoch milliseconds when this current day gives way, including a carried session after midnight",
      ),
    emptyDay: emptyDaySchema,
    examAccess: z.object({ includesMockExams: z.boolean() }),
    examTomorrow: examTomorrowSchema,
    extraTime: extraTimeSchema,
    freshStart: z.enum(StudyFreshStart).nullable(),
    fullMeal: z
      .object({ bonus: z.number().int(), earned: z.boolean(), ready: z.boolean() })
      .meta({
        description:
          "The completion bonus for every offered mission: 50 Brain Power whether one, two or three were possible, or 0 when missions is empty. Ready means at least one mission was offered and all are done, counting this goal's completions from any supported source. Earned means this day already paid the bonus. Each goal's day pays its own bonus once.",
      }),
    goalId: idSchema.nullable(),
    held: studyNextHoldSchema,
    hyperdrive: hyperdriveSchema,
    id: idSchema,
    lessonPlaceholder: lessonPlaceholderSchema,
    lessonsComing: lessonsComingSchema,
    lessonsToPrepare: lessonsToPrepareSchema,
    localDate: logicalDateSchema,
    minutes: sessionMinutesSchema,
    missions: z
      .array(missionSchema)
      .meta({
        description:
          "Zero to three achievable missions picked and saved when the day's session is built, ordered as Remember, New, Use. Reads update progress without adding or swapping missions. An unfinished mission whose planned anchor was removed is dropped; completed missions stay. A rebuild before any work starts or finishes may pick again. A session still running after midnight keeps its original missions until it ends.",
      }),
    nextBlockId: idSchema.nullable(),
    nextPosition: z.number().int().nonnegative().nullable(),
    pauseSuggested: z.boolean(),
    sessionBar: z
      .object({ completed: z.number().int().min(0), total: z.number().int().min(0) })
      .meta({
        description: "Completed day blocks and total day blocks not skipped, excluding extra work",
      }),
    state: dayStateSchema,
    status: z.enum(StudySessionStatus),
    week: z
      .object({
        days: z.array(studyWeekDaySchema),
        nextStudyDate: logicalDateSchema
          .nullable()
          .meta({
            description:
              "This goal's next scheduled study day after today, within a week and past the week's end; null when the coming week has none",
          }),
      })
      .meta({
        description:
          "The session's goal's week, never another goal's: the week containing the session's localDate on session reads. Today returns the current learner-local week, even when a session carries over midnight with its original localDate",
      }),
  })
  .meta({ id: "StudySession" });

const studyBlockSayItSchema = z
  .object({
    answered: z
      .object({ isCorrect: z.boolean() })
      .nullable()
      .meta({
        description: "Its one answer, out loud or on its listening screen; null until given",
      }),
    lesson: lessonReplaySchema.meta({
      description:
        "The lesson speaking screen (`step.kind` `spokenAnswer`) the learner met, with its listening version (`step.listening`)",
    }),
    replacesItemIds: z
      .array(idSchema)
      .meta({
        description:
          "The block's questions it takes the place of. They stay in `questions` for apps that don't know this field",
      }),
  })
  .meta({ id: "StudyBlockSayIt" });

export const studyBlockDetailResponseSchema = z
  .object({
    answeredQuestions: checkpointAnsweredQuestionsSchema,
    block: studyBlockSchema,
    hints: z.boolean().meta({ description: "False in checkpoints: a duel without hints" }),
    questions: z.array(studyBlockQuestionSchema),
    sayIt: studyBlockSayItSchema
      .nullable()
      .optional()
      .meta({
        description:
          "For a goal focused on conversation: a sentence to say out loud in place of some of the block's questions, answered once (POST /v1/steps/{stepId}/spoken-answers with `blockId` and `studySessionId`, or its listening screen with POST /v1/study-sessions/{sessionId}/blocks/{blockId}/say-it-answers). Null or absent for other blocks",
      }),
    trueFalseLabels: trueFalseLabelsSchema,
  })
  .meta({ id: "StudyBlockDetail" });

export const startedStudyBlockResponseSchema = z
  .object({
    id: idSchema,
    kind: studyBlockSchema.shape.kind,
    lessonId: idSchema.nullable(),
    startedAt: z.iso.datetime().nullable(),
    status: studyBlockSchema.shape.status,
  })
  .meta({ id: "StartedStudyBlock" });

export const studyAnswerFeedbackResponseSchema = z
  .object({
    blank: z
      .boolean()
      .meta({
        description:
          "A statement left blank (`{ dontKnow: true }`) where a wrong answer cancels a right one: neither right nor a mistake, and it isn't saved as a mistake",
      }),
    correctAnswer: questionAnswerSchema
      .nullable()
      .meta({ description: "Null in checkpoints until they end" }),
    explanation: z.string().nullable(),
    hyperdrive: hyperdriveSchema,
    isCorrect: z.boolean(),
    mistakeFixed: z.boolean(),
    pauseSuggested: z.boolean(),
    reinforcementLessons: z
      .number()
      .int()
      .min(0)
      .nullable()
      .meta({
        description:
          "Actual available reinforcement lessons for the checkpoint's misses, using the same selection as the rematch scheduler; null for other blocks",
      }),
    savedToNotebook: z.boolean(),
    transcript: listeningTranscriptSchema.meta({
      description:
        "A recording's transcript (who said what, in order) once this answer completes its questions in the block; null otherwise, and always before, since it would answer them",
    }),
    trap: z
      .string()
      .nullable()
      .meta({
        description:
          "In a trap drill, the misconception matching the wrong answer; null for correct, unknown, or unmatched answers",
      }),
    workedSteps: z
      .array(z.string())
      .meta({
        description:
          "A math problem's worked steps with the numbers it showed; empty for other questions and in checkpoints until they end",
      }),
  })
  .meta({ id: "StudyAnswerFeedback" });
