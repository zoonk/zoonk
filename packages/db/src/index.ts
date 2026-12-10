import { databaseUrl } from "#database-url";
import { PrismaPg } from "@prisma/adapter-pg";
import { attachDatabasePool } from "@vercel/functions";
import { Prisma, PrismaClient, UsageKind as StoredUsageKind } from "./generated/prisma/client";
import { createDatabasePool } from "./pool";

declare global {
  var prisma: PrismaClient | undefined;
}

const pool = createDatabasePool(databaseUrl());

// attachDatabasePool cleans up only where both are set (a Vercel function); anywhere else it only
// reads Date.now() on every checkout, failing Cache Components prerenders (https://github.com/vercel/vercel/issues/17830).
if (process.env.VERCEL_URL && process.env.VERCEL_REGION) {
  attachDatabasePool(pool);
}

const adapter = new PrismaPg(pool);
const prisma = globalThis.prisma ?? new PrismaClient({ adapter });

if (process.env.NODE_ENV !== "production") {
  globalThis.prisma = prisma;
}

/** @public */
export type {
  Session,
  AnswerExplanation,
  Attempt,
  Certificate,
  Chapter,
  ContentFix,
  ChapterLesson,
  ChapterMindMap,
  ChapterSkill,
  Course,
  CourseCategory,
  CourseChapter,
  DailyProgress,
  DataTable,
  EvaluationRun,
  ExamBlueprint,
  Feedback,
  FollowUp,
  GenerationStatus,
  StaffJobItemStatus,
  StaffJobKind,
  Goal,
  GoalSet,
  GoalSetStop,
  GoalSource,
  InstrumentWaitlistEntry,
  Item,
  ItemSet,
  LanguageConversation,
  LanguageLevelTest,
  LanguageSkillGraph,
  LanguageSkillLevel,
  LearnerCondition,
  LearnerMindMap,
  LearnerMindMapOrigin,
  LearnerMindMapStatus,
  ProfileAnswer,
  LearnerSkill,
  LearnerSource,
  LearningEvent,
  Lesson,
  LessonIcon,
  LessonQuestion,
  LessonQuestionContextKind,
  LessonQuestionStatus,
  LessonQuestionThread,
  LessonSkill,
  LiveCallConnection,
  MediaAsset,
  MemoryFact,
  MemoryInsight,
  MindMap,
  Milestone,
  Mistake,
  MockExam,
  MockExamAnswer,
  OnboardingDraft,
  Organization,
  Plan,
  PlanChange,
  PlanItem,
  Product,
  ProductRelease,
  PronunciationReview,
  Skill,
  SkillPrerequisite,
  Source,
  SourceChangeNotice,
  SpokenTake,
  SpokenTakeLabel,
  SpokenTakeSurface,
  Step,
  StepExampleLine,
  StepOptionPicture,
  StepVariant,
  StepVariantGeneration,
  StudySession,
  StudySessionBlock,
  StudyReminder,
  Subscription,
  SuggestedGoal,
  TutorSharedAnswer,
  User,
  UsageRecord,
  CodeRun,
  UserLearningProfile,
  UserProgress,
  WarmUp,
} from "./generated/prisma/client";

export {
  AttemptEvidence,
  BuddyGlasses,
  BuddyKind,
  ContentFixStatus,
  ContentFixUnit,
  ContentAudience,
  CourseFormat,
  CourseLevel,
  FeedbackContentKind,
  FeedbackStatus,
  GoalKind,
  GoalStatus,
  ItemFormat,
  ItemSetKind,
  LanguageConversationKind,
  LanguageSkill,
  ProfileQuestion,
  LearnerSourceOrigin,
  LearningEventKind,
  LibraryVisibility,
  LiveCallEndReason,
  MasteryState,
  MediaKind,
  MemoryCategory,
  MemoryFactStatus,
  MemoryInsightKind,
  MemoryInsightStatus,
  MemoryOrigin,
  MilestoneKind,
  MistakeCause,
  MistakeStatus,
  PlanChangeStatus,
  PlanItemKind,
  PlanItemStatus,
  PlanSetupTask,
  ResearchUploadReason,
  SavedMindMapKind,
  SourceKind,
  StepKind,
  StepVariantKind,
  StudyBlockStatus,
  SuggestedGoalStatus,
} from "./generated/prisma/client";

export type { AiCallCreateManyInput } from "./generated/prisma/models/AiCall";
export type { AttemptWhereInput } from "./generated/prisma/models/Attempt";
export type { ChapterMindMapWhereInput } from "./generated/prisma/models/ChapterMindMap";
export type { ContentFixWhereInput } from "./generated/prisma/models/ContentFix";
export type { CourseGetPayload } from "./generated/prisma/models/Course";
export type {
  LessonGetPayload,
  LessonUncheckedCreateInput,
} from "./generated/prisma/models/Lesson";
export type {
  LessonQuestionGetPayload,
  LessonQuestionWhereInput,
} from "./generated/prisma/models/LessonQuestion";
export type { LessonQuestionThreadGetPayload } from "./generated/prisma/models/LessonQuestionThread";
export type { ProductWhereInput } from "./generated/prisma/models/Product";
export type { SpokenTakeWhereInput } from "./generated/prisma/models/SpokenTake";
export type { StepWhereInput } from "./generated/prisma/models/Step";

// Historical mock writing charges remain in the ledger and still count toward actual spend.
const { mockQuestions: _retiredMockQuestions, ...USAGE_KINDS } = StoredUsageKind;
export { USAGE_KINDS };
export type UsageKind = (typeof USAGE_KINDS)[keyof typeof USAGE_KINDS];

export { prisma };
export const sql = Prisma.sql;
export type Sql = Prisma.Sql;

/** Writes SQL NULL to a nullable JSON column (a plain `null` means JSON null to Prisma). */
export const DbNull = Prisma.DbNull;

/** Matches JSON null and SQL NULL alike in a JSON filter, so a path that isn't there reads as null. */
export const AnyNull = Prisma.AnyNull;

export type TransactionClient = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];

export {
  isPrismaForeignKeyError,
  isPrismaTransactionConflictError,
  isPrismaUniqueConstraintError,
} from "./prisma-errors";

export {
  getCourseRouteWhere,
  getListedCourseWhere,
  getPublishedCourseWhere,
  isListedCourse,
} from "./curriculum-filters";
