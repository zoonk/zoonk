import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { answerDurationSchema, answerTimeZoneSchema } from "../learner/contract";
import { activityAnswerSchema } from "../library/activities/activity-answer-schema";
import { activityExpectedSchema } from "../library/activities/activity-expected-answer";
import { activityReadingsSchema } from "../library/activities/activity-readings";
import { MAX_STEP_ID_LENGTH } from "../library/steps/contract/content-schemas";
import { onboardingMissionsSchema } from "../onboarding-missions/onboarding-missions-contract";
import { selectedAnswerSchema } from "../player/contracts/_utils/selected-answer-schema";
import { finishedChapterSchema, studyBlockCompletionSchema } from "../sessions/completion-contract";
import { completionStorySchema } from "../sessions/completion-story-contract";
import { progressCelebrationShape } from "../sessions/progress-celebration";
import { disputedAnswerSchema } from "../spoken-takes/spoken-grade-contract";
import { onboardingGuideSchema } from "../view-models/onboarding/onboarding-guide-contract";
import { earlyAnswerTimeSchema, lessonRunIdSchema } from "./_utils/lesson-run-id";
import { recordingSchema } from "./_utils/performance-contract";
import { lessonPlaceSchema } from "./lesson-place-contract";
import { lessonPlacementOfferSchema } from "./placement-offer-contract";

export const MAX_TYPED_ANSWER_LENGTH = 1000;

const typedTextSchema = z.string().trim().min(1).max(MAX_TYPED_ANSWER_LENGTH);

/** Hooks never record answers; spokenAnswer here is the typed speech fallback. `said`: aloud, with nobody listening, so it counts neither way. */
export const lessonStepAnswerSchema = z
  .discriminatedUnion("kind", [
    z.object({ kind: z.literal("check"), optionId: z.string().min(1).max(MAX_STEP_ID_LENGTH) }),
    z.object({ kind: z.literal("typedAnswer"), text: typedTextSchema }),
    z.object({ kind: z.literal("spokenAnswer"), text: typedTextSchema }),
    z.object({ kind: z.literal("said") }),
    z.object({ answer: activityAnswerSchema, kind: z.literal("activity") }),
    ...selectedAnswerSchema.options,
  ])
  .meta({ id: "LessonStepAnswer" });

export type LessonStepAnswer = z.infer<typeof lessonStepAnswerSchema>;

export const lessonStepCheckInputSchema = z
  .object({
    answer: lessonStepAnswerSchema,
    answeredAt: earlyAnswerTimeSchema,
    attemptId: uuidSchema()
      .optional()
      .describe("Your id for this answer: sent again with it (a retry), it's recorded once"),
    durationMs: answerDurationSchema,
    practiceAction: z
      .enum(["prepare", "defer", "record"])
      .optional()
      .describe(
        "For deferrable practice, prepare checks speech admission and always returns ready for a sketch. Defer leaves the practice open and record submits speech. These actions take an empty activity assignment. A drawing is submitted directly as an activity answer.",
      ),
    recording: recordingSchema,
    retryRound: z
      .int()
      .min(0)
      .max(1)
      .optional()
      .describe(
        "A voluntary retry of a submitted practice. Zero identifies the initial exercise and one the end-of-lesson exercise. Only the displayed work changes.",
      ),
    runId: lessonRunIdSchema,
    timeZone: answerTimeZoneSchema,
    usedHelp: z
      .boolean()
      .optional()
      .meta({ description: "The learner saw a hint or explanation before answering" }),
  })
  .strict()
  .meta({ id: "LessonStepCheckInput" });

export type LessonStepCheckInput = z.infer<typeof lessonStepCheckInputSchema>;

export const libraryLessonStartInputSchema = z
  .object({
    goalId: uuidSchema()
      .optional()
      .meta({
        description:
          "The learner's goal this lesson is opened from, such as one whose own first lesson is still being written: its study counts for that goal instead of the active one. Ignored for another learner's goal, and a `studySessionId`'s goal comes first",
      }),
    runId: lessonRunIdSchema
      .optional()
      .describe("Refresh this open run, including after a long pause"),
    studySessionId: uuidSchema()
      .optional()
      .meta({
        description:
          "The session this lesson is a block of, so its answers count toward the session and continue its Hyperdrive",
      }),
    timeZone: answerTimeZoneSchema,
  })
  .strict()
  .meta({ id: "LibraryLessonStartInput" });

export type LibraryLessonStartInput = z.infer<typeof libraryLessonStartInputSchema>;

export const lessonStepCheckResultSchema = z
  .object({
    checked: z
      .boolean()
      .meta({
        description:
          "False when no answer was graded. A completed exploration or revealed practice is saved without a score. In mistake practice an explicit reveal counts as a practice step with an answerId. A typed answer past the grading limit (with a sample answer) or an answer to a screen corrected during the run (without a sample answer) is not recorded.",
      }),
    correctAnswer: z
      .string()
      .nullable()
      .meta({
        description:
          "The lesson's answer when missed or when a word-bank answer is correct in another order; null for the lesson's own order. A numeric activity's is rounded to its step's `roundedAnswer`",
      }),
    corrections: z
      .array(
        z.object({
          right: z.string().meta({ description: "The same words written correctly" }),
          wrong: z.string().meta({ description: "The learner's words as they wrote them" }),
        }),
      )
      .meta({
        description:
          "A typed answer in a language course: each form mistake (a wrong word, gender, number, tense or agreement), which keeps the answer from being right even when every key point is met. A sentence typed instead of said that misses: one correction, the sentence as typed and as it reads. Empty otherwise.",
      }),
    expected: activityExpectedSchema
      .nullable()
      .meta({
        description:
          "An activity's correct answer, computed by the code that graded it, to draw next to the learner's answer: the right option, the number or the canvas's end state. Null for other screens, and for an activity whose template computes none",
      }),
    feedback: z
      .string()
      .nullable()
      .meta({
        description:
          "Why: the chosen option's reason, the grader's feedback or the check's explanation",
      }),
    isCorrect: z.boolean(),
    keyPoints: z
      .array(z.object({ met: z.boolean(), text: z.string() }))
      .nullable()
      .meta({
        description:
          "Each key point of a typed answer and whether the answer stated it, judged by meaning",
      }),
    practiceStatus: z
      .enum(["ready", "deferred", "noSpeech"])
      .optional()
      .describe("Admission, deferral or an inaudible take. None is a completed attempt."),
    readings: activityReadingsSchema.optional(),
    savedMistake: z.boolean().meta({ description: "A wrong answer went to the mistakes notebook" }),
    score: z
      .number()
      .min(0)
      .max(1)
      .nullable()
      .meta({ description: "Partial credit from 0 to 1 for typed and spoken answers" }),
    spelling: z
      .string()
      .nullable()
      .meta({
        description:
          "A typed answer that was right apart from a typo: the right spelling. A typo isn't a mistake.",
      }),
    waitsForTeacher: z.literal(true).optional().describe("A school's teacher reads this answer"),
  })
  .meta({ id: "LessonStepCheckResult" });

export type LessonStepCheckResult = z.infer<typeof lessonStepCheckResultSchema>;

const restoredCheckResultSchema = lessonStepCheckResultSchema
  .extend({
    answerText: z
      .string()
      .nullable()
      .meta({
        description:
          "What the learner's answer reads as: the picked option's text, the typed text or what a recording heard. Null when there's nothing to show",
      }),
    disputed: disputedAnswerSchema,
  })
  .meta({
    description:
      "The saved answer's result, built again from what was saved, so a resumed run needs no new check. After a voluntary practice retry, this describes the latest work. The enclosing answer keeps its original grade. `savedMistake` is false, and a typed answer has no model feedback, key points or corrections, since those aren't saved",
    id: "LessonRunAnswerResult",
  });

/** Answers are ordered by arrival. */
const lessonRunAnswerSchema = z
  .object({
    answer: lessonStepAnswerSchema
      .nullable()
      .meta({
        description:
          "What the learner answered, which `result` judged. Null for a recording (its words are `result.answerText`) and for an answer that no longer fits the screen",
      }),
    answeredAt: z.iso
      .datetime()
      .meta({ description: "Before the run's `startedAt` for an answer from an earlier sitting" }),
    counted: z
      .boolean()
      .optional()
      .describe(
        "Whether the original submission was graded, when a voluntary practice retry replaces the displayed work.",
      ),
    isCorrect: z
      .boolean()
      .describe("The original verdict for scoring, independent of a voluntary retry."),
    result: restoredCheckResultSchema,
    stepId: uuidSchema(),
  })
  .meta({ id: "LibraryLessonRunAnswer" });

export const libraryLessonRunSchema = z
  .object({
    answers: z
      .array(lessonRunAnswerSchema)
      .meta({
        description:
          "The lesson's answers so far, oldest first: this run's and those of earlier sittings the learner left unfinished in the last week (since they last finished the lesson). Each screen counts with its first answer. A check missed once comes back at the end. Saved answers take precedence over unscored choices in `place`. Hyperdrive replays only this run's answers (`answeredAt` at or after `startedAt`) on top of `hyperdrive`",
      }),
    clockId: uuidSchema()
      .nullable()
      .optional()
      .describe(
        "This player's lesson clock interval. Send visibility transitions to POST /library/lessons/{lessonId}/clock with an increasing sequence. A new start replaces it. Null when no clock is available.",
      ),
    hyperdrive: z
      .object({
        knownStepIds: z
          .array(uuidSchema())
          .meta({
            description:
              "Screens answered right before this run: a right answer on them doesn't build Hyperdrive",
          }),
        streak: z
          .int()
          .min(0)
          .meta({
            description: "Right answers in a row in the session before this run, 0 outside one",
          }),
      })
      .meta({
        description:
          "Where Hyperdrive stood when the run started, so it can be followed live with the server's rule (a resumed run replays its `answers` on top)",
      }),
    optionalStepIds: z
      .array(uuidSchema())
      .optional()
      .describe(
        "Screens this run needs no answer to, left out of play: questions with late numbered pictures, and answers no model checked",
      ),
    place: lessonPlaceSchema.optional(),
    replay: z
      .boolean()
      .meta({
        description:
          "True when the learner already finished this lesson, so no next lesson follows it",
      }),
    runId: uuidSchema().meta({ description: "Send it with every answer and with the completion" }),
    saved: z.boolean().meta({ description: "The learner saved the lesson" }),
    sessionId: uuidSchema()
      .nullable()
      .meta({ description: "The run's canonical study session, or null for standalone work" }),
    startedAt: z.iso.datetime(),
  })
  .meta({ id: "LibraryLessonRun" });

export type LibraryLessonRun = z.infer<typeof libraryLessonRunSchema>;

export const libraryLessonCompletionSchema = z
  .object({
    // Session lessons celebrate in studyBlock's moment, so completion itself reaches nothing.
    ...progressCelebrationShape,
    brainPower: z.int(),
    correctCount: z.int().min(0),
    energyDelta: z.number(),
    finishedChapter: finishedChapterSchema,
    incorrectCount: z.int().min(0),
    isFirstCompletion: z
      .boolean()
      .meta({
        description: "False for a replay: it completes, but doesn't count as a new lesson learned",
      }),
    onboardingMissions: onboardingMissionsSchema
      .nullable()
      .meta({
        description:
          "The onboarding missions after this lesson; `finished` names those it finished",
      }),
    placementOffer: lessonPlacementOfferSchema.optional(),
    planReveal: onboardingGuideSchema
      .pick({ planQuestions: true, testMinutes: true })
      .extend({
        goalId: uuidSchema(),
        goalTitle: z.string().meta({ description: "The goal's name, as the learner sees it" }),
        planReady: z.boolean().meta({ description: "False while the plan is still being built" }),
        questionsLater: z
          .boolean()
          .meta({
            description:
              "Lesson 1 came before the plan's questions; none answered since. The counts say what's left, and are 0 and null when false",
          }),
      })
      .nullable()
      .meta({
        description:
          "Set when this was the goal's first lesson, started before the learner saw their plan, whose onboarding (`GET /goals/{goalId}/onboarding`) goes on with the plan's wait while it's built, then the reveal. When several goals start with this lesson, it's the goal the run counted for. Null otherwise",
      }),
    seconds: z.int().min(0),
    story: completionStorySchema.optional(),
    studyBlock: studyBlockCompletionSchema
      .nullable()
      .meta({
        description: "The session block's moment, when the lesson was one of today's blocks",
      }),
    totalBrainPower: z.number(),
  })
  .meta({ id: "LibraryLessonCompletion" });

export type LibraryLessonCompletion = z.infer<typeof libraryLessonCompletionSchema>;
