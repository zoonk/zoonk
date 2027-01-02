import { schoolModels } from "@zoonk/db/school-models";

import { databaseSchema } from "@zoonk/db/database-schema";
import { isTeamsTable } from "@zoonk/db/teams-tables";

/** What people do at a company that trains them is theirs and the company's. Our staff see its counts in Admin. */
const teamsModels = databaseSchema.models
  .filter(({ table }) => isTeamsTable(table))
  .map(({ name }) => name);

const excludedModels: readonly string[] = [
  "Verification",
  "RestoreKey",
  "OauthClient",
  "OauthResource",
  "OauthClientResource",
  "OauthRefreshToken",
  "OauthAccessToken",
  "OauthConsent",
  "OauthClientAssertion",
  "DeviceCode",
  "Passkey",
  // A learner's spoken takes and the recordings they chose to send: staff open them only through
  // the disputed-recordings tools, which keep retention and log every read.
  "SpokenTake",
  // A school's records belong to the school, lookup tables included. Our staff see its counts in Admin.
  ...schoolModels.map((model) => model.name),
  ...teamsModels,
];

const strippedFields: Readonly<Record<string, readonly string[]>> = {
  Account: ["accessToken", "refreshToken", "idToken", "password"],
  AnonymousMockAnswer: ["mockKey", "learnerKey"],
  // Opens a page nobody claimed yet for anyone who holds it.
  BrandSite: ["previewKey"],
  Goal: ["audienceClaimId", "audienceEvidenceHash"],
  // A private map's share link opens it for anyone who holds the code.
  MindMap: ["shareCode"],
  Session: ["token"],
  // The record somebody publishes to prove an address is their own.
  SiteDomain: ["challenge"],
  StudyReminder: ["pushToken"],
  // Google Play stores its purchase token in the shared provider field. What a company pays for a
  // dollar of our AI is private, and agents paste what they read here into threads and reports.
  Subscription: ["providerSubscriptionId", "aiPriceMicros"],
};

const reviewedFields: Readonly<Record<string, readonly string[]>> = {
  Account: ["accessTokenExpiresAt", "refreshTokenExpiresAt"],
  AiCall: [
    "credential",
    "inputTokens",
    "cacheReadTokens",
    "cacheWriteTokens",
    "outputTokens",
    "reasoningTokens",
  ],
  BrandCharge: ["sourceKey"],
  BrandHold: ["workKey"],
  // A digest of a company's name and place, as people typed them.
  BrandLookup: ["key"],
  // Hashes of a posting's text.
  BrandOpening: ["linesSourceHash", "sourceHash"],
  BrandProblem: ["identityKey"],
  BrandSite: ["jobsHash"],
  Certificate: ["key", "code"],
  Chapter: ["identityKey"],
  ContentFix: ["requestKey"],
  ContentWriting: ["gradeKey", "subjectKey"],
  Course: ["gradeKey", "subjectKey", "uncomparableNotesHash"],
  DataTable: ["requestKey", "sourceHash"],
  EvaluationRun: ["inputHash"],
  Exam: ["identityKey"],
  ExamBlueprint: ["roleKey"],
  ExamCourseWeights: ["targetKey"],
  FollowUp: ["key"],
  Item: ["sourceHash"],
  LanguageSkillGraph: ["promptKey"],
  LawText: ["textHash"],
  LearnerMindMap: ["clientKey", "inputHash"],
  Lesson: ["identityKey"],
  LessonQuestionThread: ["subjectKey"],
  MediaAsset: ["reuseKey"],
  Milestone: ["key"],
  MindMap: ["identityKey"],
  // A digest of a change somebody asked for on their own page.
  PageCheck: ["key"],
  Plan: ["inputsKey"],
  Product: ["releasesHash", "unreadableReleasesHash"],
  ProfileRole: ["lookupKey"],
  RateLimit: ["key"],
  Sentence: ["readingKey"],
  SharedGrade: ["questionHash"],
  Skill: ["identityKey", "lessonOrderKey"],
  SkillTest: ["key"],
  Source: ["identityKey", "contentHash", "unnoticedFromHash"],
  SourceChangeNotice: ["previousHash", "contentHash"],
  StaffJob: ["key"],
  StepExampleLine: ["contextKey"],
  StepSource: ["contentHash"],
  TargetCutoff: ["targetKey"],
  Word: ["readingKey"],
  WorkClaim: ["key"],
};

export const staffCredentialPolicy = { excludedModels, reviewedFields, strippedFields };
