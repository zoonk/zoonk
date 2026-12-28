import { schoolModels } from "@zoonk/db/school-models";

const excludedModels = [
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
];

const strippedFields: Readonly<Record<string, readonly string[]>> = {
  Account: ["accessToken", "refreshToken", "idToken", "password"],
  AnonymousMockAnswer: ["mockKey", "learnerKey"],
  // The record a company publishes to prove an address is its own.
  BrandDomain: ["challenge"],
  // Opens a page nobody claimed yet for anyone who holds it.
  BrandSite: ["previewKey"],
  Goal: ["audienceClaimId", "audienceEvidenceHash"],
  // A private map's share link opens it for anyone who holds the code.
  MindMap: ["shareCode"],
  Session: ["token"],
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
  BrandOpening: ["sourceHash"],
  BrandProblem: ["identityKey"],
  BrandSite: ["jobsHash"],
  Certificate: ["key", "code"],
  Chapter: ["identityKey"],
  ContentFix: ["requestKey"],
  ContentWriting: ["gradeKey", "subjectKey"],
  Course: ["gradeKey", "subjectKey", "uncomparableNotesHash"],
  DataTable: ["requestKey", "sourceHash"],
  EvaluationRun: ["inputHash"],
  ExamBlueprint: ["identityKey"],
  ExamCourseWeights: ["targetKey"],
  FollowUp: ["key"],
  Item: ["sourceHash"],
  LanguageSkillGraph: ["promptKey"],
  LearnerMindMap: ["clientKey", "inputHash"],
  Lesson: ["identityKey"],
  LessonQuestionThread: ["subjectKey"],
  MediaAsset: ["reuseKey"],
  Milestone: ["key"],
  MindMap: ["identityKey"],
  Plan: ["inputsKey"],
  Product: ["releasesHash", "unreadableReleasesHash"],
  RateLimit: ["key"],
  SharedGrade: ["questionHash"],
  Skill: ["identityKey", "lessonOrderKey"],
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
