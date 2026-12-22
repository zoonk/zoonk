import { ResearchUploadReason } from "@zoonk/db/enums";
import { CEFR_LEVELS } from "@zoonk/utils/cefr";
import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { writeSecondTakeInputSchema } from "../library/second-takes/second-take-follow-up";

export const FOLLOW_UP_SECRET_HEADER = "x-zoonk-follow-up-secret";

const mistakeCauseInputSchema = z.object({
  correctAnswer: z.string(),
  language: z.string(),
  learnerAnswer: z.string(),
  misconception: z.string(),
  question: z.string(),
  recentAccuracy: z.string(),
});

const mindMapLaunchSchema = z.object({
  analytics: z.object({
    distinctId: z.string(),
    goalId: uuidSchema(),
    platform: z.enum(["android", "ios", "web"]).nullable(),
  }),
  forExam: z.boolean(),
  lessonIds: z.array(uuidSchema()),
});

export const researchUploadAnswerSchema = z.object({
  answerId: uuidSchema(),
  claimedSourceIds: z.array(uuidSchema()).min(1),
  goalId: uuidSchema(),
  reason: z.enum(ResearchUploadReason),
  sourceIds: z.array(uuidSchema()).min(1),
});

export const followUpSchema = z.discriminatedUnion("kind", [
  z.object({
    input: z.object({ figureIds: z.tuple([uuidSchema()], uuidSchema()) }),
    kind: z.literal("drawTutorFigure"),
  }),
  z.object({
    input: z.object({
      examBlueprintId: uuidSchema(),
      id: uuidSchema(),
      language: z.string(),
      target: z.enum(["plan", "shared"]),
    }),
    kind: z.literal("placeExamSkills"),
  }),
  z.object({ input: z.object({ fixId: uuidSchema() }), kind: z.literal("prepareContentFixMedia") }),
  z.object({ input: z.object({ fixId: uuidSchema() }), kind: z.literal("voiceContentFix") }),
  z.object({ input: z.object({ problemId: uuidSchema() }), kind: z.literal("answerBrandProblem") }),
  z.object({ input: z.object({ courseId: uuidSchema() }), kind: z.literal("writeBrandCourse") }),
  z.object({ input: z.object({ batchId: uuidSchema() }), kind: z.literal("rewriteLessons") }),
  z.object({ input: z.object({ organizationId: uuidSchema() }), kind: z.literal("readJobsPage") }),
  z.object({ input: z.object({ lessonId: uuidSchema() }), kind: z.literal("writeSentenceOrders") }),
  z.object({
    input: z.object({ id: uuidSchema(), kind: z.enum(["sentence", "word"]) }),
    kind: z.literal("updateLessonsShowing"),
  }),
  z.object({
    input: z.object({ goalId: uuidSchema(), timeZone: z.string() }),
    kind: z.literal("catchUpMockReplan"),
  }),
  z.object({
    input: z.object({
      /** The block whose finish owes it. */
      blockId: uuidSchema().optional(),
      /** Unique to a write that skipped or removed blocks, when no block finished. */
      removalId: uuidSchema().optional(),
      rewardMissions: z.boolean().optional(),
      sessionId: uuidSchema(),
      source: z.object({ id: z.string(), kind: z.string() }).optional(),
      timeZone: z.string(),
    }),
    kind: z.literal("settleSessionDay"),
  }),
  z.object({
    input: z.object({
      goalId: uuidSchema(),
      platform: z.enum(["android", "ios", "web"]).nullable(),
    }),
    kind: z.literal("prepareGoal"),
  }),
  z.object({
    input: z.object({ goalId: uuidSchema(), lessonsAskedAt: z.number().nullable() }),
    kind: z.literal("prepareGoalLessons"),
  }),
  z.object({
    input: z.object({
      goalId: uuidSchema(),
      pair: z.object({ language: z.string(), targetLanguage: z.string() }),
    }),
    kind: z.literal("prepareLevelTestBank"),
  }),
  z.object({
    input: z.object({
      goalId: uuidSchema(),
      level: z.enum(CEFR_LEVELS),
      pair: z.object({ language: z.string(), targetLanguage: z.string() }),
    }),
    kind: z.literal("replenishLevelTestChecks"),
  }),
  z.object({
    input: z.union([
      z.object({ lessonId: uuidSchema() }),
      z.object({ quickSkillId: uuidSchema() }),
      z.object({ deepeningChangeId: uuidSchema(), goalId: uuidSchema() }),
    ]),
    kind: z.literal("writeLesson"),
  }),
  z.object({ input: writeSecondTakeInputSchema, kind: z.literal("writeSecondTake") }),
  z.object({
    input: z.object({
      audience: z.enum(["general", "practitioner"]).optional(),
      goalId: uuidSchema(),
      otherChanges: z.literal(true).optional(),
      repair: z.literal(true).optional(),
    }),
    kind: z.literal("rebuildGoalCurriculum"),
  }),
  z.object({ input: z.object({ goalId: uuidSchema() }), kind: z.literal("judgeGoalAudience") }),
  z.object({
    input: z.object({ goalId: uuidSchema(), testOutId: uuidSchema() }),
    kind: z.literal("settleTestOutPlans"),
  }),
  z.object({ input: z.object({ goalId: uuidSchema() }), kind: z.literal("refreshPath") }),
  z.object({ input: z.object({ goalId: uuidSchema() }), kind: z.literal("researchGoal") }),
  z.object({
    input: z.object({
      goalId: uuidSchema(),
      skillIds: z.array(uuidSchema()).optional(),
      waitsForNotice: z.boolean(),
    }),
    kind: z.literal("preparePlacementItems"),
  }),
  z.object({
    input: z.object({
      chapterId: uuidSchema(),
      goalId: uuidSchema(),
      /** Set by the write that already admitted the map, which the run starts from as is. */
      launch: mindMapLaunchSchema.optional(),
    }),
    kind: z.literal("makeChapterMindMap"),
  }),
  z.object({ input: z.object({ learnerMapId: uuidSchema() }), kind: z.literal("makeMindMap") }),
  z.object({
    input: z.object({ cause: mistakeCauseInputSchema, mistakeId: uuidSchema() }),
    kind: z.literal("classifyMistakeCause"),
  }),
  z.object({ input: z.object({ language: z.string() }), kind: z.literal("findMistakePattern") }),
  z.object({ input: z.object({ goalId: uuidSchema() }), kind: z.literal("rememberOnboarding") }),
  z.object({
    input: z.object({ language: z.enum(SUPPORTED_LOCALES) }),
    kind: z.literal("suggestProfileTools"),
  }),
  z.object({
    input: z.object({
      date: z.iso.date(),
      endedAt: z.iso.datetime(),
      goalId: uuidSchema(),
      /** The stop that ended a block and owed the check; absent on one a day's end owed. */
      itemId: uuidSchema().optional(),
      timeZone: z.string(),
    }),
    kind: z.literal("checkDailyInsight"),
  }),
  z.object({
    input: z.object({ factId: uuidSchema(), statement: z.string() }),
    kind: z.literal("checkFactSensitivity"),
  }),
  z.object({
    input: z.object({ orgSlug: z.string(), targetLanguage: z.string(), wordId: uuidSchema() }),
    kind: z.literal("voiceWord"),
  }),
  z.object({ input: z.object({ assetId: uuidSchema() }), kind: z.literal("checkSpeechClip") }),
  z.object({
    input: z.object({
      examBlueprintId: uuidSchema(),
      fixId: uuidSchema(),
      removedSkillIds: z.array(uuidSchema()),
    }),
    kind: z.literal("repairExamGraphPlans"),
  }),
  z.object({
    input: z.object({
      examBlueprintId: uuidSchema().nullable(),
      goalId: uuidSchema(),
      later: z.boolean(),
      paper: z.string().optional(),
    }),
    kind: z.literal("prepareMockSupply"),
  }),
  z.object({
    input: z.object({
      goalId: uuidSchema().nullable(),
      itemIds: z.array(uuidSchema()).min(1),
      mockId: uuidSchema(),
      timeZone: z.string(),
    }),
    kind: z.literal("gradeMockEssays"),
  }),
  z.object({
    input: z.object({ mockId: uuidSchema(), timeZone: z.string() }),
    kind: z.literal("settleMock"),
  }),
  z.object({ input: z.object({ mockId: uuidSchema() }), kind: z.literal("writeSpeakingPaper") }),
  z.object({
    input: z.object({ lessonId: uuidSchema(), version: z.number().int() }),
    kind: z.literal("reviewAlphabetLesson"),
  }),
  z.object({
    input: z.object({ sourceId: uuidSchema() }),
    kind: z.literal("checkUploadVisibility"),
  }),
  z.object({ input: z.object({ sourceId: uuidSchema() }), kind: z.literal("readUpload") }),
  z.object({ input: researchUploadAnswerSchema, kind: z.literal("answerResearchUpload") }),
  z.object({ input: z.object({ documentId: uuidSchema() }), kind: z.literal("readBrandDocument") }),
  z.object({ input: z.object({}), kind: z.literal("endWebPlusBesideStore") }),
  z.object({
    input: z.object({
      locale: z.string(),
      store: z.enum(["apple", "google"]),
      subscriptionId: uuidSchema(),
    }),
    kind: z.literal("askToCancelSecondStorePlus"),
  }),
]);

export type FollowUp = z.infer<typeof followUpSchema>;

/** A saved row: its `revision` ends it only if nobody asked for the same work again since it was read. */
export type OwedFollowUp = FollowUp & { id: string; key: string; revision: number; userId: string };
