import { type AnyRelation, One, getColumns } from "drizzle-orm";
import { type AnyPgColumn, getTableConfig } from "drizzle-orm/pg-core";
// oxlint-disable-next-line import/no-namespace -- Every enum there is one of the database's.
import * as enums from "./enums";
import { relations } from "./tables/relations";

type TableName = keyof typeof relations;

/** What staff tools call each table, in commands and in stored records. */
const MODEL_NAMES = {
  academyCourses: "AcademyCourse",
  academyShelfTitles: "AcademyShelfTitle",
  academyShelves: "AcademyShelf",
  academyWrites: "AcademyWrite",
  accessRecords: "AccessRecord",
  accountDeletions: "AccountDeletion",
  accounts: "Account",
  aiCalls: "AiCall",
  aiFailureDismissals: "AiFailureDismissal",
  anonymousExamResults: "AnonymousExamResult",
  anonymousFirstAnswers: "AnonymousFirstAnswer",
  anonymousLevelTests: "AnonymousLevelTest",
  anonymousMockAnswers: "AnonymousMockAnswer",
  answerExplanations: "AnswerExplanation",
  attempts: "Attempt",
  brandBillNotices: "BrandBillNotice",
  brandCharges: "BrandCharge",
  brandClaimDisputes: "BrandClaimDispute",
  brandDocumentSources: "BrandDocumentSource",
  brandDocuments: "BrandDocument",
  brandDomains: "BrandDomain",
  brandGuestSharedDays: "BrandGuestSharedDay",
  brandGuestSpendDays: "BrandGuestSpendDay",
  brandHandoverAgreements: "BrandHandoverAgreement",
  brandHandoverPeople: "BrandHandoverPerson",
  brandHandovers: "BrandHandover",
  brandHolds: "BrandHold",
  brandOpenings: "BrandOpening",
  brandPages: "BrandPage",
  brandPastAddresses: "BrandPastAddress",
  brandPeople: "BrandPerson",
  brandPeriods: "BrandPeriod",
  brandProblemProducts: "BrandProblemProduct",
  brandProblems: "BrandProblem",
  brandSites: "BrandSite",
  brandUnpaidInvoices: "BrandUnpaidInvoice",
  certificates: "Certificate",
  chapterLessons: "ChapterLesson",
  chapterMindMaps: "ChapterMindMap",
  chapterSkills: "ChapterSkill",
  chapterSources: "ChapterSource",
  chapters: "Chapter",
  codeLanguageDemands: "CodeLanguageDemand",
  codeRuns: "CodeRun",
  contentFixes: "ContentFix",
  contentReviewFlags: "ContentReviewFlag",
  contractPayments: "ContractPayment",
  conversationScenarios: "ConversationScenario",
  courseCategories: "CourseCategory",
  courseChapters: "CourseChapter",
  courseFamilies: "CourseFamily",
  courses: "Course",
  dailyProgress: "DailyProgress",
  dataTables: "DataTable",
  deviceCodes: "DeviceCode",
  evaluationRuns: "EvaluationRun",
  examBlueprintWords: "ExamBlueprintWords",
  examBlueprints: "ExamBlueprint",
  examCourseWeights: "ExamCourseWeights",
  examResults: "ExamResult",
  examSkillGraphs: "ExamSkillGraph",
  exchangeRates: "ExchangeRate",
  feedback: "Feedback",
  followUps: "FollowUp",
  goalSources: "GoalSource",
  goalUnderstandings: "GoalUnderstanding",
  goals: "Goal",
  guestSpendDays: "GuestSpendDay",
  instrumentWaitlistEntries: "InstrumentWaitlistEntry",
  invitations: "Invitation",
  itemSets: "ItemSet",
  items: "Item",
  languageConversations: "LanguageConversation",
  languageLevelTests: "LanguageLevelTest",
  languageSkillGraphs: "LanguageSkillGraph",
  languageSkillLevels: "LanguageSkillLevel",
  lawTexts: "LawText",
  learnerCallScenarios: "LearnerCallScenario",
  learnerConditions: "LearnerCondition",
  learnerLanguages: "LearnerLanguage",
  learnerMindMaps: "LearnerMindMap",
  learnerSayings: "LearnerSaying",
  learnerSkills: "LearnerSkill",
  learnerSources: "LearnerSource",
  learnerWords: "LearnerWord",
  learningEvents: "LearningEvent",
  lessonActivityDrafts: "LessonActivityDraft",
  lessonDataTables: "LessonDataTable",
  lessonIcons: "LessonIcon",
  lessonPins: "LessonPin",
  lessonQualityDecisions: "LessonQualityDecision",
  lessonQuestionThreads: "LessonQuestionThread",
  lessonQuestions: "LessonQuestion",
  lessonSentences: "LessonSentence",
  lessonSkills: "LessonSkill",
  lessonSources: "LessonSource",
  lessonWords: "LessonWord",
  lessons: "Lesson",
  liveCallConnections: "LiveCallConnection",
  mediaAssets: "MediaAsset",
  members: "Member",
  memoryFacts: "MemoryFact",
  milestones: "Milestone",
  mindMaps: "MindMap",
  mistakePatterns: "MistakePattern",
  mistakePracticeRounds: "MistakePracticeRound",
  mistakes: "Mistake",
  mockExamAnswers: "MockExamAnswer",
  mockExams: "MockExam",
  mockItemUses: "MockItemUse",
  modelGrades: "ModelGrade",
  newsletterSubscribers: "NewsletterSubscriber",
  oauthAccessTokens: "OauthAccessToken",
  oauthClientAssertions: "OauthClientAssertion",
  oauthClientResources: "OauthClientResource",
  oauthClients: "OauthClient",
  oauthConsents: "OauthConsent",
  oauthRefreshTokens: "OauthRefreshToken",
  oauthResources: "OauthResource",
  onboardingDrafts: "OnboardingDraft",
  onboardingMissions: "OnboardingMissions",
  organizationContracts: "OrganizationContract",
  organizations: "Organization",
  passkeys: "Passkey",
  planChangeSnapshots: "PlanChangeSnapshot",
  planChanges: "PlanChange",
  planItems: "PlanItem",
  plans: "Plan",
  practiceLines: "PracticeLine",
  practiceRuns: "PracticeRun",
  productReleases: "ProductRelease",
  products: "Product",
  profileAnswers: "ProfileAnswer",
  pronunciationReviews: "PronunciationReview",
  rateLimits: "RateLimit",
  restoreKeys: "RestoreKey",
  savedLessons: "SavedLesson",
  savedMindMaps: "SavedMindMap",
  sentences: "Sentence",
  sessions: "Session",
  sharedGrades: "SharedGrade",
  skillOutlineAsks: "SkillOutlineAsk",
  skillPrerequisites: "SkillPrerequisite",
  skills: "Skill",
  sourceChangeNotices: "SourceChangeNotice",
  sourceLookups: "SourceLookup",
  sourceRedirects: "SourceRedirect",
  sourceUploads: "SourceUpload",
  sources: "Source",
  spokenTakes: "SpokenTake",
  staffJobItems: "StaffJobItem",
  staffJobs: "StaffJob",
  stepExampleLines: "StepExampleLine",
  stepOptionPictures: "StepOptionPicture",
  stepSources: "StepSource",
  steps: "Step",
  studyReminders: "StudyReminder",
  studySessionBlocks: "StudySessionBlock",
  studySessions: "StudySession",
  subscriptions: "Subscription",
  targetCutoffs: "TargetCutoff",
  teachingChanges: "TeachingChange",
  teamsAssignmentTargets: "TeamsAssignmentTarget",
  teamsAssignments: "TeamsAssignment",
  teamsCompanies: "TeamsCompany",
  teamsEditions: "TeamsEdition",
  teamsGroupPeople: "TeamsGroupPerson",
  teamsGroups: "TeamsGroup",
  teamsHistories: "TeamsHistory",
  teamsImports: "TeamsImport",
  teamsLinks: "TeamsLink",
  teamsMessages: "TeamsMessage",
  teamsNotes: "TeamsNote",
  teamsOwnAnswers: "TeamsOwnAnswer",
  teamsOwnParts: "TeamsOwnPart",
  teamsPaths: "TeamsPath",
  teamsPeople: "TeamsPerson",
  teamsPoints: "TeamsPoint",
  teamsProofs: "TeamsProof",
  teamsProposals: "TeamsProposal",
  teamsSavedLessons: "TeamsSavedLesson",
  teamsShownPractices: "TeamsShownPractice",
  teamsSituations: "TeamsSituation",
  teamsStays: "TeamsStay",
  teamsTexts: "TeamsText",
  teamsTopics: "TeamsTopics",
  teamsTrainings: "TeamsTraining",
  teamsWorks: "TeamsWork",
  testOuts: "TestOut",
  tutorFigures: "TutorFigure",
  tutorQuestionActivities: "TutorQuestionActivity",
  tutorSharedAnswers: "TutorSharedAnswer",
  usageRecords: "UsageRecord",
  userLearningProfiles: "UserLearningProfile",
  userProgress: "UserProgress",
  users: "User",
  verifications: "Verification",
  wordMeaningReviews: "WordMeaningReview",
  wordPronunciations: "WordPronunciation",
  words: "Word",
  workClaims: "WorkClaim",
  writingAdmissions: "WritingAdmission",
  writingPromptSpends: "WritingPromptSpend",
} as const satisfies Record<TableName, string>;

export type DatabaseField = {
  isId: boolean;
  isList: boolean;
  isRequired: boolean;
  isUuid: boolean;
  kind: "enum" | "object" | "scalar";
  name: string;
  type: string;
};

export type DatabaseModel = {
  fields: DatabaseField[];
  name: string;
  primaryKey: string[];
  /** Its key in `tables` and `db.query`. */
  table: TableName;
};

/** A column's SQL type without its length, and the name staff tools show for it. */
const TYPE_NAMES: Record<string, string> = {
  bigint: "BigInt",
  boolean: "Boolean",
  bytea: "Bytes",
  char: "String",
  date: "DateTime",
  "double precision": "Float",
  integer: "Int",
  jsonb: "Json",
  numeric: "Decimal",
  smallint: "Int",
  text: "String",
  timestamp: "DateTime",
  uuid: "String",
  varchar: "String",
};

const enumValues = new Map(
  Object.entries(enums).map(([name, values]) => [name, Object.values<string>(values)]),
);

/** The one enum the database names another way. */
const ENUM_NAMES: Record<string, string> = { LibraryStepKind: "StepKind" };

function toColumnField(
  name: string,
  column: AnyPgColumn,
  primaryKey: readonly string[],
): DatabaseField {
  const sqlType = column.getSQLType().replaceAll(/"|\s*\(.*\)/gu, "");
  const enumName = ENUM_NAMES[sqlType] ?? sqlType;
  const isEnum = enumValues.has(enumName);
  const type = isEnum ? enumName : TYPE_NAMES[sqlType];

  if (!type) {
    throw new Error(`The column ${name} has a type staff tools have no name for: ${sqlType}`);
  }

  return {
    isId: primaryKey.length === 1 && primaryKey[0] === name,
    isList: column.dimensions > 0,
    isRequired: column.notNull,
    isUuid: sqlType === "uuid",
    kind: isEnum ? "enum" : "scalar",
    name,
    type,
  };
}

function toModel(table: TableName): DatabaseModel {
  const { relations: related, table: source } = relations[table];
  const columns = Object.entries<AnyPgColumn>(getColumns(source));
  const composite = getTableConfig(source).primaryKeys.flatMap((key) => key.columns);

  const primaryKey =
    composite.length > 0
      ? composite.flatMap((key) =>
          columns.filter(([, column]) => column.name === key.name).map(([name]) => name),
        )
      : columns.filter(([, column]) => column.primary).map(([name]) => name);

  return {
    fields: [
      ...columns.map(([name, column]) => toColumnField(name, column, primaryKey)),
      ...Object.entries<AnyRelation>(related).map(([name, relation]) => ({
        isId: false,
        isList: relation.relationType === "many",
        isRequired: relation instanceof One ? !relation.optional : true,
        isUuid: false,
        kind: "object" as const,
        name,
        // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- A relation names one of `relations`' tables, typed as text.
        type: MODEL_NAMES[relation.targetTableName as TableName],
      })),
    ],
    name: MODEL_NAMES[table],
    primaryKey,
    table,
  };
}

// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- `Object.keys` types keys as text.
const tableNames = Object.keys(MODEL_NAMES) as TableName[];

/** Every table, column and relation, for the staff tools that read any of them by name. */
export const databaseSchema = {
  enums: [...enumValues].map(([name, values]) => ({ name, values })),
  models: tableNames.map((table) => toModel(table)),
};
