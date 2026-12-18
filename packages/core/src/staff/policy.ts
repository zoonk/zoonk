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
  "ClipAudit",
  // A learner's spoken takes and the recordings they chose to send: staff open them only through
  // the disputed-recordings tools, which keep retention and log every read.
  "SpokenTake",
];

const strippedFields: Readonly<Record<string, readonly string[]>> = {
  Account: ["accessToken", "refreshToken", "idToken", "password"],
  AnonymousMockAnswer: ["mockKey", "learnerKey"],
  Goal: ["audienceClaimId", "audienceEvidenceHash"],
  // A private map's share link opens it for anyone who holds the code.
  MindMap: ["shareCode"],
  Session: ["token"],
  StudyReminder: ["pushToken"],
  // Google Play stores its purchase token in this shared provider field.
  Subscription: ["providerSubscriptionId"],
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
  Certificate: ["key", "code"],
  Chapter: ["identityKey"],
  Course: ["uncomparableNotesHash"],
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
  MemoryInsight: ["inputHash"],
  Milestone: ["key"],
  MindMap: ["identityKey"],
  Plan: ["inputsKey"],
  Product: ["releasesHash", "unreadableReleasesHash"],
  RateLimit: ["key"],
  Skill: ["identityKey"],
  Source: ["identityKey", "contentHash", "unnoticedFromHash"],
  SourceChangeNotice: ["previousHash", "contentHash"],
  StaffJob: ["key"],
  StepExampleLine: ["contextKey"],
  StepPresentation: ["key"],
  StepSource: ["contentHash"],
  StepVariant: ["key"],
  StepVariantGeneration: ["key"],
  TargetCutoff: ["targetKey"],
  WarmUp: ["identityKey"],
  Word: ["readingKey"],
  WorkClaim: ["key"],
};

export const staffCredentialPolicy = { excludedModels, reviewedFields, strippedFields };
