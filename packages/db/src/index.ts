import { databaseUrl } from "#database-url";
import { PrismaPg } from "@prisma/adapter-pg";
import { attachDatabasePool } from "@vercel/functions";
import { Prisma, PrismaClient, UsageKind as StoredUsageKind } from "./generated/prisma/client";
import { CONNECTION_TIMEOUT_MS, createDatabasePool } from "./pool";

declare global {
  /** Not `prisma`: a file that forgot to import it would compile and fail when it runs. */
  var zoonkPrismaClient: PrismaClient | undefined;
}

const pool = createDatabasePool(databaseUrl());

attachDatabasePool(pool);

const adapter = new PrismaPg(pool);

const prisma =
  globalThis.zoonkPrismaClient ??
  new PrismaClient({
    adapter,
    /** Prisma's 2s default gives up on a write while the pool would still get it a connection. */
    transactionOptions: { maxWait: CONNECTION_TIMEOUT_MS },
  });

if (process.env.NODE_ENV !== "production") {
  globalThis.zoonkPrismaClient = prisma;
}

/** @public */
export type {
  Absence,
  AcademyCourseKind,
  AnswerExplanation,
  Assignment,
  Attempt,
  AttendanceMark,
  AttendanceMeaning,
  AttendanceRoll,
  BrandBillNoticeKind,
  BrandChargeKind,
  BrandClaimProof,
  BrandDocument,
  BrandDomain,
  BrandHold,
  BrandOpening,
  BrandPage,
  BrandPeriod,
  BrandSite,
  Certificate,
  Chapter,
  ChapterLesson,
  ChapterMindMap,
  ChapterSkill,
  ClassSession,
  ClassSubject,
  CodeRun,
  CurriculumTextUse,
  Concern,
  Contact,
  ContentFix,
  Course,
  ContentWriting,
  ContractPayment,
  ContractPriceUnit,
  ContractProduct,
  CourseCategory,
  CourseChapter,
  CurriculumFramework,
  CurriculumItem,
  CurriculumItemLesson,
  CurriculumItemSkill,
  DailyProgress,
  DataTable,
  Enrollment,
  EvaluationRun,
  ExamBlueprint,
  Feedback,
  FollowUp,
  GenerationStatus,
  Goal,
  GoalSource,
  Guardian,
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
  LearnerSaying,
  LearnerSkill,
  LearnerSource,
  LearningEvent,
  Lesson,
  LessonIcon,
  LessonPin,
  LessonQuestion,
  LessonQuestionContextKind,
  LessonQuestionStatus,
  LessonQuestionThread,
  LessonSkill,
  LiveCallConnection,
  Mark,
  MarkColumn,
  Mastery,
  MediaAsset,
  MeetingSlot,
  MemoryFact,
  MessageDelivery,
  Milestone,
  MindMap,
  Mistake,
  MistakePracticeRound,
  MockExam,
  MockExamAnswer,
  OfficialSchool,
  OnboardingDraft,
  Organization,
  OrganizationContract,
  PersonNote,
  Plan,
  PlanChange,
  PlanItem,
  Product,
  ProductRelease,
  ProfileAnswer,
  PronunciationReview,
  ReadingText,
  School,
  SchoolAgreement,
  SchoolClass,
  SchoolConsent,
  SchoolDue,
  SchoolHistory,
  SchoolImport,
  SchoolKey,
  SchoolKeyKind,
  SchoolKind,
  SchoolYearState,
  SchoolLogin,
  SchoolMessage,
  SchoolPerson,
  SchoolReach,
  SchoolReceipt,
  SchoolRole,
  SchoolSession,
  SchoolYear,
  Session,
  Skill,
  SkillPrerequisite,
  Source,
  SourceChangeNotice,
  SourceLookup,
  SpokenTake,
  SpokenTakeLabel,
  SpokenTakeSurface,
  StaffJobItemStatus,
  Step,
  StepExampleLine,
  StepOptionPicture,
  StudyReminder,
  StudySession,
  StudySessionBlock,
  Subscription,
  TeachingChange,
  TeachingPlan,
  TermResult,
  TestOut,
  TrainingLesson,
  TutorFigure,
  TutorSharedAnswer,
  UsageRecord,
  User,
  UserLearningProfile,
  UserProgress,
  Work,
  WorkAnswer,
  WritingTask,
} from "./generated/prisma/client";

export {
  AttemptEvidence,
  BuddyGlasses,
  BuddyKind,
  ContentFixStatus,
  ContentFixUnit,
  ContentAudience,
  ContentPayer,
  ContentPiece,
  ContentStage,
  ContentWritingState,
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
  StudyBlockStatus,
} from "./generated/prisma/client";

export type { AiCallCreateManyInput } from "./generated/prisma/models/AiCall";
export type { AttemptWhereInput } from "./generated/prisma/models/Attempt";
export type {
  BrandDocumentOrderByWithRelationInput,
  BrandDocumentInclude,
  BrandDocumentWhereInput,
} from "./generated/prisma/models/BrandDocument";
export type { BrandPersonWhereInput } from "./generated/prisma/models/BrandPerson";
export type { CourseWhereInput } from "./generated/prisma/models/Course";
export type { BrandSiteWhereInput } from "./generated/prisma/models/BrandSite";
export type { GoalWhereInput } from "./generated/prisma/models/Goal";
export type { ContactWhereInput } from "./generated/prisma/models/Contact";
export type { SchoolMessageWhereInput } from "./generated/prisma/models/SchoolMessage";
export type { AbsenceInclude, AbsenceWhereInput } from "./generated/prisma/models/Absence";
export type {
  MessageDeliveryGetPayload,
  MessageDeliveryInclude,
} from "./generated/prisma/models/MessageDelivery";
export type { SchoolMessageCreateManyInput } from "./generated/prisma/models/SchoolMessage";
export type { SchoolCreateManyInput, SchoolWhereInput } from "./generated/prisma/models/School";
export type { OnboardingDraftWhereInput } from "./generated/prisma/models/OnboardingDraft";
export type { ChapterMindMapWhereInput } from "./generated/prisma/models/ChapterMindMap";
export type { ContentFixWhereInput } from "./generated/prisma/models/ContentFix";
export type { ContentReviewFlagWhereInput } from "./generated/prisma/models/ContentReviewFlag";
export type { CourseChapterWhereInput } from "./generated/prisma/models/CourseChapter";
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
export type { LanguageConversationWhereInput } from "./generated/prisma/models/LanguageConversation";
export type { OrganizationWhereInput } from "./generated/prisma/models/Organization";
export type { ProductWhereInput } from "./generated/prisma/models/Product";
export type { SourceGetPayload, SourceWhereInput } from "./generated/prisma/models/Source";
export type { SpokenTakeWhereInput } from "./generated/prisma/models/SpokenTake";
export type { StepWhereInput } from "./generated/prisma/models/Step";
export type { SubscriptionWhereInput } from "./generated/prisma/models/Subscription";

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
  isPrismaTransactionTimeoutError,
  isPrismaUniqueConstraintError,
} from "./prisma-errors";

export {
  getAddressWhere,
  getCourseRouteWhere,
  getListedCourseWhere,
  getOpenCourseWhere,
  getPublishedCourseWhere,
  isListedCourse,
} from "./curriculum-filters";
