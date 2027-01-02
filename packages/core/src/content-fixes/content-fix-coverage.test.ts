import { databaseSchema } from "@zoonk/db/database-schema";
import { ItemFormat, StepKind } from "@zoonk/db/enums";
import { schoolModels } from "@zoonk/db/school-models";
import { isTeamsTable } from "@zoonk/db/teams-tables";
import { describe, expect, it } from "vitest";
import { COMPANY_MODELS, FIXABLE_MODELS, FIX_HANDLERS } from "./handlers/registry";

const PROPOSABLE = new Set(
  FIX_HANDLERS.flatMap((handler) => (handler.proposal ? [`${handler.model} ${handler.op}`] : [])),
);

/** Rows another model's operation rewrites as one collection. */
const FIXED_THROUGH: Record<string, string> = {
  BrandTopicWord: "BrandTopic set",
  ChapterLesson: "Chapter setLessons",
  ChapterSkill: "Chapter setSkills",
  CourseCategory: "Course setCategories",
  CourseChapter: "Course setChapters",
  Exam: "ExamBlueprint set",
  LessonDrawing: "Lesson setDrawing",
  LessonSkill: "Lesson setSkills",
  OpeningLine: "BrandOpening set",
  OpeningLineWord: "BrandOpening set",
  OpeningProduct: "BrandOpening set",
  SkillPrerequisite: "Skill setPrerequisites",
  StepOptionPicture: "Step setOptions",
};

const ONE_LEARNERS = "One learner's own data or a snapshot of it, never shared content.";
const SIGN_IN = "Sign-in, account or billing data.";
const PERSON_OWN = "Someone's own page, which they write.";
const COMPANY_OWN = "A company's own page, which the company edits.";
const BOOKKEEPING = "Generation, grading or operations bookkeeping learners never read.";
const OFFICIAL_LIST = "A publisher's own list, loaded again when they change it.";
const SCHOOL_OWN = "A school's own records, which no fix or staff command may reach.";

/** Ours in the same tables, and fixed like the rest of what we write. */
const SCHOOL_FIXED = new Set([
  "CurriculumItem",
  "CurriculumItemLesson",
  "TeachingPlan",
  "WritingTask",
]);

const SCHOOL_LIBRARY: Record<string, string> = {
  CurriculumFramework: OFFICIAL_LIST,
  CurriculumItemSkill: "Which skills an official item needs, linked again when one changes.",
};

const TEAMS_OWN = "A company's own training and what one person did in it, which no fix may reach.";

/**
 * What no content fix changes, each with why. `Model: part` names a refused part of a model that
 * is otherwise fixable.
 */
const NOT_FIXED: Record<string, string> = {
  ...Object.fromEntries(
    schoolModels
      .filter(({ name }) => !SCHOOL_FIXED.has(name))
      .map(({ name }) => [name, SCHOOL_OWN]),
  ),
  ...SCHOOL_LIBRARY,
  AccessRecord: SIGN_IN,
  Account: SIGN_IN,
  AccountDeletion: SIGN_IN,
  AiCall: BOOKKEEPING,
  AiFailureDismissal: BOOKKEEPING,
  AnonymousExamResult: ONE_LEARNERS,
  AnonymousFirstAnswer: ONE_LEARNERS,
  AnonymousLevelTest: ONE_LEARNERS,
  AnonymousMockAnswer: ONE_LEARNERS,
  Attempt: ONE_LEARNERS,
  Block: "Who someone keeps away from their own page.",
  BrandAttachment: COMPANY_OWN,
  BrandBillNotice: SIGN_IN,
  BrandCharge: SIGN_IN,
  BrandClaimDispute: SIGN_IN,
  BrandDocumentSource: COMPANY_OWN,
  BrandDraftAsk: COMPANY_OWN,
  BrandFinish: ONE_LEARNERS,
  BrandFont: COMPANY_OWN,
  BrandGuestSharedDay: SIGN_IN,
  BrandGuestSpendDay: SIGN_IN,
  BrandHandover: SIGN_IN,
  BrandHandoverAgreement: SIGN_IN,
  BrandHandoverPerson: SIGN_IN,
  BrandHold: SIGN_IN,
  BrandLessonDay: BOOKKEEPING,
  BrandLessonDraft: COMPANY_OWN,
  BrandLookup: "Which brand a name people typed led to; the brand it made is fixed as one.",
  BrandPastAddress: COMPANY_OWN,
  BrandPeriod: SIGN_IN,
  BrandPerson: ONE_LEARNERS,
  BrandProblemProduct: COMPANY_OWN,
  BrandScreenDay: BOOKKEEPING,
  BrandUnpaidInvoice: SIGN_IN,
  Certificate: ONE_LEARNERS,
  "Chapter: merging": "Structure fixes rearrange existing rows only.",
  ChapterSource:
    "Which pages a company's answer was written from, picked again when it's written again.",
  CodeLanguageDemand: BOOKKEEPING,
  CodeRun: ONE_LEARNERS,
  ContentFix: "The fixes themselves; revert proposes an inverse fix.",
  ContentReviewFlag: BOOKKEEPING,
  ContentWriting: BOOKKEEPING,
  ContractPayment: SIGN_IN,
  "Course: merging": "Structure fixes rearrange existing rows only.",
  CourseFamily: "Holds only an id grouping a course's editions in other languages.",
  DailyProgress: ONE_LEARNERS,
  DataTable:
    "Observations are rebuilt from official cells. Fixes can correct the source or the visual that used it.",
  DeviceCode: SIGN_IN,
  EvaluationRun: BOOKKEEPING,
  ExamResult: ONE_LEARNERS,
  ExchangeRate: BOOKKEEPING,
  Feedback: ONE_LEARNERS,
  Follow: ONE_LEARNERS,
  FollowUp: BOOKKEEPING,
  Goal: ONE_LEARNERS,
  GoalSource: ONE_LEARNERS,
  GoalUnderstanding: ONE_LEARNERS,
  GuestSpendDay: SIGN_IN,
  InstrumentWaitlistEntry: ONE_LEARNERS,
  Interest: PERSON_OWN,
  Invitation: SIGN_IN,
  "Item: a private skill's question": "Private content is one learner's.",
  LanguageConversation: ONE_LEARNERS,
  LanguageSkillLevel: ONE_LEARNERS,
  LawText: "An official page a law's card cites, read again by code and settled by staff in Admin.",
  LearnerCallScenario: ONE_LEARNERS,
  LearnerCondition: ONE_LEARNERS,
  LearnerLanguage: ONE_LEARNERS,
  LearnerMindMap: ONE_LEARNERS,
  LearnerSaying: ONE_LEARNERS,
  LearnerSkill: ONE_LEARNERS,
  LearnerSource: ONE_LEARNERS,
  LearnerWord: ONE_LEARNERS,
  LearningEvent: ONE_LEARNERS,
  "Lesson: merging": "Structure fixes rearrange existing rows only.",
  LessonActivityDraft: "A staff draft of a lesson fix; the fix it drafts is what's reviewed.",
  LessonDataTable: "Generation records which confirmed tables were available to a lesson.",
  LessonPin: BOOKKEEPING,
  LessonQualityDecision: BOOKKEEPING,
  LessonQuestion: ONE_LEARNERS,
  LessonQuestionThread: ONE_LEARNERS,
  LiveCallConnection: BOOKKEEPING,
  "MediaAsset: pixels": "A fix stores no image; a wrong screen picture is detached.",
  Member: SIGN_IN,
  MemoryFact: ONE_LEARNERS,
  Milestone: ONE_LEARNERS,
  "MindMap: a private map": "Private content is one learner's.",
  Mistake: ONE_LEARNERS,
  MistakePattern: ONE_LEARNERS,
  MistakePracticeRound: ONE_LEARNERS,
  MockExam: ONE_LEARNERS,
  MockExamAnswer: ONE_LEARNERS,
  MockItemUse: ONE_LEARNERS,
  ModelGrade: BOOKKEEPING,
  NewsletterSubscriber: "One person's newsletter address and language, never shared content.",
  OauthAccessToken: SIGN_IN,
  OauthClient: SIGN_IN,
  OauthClientAssertion: SIGN_IN,
  OauthClientResource: SIGN_IN,
  OauthConsent: SIGN_IN,
  OauthRefreshToken: SIGN_IN,
  OauthResource: SIGN_IN,
  OnboardingDraft: ONE_LEARNERS,
  OnboardingMissions: ONE_LEARNERS,
  OpeningLineSkill: "Which skills a job's line asks for, matched again when its lessons change.",
  "Organization: an account's organization":
    "Better Auth owns organizations research didn't write.",
  OrganizationContract: SIGN_IN,
  PageCheck: PERSON_OWN,
  PageRemoval: BOOKKEEPING,
  PageRequest: "What staff asked for; the course or exam it made is fixed as one.",
  Passkey: SIGN_IN,
  PastUsername: SIGN_IN,
  Plan: ONE_LEARNERS,
  PlanChange: ONE_LEARNERS,
  PlanChangeSnapshot: ONE_LEARNERS,
  PlanItem: ONE_LEARNERS,
  PostingWork: BOOKKEEPING,
  Profile: PERSON_OWN,
  ProfileAnswer: ONE_LEARNERS,
  ProfileLink: PERSON_OWN,
  ProfileRole: PERSON_OWN,
  ProfileSkill: PERSON_OWN,
  ProfileSkillUse: PERSON_OWN,
  Project: PERSON_OWN,
  PronunciationReview: ONE_LEARNERS,
  RateLimit: SIGN_IN,
  Report: "What a visitor reported about a page, which staff answer in Admin.",
  RestoreKey: SIGN_IN,
  SavedLesson: ONE_LEARNERS,
  SavedMindMap: ONE_LEARNERS,
  SchoolAiDay: BOOKKEEPING,
  Session: SIGN_IN,
  SiteDomain: "A company's or a person's own address, which they change.",
  "Skill: creating, deleting or merging": "Structure fixes rearrange existing rows only.",
  SkillOutlineAsk: ONE_LEARNERS,
  SkillTest: ONE_LEARNERS,
  SourceLookup: "A cached search result; the Source it found is fixable.",
  SourceRedirect: ONE_LEARNERS,
  SourceUpload: ONE_LEARNERS,
  SpokenTake: ONE_LEARNERS,
  StaffJob: "A staff command working through many targets; the fixes it drafts are reviewed.",
  StaffJobItem: "A target of a staff command; the fix it drafts is reviewed.",
  "Step: a new picture option": "Every picture option needs a generated picture.",
  "Step: a new screen picture": "A fix stores no image; it can only detach a wrong one.",
  "Step: kind, ids or entry counts outside options": "Learners mid-lesson are graded by them.",
  StepExampleLine: ONE_LEARNERS,
  StudyReminder: ONE_LEARNERS,
  StudySession: ONE_LEARNERS,
  StudySessionBlock: ONE_LEARNERS,
  Subscription: SIGN_IN,
  TeachingChange: ONE_LEARNERS,
  TestOut: ONE_LEARNERS,
  TutorQuestionActivity: ONE_LEARNERS,
  UsageRecord: SIGN_IN,
  User: SIGN_IN,
  UserLearningProfile: ONE_LEARNERS,
  UserProgress: ONE_LEARNERS,
  Verification: SIGN_IN,
  "Word: text other lessons' tiles find it by, beyond its case":
    "Tiles look the row up by their text.",
  WordMeaningReview: ONE_LEARNERS,
  WorkClaim: ONE_LEARNERS,
  WritingAdmission: ONE_LEARNERS,
  WritingPromptSpend: BOOKKEEPING,
  ...Object.fromEntries(
    databaseSchema.models
      .filter(({ table }) => isTeamsTable(table))
      .map(({ name }) => [name, TEAMS_OWN]),
  ),
};

const ITEM_SET = "ItemSet replace";
const STEP_SET = "Step set";
const WORD_PATHS = ["Word set", "LessonWord set", "Word revoice"];
const SENTENCE_PATHS = ["Sentence set", "LessonSentence set", "Sentence revoice"];

const SCREEN_PATHS: Record<StepKind, readonly string[]> = {
  activity: [STEP_SET, "Step setOptions"],
  alphabet: [STEP_SET],
  check: [STEP_SET, "Step setOptions", "Item set"],
  explanation: [STEP_SET],
  fillBlank: [STEP_SET],
  hook: [STEP_SET, "Step setOptions"],
  listening: SENTENCE_PATHS,
  matchColumns: [STEP_SET],
  multipleChoice: [STEP_SET, "Step setOptions"],
  reading: SENTENCE_PATHS,
  reply: [STEP_SET, ...SENTENCE_PATHS],
  spokenAnswer: [STEP_SET, "Sentence set"],
  summary: [STEP_SET],
  translation: WORD_PATHS,
  typedAnswer: [STEP_SET],
  vocabulary: WORD_PATHS,
  workedExample: [STEP_SET],
};

const QUESTION_PATHS: Record<ItemFormat, readonly string[]> = {
  essay: ["Item replace", ITEM_SET],
  matchPairs: ["Item replace", ITEM_SET],
  multipleChoice: ["Item set", "Item replace", ITEM_SET],
  numeric: ["Item set", "Item replace", ITEM_SET],
  order: ["Item replace", ITEM_SET],
  spoken: ["Item replace", ITEM_SET],
  trueFalse: ["Item set", "Item replace", ITEM_SET],
  typed: ["Item replace", ITEM_SET],
};

describe("content fix coverage", () => {
  const fixable = [...new Set([...FIXABLE_MODELS.keys(), ...COMPANY_MODELS.brands.keys()])];
  const excludedParts = Object.keys(NOT_FIXED).filter((key) => key.includes(":"));

  it("gives every table one fix path or written exclusion", () => {
    const declared = [
      ...fixable,
      ...Object.keys(FIXED_THROUGH),
      ...Object.keys(NOT_FIXED).filter((key) => !key.includes(":")),
    ];

    const models = databaseSchema.models.map((model) => model.name);

    expect({
      duplicated: declared.filter((name, index) => declared.indexOf(name) !== index),
      missing: models.filter((model) => !declared.includes(model)),
      stale: declared.filter((name) => !models.includes(name)),
    }).toStrictEqual({ duplicated: [], missing: [], stale: [] });
  });

  it("routes every screen kind and question format to operations the registry proposes", () => {
    const paths = [
      ...Object.values(StepKind).flatMap((kind) => SCREEN_PATHS[kind]),
      ...Object.values(ItemFormat).flatMap((format) => QUESTION_PATHS[format]),
      ...Object.values(FIXED_THROUGH),
    ];

    expect({
      paths: paths.filter((path) => !PROPOSABLE.has(path)),
      refusedParts: excludedParts.filter((key) => !fixable.includes(key.split(":")[0] ?? "")),
    }).toStrictEqual({ paths: [], refusedParts: [] });
  });
});
