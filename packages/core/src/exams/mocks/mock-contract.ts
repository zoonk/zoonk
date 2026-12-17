import { PARTIAL_CREDIT_RULES } from "@zoonk/ai/tasks/research/partial-credit";
import { type MistakeCause } from "@zoonk/db";
import { MS_PER_MINUTE } from "@zoonk/utils/date";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { type OwnedCertificateFacts } from "../../certificates/certificate-contract";
import { type SpeakingSectionView } from "../../language/exam-speaking/speaking-contract";
import { answerTimeZoneSchema } from "../../learner/contract";
import { sectionNavigationSchema } from "../../library/exams/blueprint-contract";
import { type PassMarks } from "../../library/exams/pass-marks";
import { type TrueFalseLabels } from "../../library/exams/true-false-labels";
import { type MilestoneView, type MissionMomentView } from "../../sessions/completion-contract";
import { type StoryBeat } from "../../sessions/completion-story-contract";
import { type Reached } from "../../sessions/reached";
import { type WritingNeedsChoice } from "../essays/writing-contract";
import { type ColoredExamArea, type ExamAreaColorKey } from "../exam-area-colors";
import { type ExamDocument } from "../exam-document";
import { IRT_SCORE_BOUNDS } from "../scoring/irt";
import { type ExamMockSummary } from "../view/exam-view-contract";
import { type ExamDayChecklistItem } from "./mock-checklist";
import {
  areaPointsShape,
  mockMarkingSchema,
  mockPointsSchema,
  mockWrittenPartsSchema,
} from "./mock-points-contract";
import {
  type MockAdaptView,
  type MockCurrentSection,
  type MockEssayView,
  type MockLeftOut,
  type MockReviewEntry,
  type MockScoreNotes,
  type MockSectionView,
  type MockSizeSource,
  type mockOptionSectionsSchema,
} from "./mock-view-contract";

export const MOCK_ABANDONMENT_DELAY_MS = 10 * MS_PER_MINUTE;

export const MOCK_SCORINGS = ["irt", "net", "raw"] as const;

export type MockScoring = (typeof MOCK_SCORINGS)[number];

export const MOCK_PURPOSES = ["planned", "practice"] as const;

export type MockPurpose = (typeof MOCK_PURPOSES)[number];

const OTHER_MOCK_KINDS = ["full", "half", "area", "objective"] as const;

const MAX_AREA_NAME = 200;

export const mockShapeSchema = z
  .object({
    area: z
      .string()
      .min(1)
      .max(MAX_AREA_NAME)
      .nullable()
      .meta({ description: "For `area`: the notice's subject, as the options name it" }),
    day: z.int().min(1).nullable().describe("The exam day, when there are several"),
    kind: z.enum([...OTHER_MOCK_KINDS, "written"]),
  })
  .strict()
  .meta({ id: "MockShape" });

export const writtenTestShapeSchema = mockShapeSchema
  .extend({ area: z.null(), kind: z.literal("written") })
  .meta({ id: "WrittenTestShape" });

export type MockShape = z.infer<typeof mockShapeSchema>;

const routingSchema = z.object({ easier: z.array(z.string()), harder: z.array(z.string()) });

const mockSectionSchema = z.object({
  breakAfterMinutes: z.int().min(1).nullable().optional(),
  essays: z.array(z.string()),
  itemIds: z.array(z.string()),
  kind: z.enum(["listening", "speaking"]).optional(),
  minutes: z.int().min(1),
  name: z.string().nullable(),
  navigation: sectionNavigationSchema.nullable().optional(),
  questions: z.int().min(0),
  routing: routingSchema.nullable(),
  speakingSectionId: uuidSchema().nullable().optional(),
  tools: z.string().nullable().optional(),
});

export const mockConditionsSchema = z.object({
  day: z.int().nullable(),
  examQuestions: z.int().min(0).nullable(),
  fullLength: z.boolean(),
  marking: mockMarkingSchema.optional(),
  pacing: z.enum(["official", "practice"]).optional(),
  partialCredit: z.enum(PARTIAL_CREDIT_RULES),
  purpose: z.enum(MOCK_PURPOSES),
  reused: z.int().min(0),
  scoring: z.enum(MOCK_SCORINGS),
  sections: z.array(mockSectionSchema),
  shape: mockShapeSchema.nullable(),
  /** Unset on mocks started before each mock showed options in its own order: their saved answers point into the stored order. */
  shufflesOptions: z.literal(true).optional(),
  sortsOptions: z.literal(true).optional(),
  startTime: z.string().nullable(),
  timeZone: z.string().nullable(),
  timedOutSections: z.array(z.int()),
  unpicked: z.array(z.string()).optional(),
  writingAdmissionId: uuidSchema().optional(),
  writtenParts: mockWrittenPartsSchema.optional(),
  wrongPenalty: z.number().min(0).max(1),
});

export type { ExamDayChecklistItem } from "./mock-checklist";

export type MockConditions = z.infer<typeof mockConditionsSchema>;

export const mockTimeZoneInputSchema = z
  .object({ timeZone: answerTimeZoneSchema })
  .strict()
  .meta({ id: "MockTimeZoneInput" });

export type MockTimeZoneInput = z.infer<typeof mockTimeZoneInputSchema>;

const irtScaleSchema = z
  .object({ max: z.number(), min: z.number() })
  .meta({ description: "Bounds of the scale for the estimated score" });

const irtRangeSchema = z.object({
  high: z.number(),
  low: z.number(),
  scale: irtScaleSchema,
  score: z.number(),
});

const overallIrtSchema = irtRangeSchema.extend({ se: z.number(), theta: z.number() });

const areaResultSchema = z.object({
  correct: z.number(),
  name: z.string(),
  ...areaPointsShape,
  score: irtRangeSchema.nullable(),
  secondsPerQuestion: z.number(),
  targetSecondsPerQuestion: z.number().nullable(),
  total: z.int(),
});

const topicResultSchema = z.object({
  area: z.string().nullable(),
  correct: z.int(),
  name: z.string(),
  points: areaPointsShape.points,
  skillId: z.string(),
  total: z.int(),
});

const calibrationGroupSchema = z.object({ answered: z.int().min(0), right: z.int().min(0) });

export const netCalibrationSchema = z
  .object({
    advice: z.enum(["blankUnsure", "keepAnswering"]).nullable(),
    blankingGain: z
      .number()
      .meta({ description: "Net points leaving unsure answers blank would have gained" }),
    sure: calibrationGroupSchema,
    unsure: calibrationGroupSchema.meta({ description: "Answers the learner flagged" }),
  })
  .meta({ id: "NetCalibration" });

export const mockResultSchema = z.object({
  areas: z.array(areaResultSchema),
  blank: z.int(),
  calibration: netCalibrationSchema.nullable(),
  coherence: z
    .object({ easyWrong: z.int(), hardRight: z.int(), isCoherent: z.boolean() })
    .nullable(),
  correct: z.number(),
  irt: overallIrtSchema.nullable(),
  minutesUsed: z.number(),
  movedTopics: z
    .array(z.string())
    .min(1)
    .optional()
    .meta({
      description:
        "Up to three topics this mock missed that the plan hadn't taught yet and moved earlier after it finished, soonest first; absent when nothing moved",
    }),
  net: z
    .object({
      blank: z.int(),
      max: z.int(),
      net: z.number(),
      partial: z.int(),
      penalty: z.number(),
      right: z.int(),
      wrong: z.int(),
    })
    .nullable(),
  plannedMinutes: z.number(),
  points: mockPointsSchema
    .nullable()
    .optional()
    .meta({
      description:
        "The result in points, `earned` of `asked`; null for an exam not scored in points, such as one scored by item response theory or on a scale",
    }),
  preparation: z.object({ after: z.number(), before: z.number() }).nullable(),
  previous: z.number().nullable(),
  scoring: z.enum(MOCK_SCORINGS),
  topics: z.array(topicResultSchema),
  total: z.int(),
  unansweredAtTimeout: z.int(),
});

export type MockResult = z.infer<typeof mockResultSchema>;

const storedScale = { scale: irtScaleSchema.default(IRT_SCORE_BOUNDS) };

const storedMockResultSchema = mockResultSchema.extend({
  areas: z.array(areaResultSchema.extend({ score: irtRangeSchema.extend(storedScale).nullable() })),
  irt: overallIrtSchema.extend(storedScale).nullable(),
});

export function readStoredMockResult(value: unknown): MockResult | null {
  return storedMockResultSchema.safeParse(value).data ?? null;
}

/** The subjects the result names, each only where its numbers stand clear of every other subject's. */
export type MockVerdict = { strongest: string | null; weakest: string | null };

export type MockView = {
  adapt: MockAdaptView | null;
  blockId: string;
  brainPower: number;
  breakUntil: string | null;
  ceremony: MilestoneView | null;
  certificates: OwnedCertificateFacts[];
  checklist: ExamDayChecklistItem[];
  current: MockCurrentSection | null;
  date: string;
  day: number | null;
  leftOut: MockLeftOut[];
  essays: MockEssayView[];
  examDocument: ExamDocument;
  examName: string | null;
  examQuestions: number | null;
  fullLength: boolean;
  goalId: string | null;
  minutes: number;
  missionMoment: MissionMomentView | null;
  mistakes: { cause: MistakeCause | null; count: number }[];
  /** The sitting itself, for a practice run of its mistakes; null before it starts. */
  mockId: string | null;
  number: number;
  pacing?: MockConditions["pacing"];
  passMarks: PassMarks | null;
  planItemId: string | null;
  practiceAvailable: boolean;
  purpose: MockPurpose;
  questions: number;
  reached: Reached;
  result:
    | (Omit<MockResult, "areas"> & { areas: ColoredExamArea<MockResult["areas"][number]>[] })
    | null;
  reusedQuestions: number;
  review: MockReviewEntry[];
  scoring: MockScoring;
  scoringNote: string | null;
  sections: MockSectionView[];
  sessionId: string | null;
  /** The paper is scored and what it earned is still being recorded; `reached`, the plan's offer and the mistakes come once it's false. */
  settling: boolean;
  shape: MockShape | null;
  scoreNotes: MockScoreNotes;
  speaking: SpeakingSectionView | null;
  sizeSource: MockSizeSource;
  startTime: string | null;
  /** `handedIn` is a closed paper still waiting for a typed answer's verdict before its score. */
  status: "expired" | "finished" | "handedIn" | "ready" | "running";
  timeZone: string | null;
  trueFalseLabels: TrueFalseLabels;
  verdict: MockVerdict | null;
  /** The week's rings, when finishing the mock made its day studied; null otherwise. */
  week: Extract<StoryBeat, { kind: "week" }> | null;
};

const anytimeMockChoiceSchema = z.object({
  shape: z.union([
    mockShapeSchema.extend({ kind: z.enum(OTHER_MOCK_KINDS) }),
    writtenTestShapeSchema,
  ]),
});

export type AnytimeMockChoice = { shape: MockShape };

export const anytimeMockInputSchema = anytimeMockChoiceSchema
  .strict()
  .meta({ id: "AnytimeMockInput" });

export type AnytimeMockInput = Omit<z.infer<typeof anytimeMockInputSchema>, "shape"> &
  AnytimeMockChoice;

export type MockOptionView = MockShape & {
  areas: string[];
  availability?: WritingNeedsChoice;
  sections?: z.infer<typeof mockOptionSectionsSchema>;
  covers: string[] | null;
  estimatedMinutes: number;
  /** Absent before the learner sat it. */
  lastPercent?: number;
  minutes: number;
  leftOut: MockLeftOut[];
  objectiveOnly: boolean;
  pacing?: "official" | "practice";
  questions: number;
  written: string[];
};

export type MockOptionsView = {
  access: "open" | "plusRequired";
  areaColors: Record<string, ExamAreaColorKey>;
  examDocument: ExamDocument;
  examName: string;
  sizeSource: MockSizeSource;
  goalId: string;
  lastMock: ExamMockSummary | null;
  requested: { shape: MockShape; status: "preparing" | "ready" } | null;
  options: MockOptionView[];
  running: { id: string; purpose: MockPurpose; shape: MockShape | null } | null;
};

const MOCK_PLAN_OFFERS = ["skip"] as const;

export const mockPlanOfferInputSchema = z
  .object({
    offer: z
      .enum(MOCK_PLAN_OFFERS)
      .meta({
        description:
          "`skip`: the plan skips the lessons of the topics the mock showed the learner knows (`adapt.skip`), with an undo",
      }),
    timeZone: answerTimeZoneSchema,
  })
  .strict()
  .meta({ id: "MockPlanOfferInput" });

export type MockPlanOfferInput = z.infer<typeof mockPlanOfferInputSchema>;
