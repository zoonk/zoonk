import { unshownCertificatesSchema } from "@zoonk/core/certificates/certificate-contract";
import { writingPromptSchema } from "@zoonk/core/exams/essays/writing-contract";
import { examDocumentSchema } from "@zoonk/core/exams/exam-document-schema";
import { mockAnswerSchema } from "@zoonk/core/exams/mocks/mock-answer-contract";
import { MOCK_CHECKLIST } from "@zoonk/core/exams/mocks/mock-checklist";
import {
  MOCK_PURPOSES,
  MOCK_SCORINGS,
  mockShapeSchema,
} from "@zoonk/core/exams/mocks/mock-contract";
import { speakingSectionViewSchema } from "@zoonk/core/language/exam-speaking/speaking-contract";
import { passMarksSchema } from "@zoonk/core/library/exams/pass-marks";
import { trueFalseLabelsSchema } from "@zoonk/core/library/exams/true-false-labels";
import { onboardingMissionsSchema } from "@zoonk/core/onboarding-missions/onboarding-missions-contract";
import { milestoneSchema, missionMomentSchema } from "@zoonk/core/sessions/completion-contract";
import { reachedSchema } from "@zoonk/core/sessions/reached-schema";
import { MistakeCause } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import {
  questionEntrySchema,
  questionImageSchema,
  questionSelectSchema,
  questionUnitSchema,
  questionVisualSchema,
} from "./common";
import { clockTimeSchema } from "./exams";
import { itemSetSchema } from "./item-set";
import { mockLeftOutSchema } from "./mock-left-out";
import { mockSectionPaceSchema } from "./mock-pace";
import {
  MOCK_QUESTION_FORMATS,
  mockAdaptSchema,
  mockEssaySchema,
  mockResultViewSchema,
  mockReviewSchema,
  mockScoreNotesSchema,
  mockSectionSchema,
  mockSizeSourceSchema,
  mockVerdictSchema,
} from "./mock-parts";
import { logicalDateSchema } from "./study-sessions";
import { studyWeekBeatSchema } from "./study-week-beat";

const mockQuestionSchema = z.object({
  area: z.string().nullable(),
  context: z.string().nullable(),
  entry: questionEntrySchema
    .nullable()
    .meta({ description: "For `numeric`: how the answer box takes the number" }),
  format: z
    .enum([...MOCK_QUESTION_FORMATS, "essay"])
    .meta({
      description:
        "How it's answered: a pick (`multipleChoice`, by `select`; `trueFalse`), a number typed into the answer box (`numeric`, `{ number }`, beside `unit`), a word or a short answer typed in (`typed`, `{ text }`), or a written test's answer (`essay`: an essay, a discursive test), its text (`{ text }`) on the section's clock",
    }),
  image: questionImageSchema,
  itemId: uuidSchema(),
  number: z.number().int().min(1).meta({ description: "The item's position in this section" }),
  options: z.array(z.string()).nullable(),
  question: z.string(),
  select: questionSelectSchema.nullable(),
  set: itemSetSchema
    .nullable()
    .meta({
      description:
        "The text, case or chart it shares with its set's other questions, asked together in the set's order",
    }),
  skillId: uuidSchema(),
  unit: questionUnitSchema,
  visual: questionVisualSchema,
  writing: writingPromptSchema.optional(),
  wrongPenalty: z
    .number()
    .min(0)
    .max(1)
    .optional()
    .meta({
      description:
        "In a net score, the fraction of a right answer lost for getting this question wrong. Zero means no penalty.",
    }),
});

export const mockPurposeSchema = z
  .enum(MOCK_PURPOSES)
  .meta({
    description:
      "`planned`: a mock the goal's plan holds between two blocks of lessons. `practice`: one taken any time",
  });

export const mockViewResponseSchema = z
  .object({
    adapt: mockAdaptSchema,
    blockId: uuidSchema(),
    brainPower: z.number().int(),
    breakUntil: z.iso
      .datetime()
      .nullable()
      .meta({
        description:
          "On the break the notice gives between two sections: when the next one's clock starts on its own. `current` is null meanwhile; POST /v1/mocks/{blockId}/break-ends starts it earlier",
      }),
    ceremony: milestoneSchema
      .nullable()
      .meta({
        description:
          "Once it's over, the one milestone the learner hasn't been shown yet (a belt it crossed, new glasses), until POST /me/milestones/{milestoneId}/views marks it shown; null before it's over and once it's been shown",
      }),
    certificates: unshownCertificatesSchema,
    checklist: z.array(z.enum(MOCK_CHECKLIST)),
    current: z
      .object({
        changedItemIds: z
          .array(uuidSchema())
          .meta({
            description:
              "In a forward-only section's review: the questions whose answer the review already changed. Each may change again without using another of `changesLeft`; empty otherwise",
          }),
        changesLeft: z
          .number()
          .int()
          .min(0)
          .nullable()
          .meta({
            description:
              "In a forward-only section with a review at its end (`navigation.answerChanges`): the answers the review may still change; null without a limit",
          }),
        deadline: z.iso.datetime(),
        drafts: z.array(
          z.object({
            answer: mockAnswerSchema.nullable(),
            durationMs: z.number().int(),
            flagged: z.boolean(),
            itemId: uuidSchema(),
            revision: uuidSchema().optional(),
          }),
        ),
        kind: z
          .enum(["listening", "speaking"])
          .nullable()
          .meta({
            description:
              "`listening`: its questions are on recordings (each question's `set.listening`, played as many times as the exam does); `speaking`: the speaking paper, with no questions (see `speaking`); null for the others",
          }),
        pace: mockSectionPaceSchema,
        plays: z
          .array(z.object({ played: z.number().int().min(0), setId: uuidSchema() }))
          .meta({
            description:
              "A listening section's recordings with the plays already counted (POST /v1/mocks/{blockId}/plays as each play starts), so another tab or device has the same plays left; empty for other sections",
          }),
        questionTotal: z
          .number()
          .int()
          .min(0)
          .optional()
          .meta({ description: "The number of numbered questions in the running section" }),
        questions: z.array(mockQuestionSchema),
        resume: z
          .number()
          .int()
          .min(0)
          .meta({
            description:
              "The question to open at: in a forward-only section, the furthest one reached (the ones before it are behind the learner); 0 otherwise",
          }),
        section: z.number().int().min(0),
      })
      .nullable()
      .meta({ description: "The running section, never with answers" }),
    date: logicalDateSchema,
    day: z
      .number()
      .int()
      .nullable()
      .meta({ description: "Which exam day it copies, when the exam runs over several days" }),
    essays: z
      .array(mockEssaySchema)
      .meta({
        description: "A finished full mock's essays, each with its grade or why there's none",
      }),
    examDocument: examDocumentSchema,
    examName: z.string().nullable(),
    examQuestions: z
      .number()
      .int()
      .min(0)
      .nullable()
      .meta({
        description:
          "The exam's questions for what a mock taken any time sits, when it asks fewer (the bank had too few new ones, and a full mock never repeats answered ones). Null when it asks them all",
      }),
    fullLength: z.boolean(),
    goalId: uuidSchema().nullable(),
    leftOut: mockLeftOutSchema,
    minutes: z.number().int(),
    missionMoment: missionMomentSchema
      .nullable()
      .meta({
        description:
          "Once it's over: what it did to the day's missions, its own (a plan's mock completes the day's mock mission as it's handed in) and its speaking paper's calls', with the bonus when one of them did the last mission. Read from what settlement recorded, so every GET says it while that study day is the learner's (a reload, another device); null before it's over, when it completed none, and after that day",
      }),
    mistakes: z.array(
      z.object({ cause: z.enum(MistakeCause).nullable(), count: z.number().int() }),
    ),
    mockId: uuidSchema()
      .nullable()
      .meta({
        description:
          "The sitting, once it started: GET /v1/me/mistake-practice?mockId= practices a finished mock's mistakes",
      }),
    number: z.number().int().min(1),
    pacing: z.enum(["official", "practice"]).optional(),
    passMarks: passMarksSchema
      .nullable()
      .meta({
        description:
          "What it takes to pass, in the learner's language, for a mock of the whole exam; null otherwise",
      }),
    planItemId: uuidSchema()
      .nullable()
      .meta({ description: "The plan item an older plan's mock played; null otherwise" }),
    practiceAvailable: z
      .boolean()
      .meta({ description: "The finished mock has open mistakes with usable practice material" }),
    purpose: mockPurposeSchema,
    questions: z.number().int(),
    reached: reachedSchema.meta({
      description:
        "Once it's over, the belt level and the tenth of Energy it took the learner to, for its result to celebrate on every read; nothing before it's over",
    }),
    result: mockResultViewSchema.nullable(),
    reusedQuestions: z
      .number()
      .int()
      .min(0)
      .meta({
        description:
          "Questions it asks that the learner answered before, because the bank had no new ones left for them (the missed ones first, then the ones answered longest ago); 0 when every question is new",
      }),
    review: z.array(mockReviewSchema),
    scoreNotes: mockScoreNotesSchema,
    scoring: z.enum(MOCK_SCORINGS),
    scoringNote: z.string().nullable(),
    sections: z.array(mockSectionSchema),
    sessionId: uuidSchema()
      .nullable()
      .meta({ description: "The study session it was played in; null for a mock taken any time" }),
    settling: z
      .boolean()
      .meta({
        description:
          "True from the hand-in until what the mock earned is recorded, usually a second or two: `reached`, `ceremony`, `certificates`, `missionMoment`, `week`, `mistakes`, `practiceAvailable` and the result's `preparation` are set once it's false, and `adapt` can be applied only then. Read the mock again until then",
      }),
    shape: mockShapeSchema
      .nullable()
      .meta({ description: "What a mock taken any time sits; null for the plan's own" }),
    sizeSource: mockSizeSourceSchema,
    speaking: speakingSectionViewSchema
      .nullable()
      .meta({
        description:
          "Its speaking paper once the learner started its speaking section (POST /v1/mocks/{blockId}/speaking): each task a live call to open, and the paper's estimate once every task is graded, never an official score; null before and without one",
      }),
    startTime: clockTimeSchema.nullable(),
    status: z
      .enum(["ready", "running", "handedIn", "finished", "expired"])
      .meta({
        description:
          "`handedIn`: handed in, with a typed answer still being graded, so it has no `result` yet; read the mock again until it's `finished`. `expired`: its time ran out while the learner was away with most of it unanswered (the clock ran out over ten minutes before anything handed it in, under half of its questions answered), so it isn't scored or counted toward preparation; a new one starts from its stop for the plan's mock, or from the goal's mocks for one taken any time. One mostly answered is graded as it stands",
      }),
    timeZone: z.string().nullable(),
    trueFalseLabels: trueFalseLabelsSchema,
    verdict: mockVerdictSchema,
    week: studyWeekBeatSchema.nullable().optional(),
  })
  .meta({ id: "MockExam" });

export const mockEssayGradesResponseSchema = z
  .object({ status: z.enum(["graded"]) })
  .meta({ id: "MockEssayGrades" });

export const mockStepResponseSchema = z
  .object({
    mock: mockViewResponseSchema.meta({
      description: "The mock as the step left it, the same as GET /v1/mocks/{blockId}",
    }),
    onboardingMissions: onboardingMissionsSchema
      .nullable()
      .meta({
        description:
          "The learner's onboarding missions after the step; handing the mock in can finish one, named in `finished`",
      }),
    status: z
      .enum(["next", "finished", "expired"])
      .meta({
        description:
          "`expired`: its time ran out while the learner was away, so nothing was handed in or graded",
      }),
  })
  .meta({ id: "MockStep" });
