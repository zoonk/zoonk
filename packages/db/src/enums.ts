export const GenerationStatus = {
  pending: "pending",
  running: "running",
  completed: "completed",
  failed: "failed",
} as const;
export type GenerationStatus = (typeof GenerationStatus)[keyof typeof GenerationStatus];

export const LessonQuestionContextKind = {
  lesson: "lesson",
  step: "step",
  answer: "answer",
  chapter: "chapter",
  plan: "plan",
  mock: "mock",
  subject: "subject",
  item: "item",
  call: "call",
} as const;
export type LessonQuestionContextKind =
  (typeof LessonQuestionContextKind)[keyof typeof LessonQuestionContextKind];

export const TutorThreadKind = {
  lesson: "lesson",
  chapter: "chapter",
  plan: "plan",
  mock: "mock",
  subject: "subject",
  item: "item",
  call: "call",
} as const;
export type TutorThreadKind = (typeof TutorThreadKind)[keyof typeof TutorThreadKind];

export const LessonQuestionStatus = {
  pending: "pending",
  running: "running",
  completed: "completed",
  failed: "failed",
} as const;
export type LessonQuestionStatus = (typeof LessonQuestionStatus)[keyof typeof LessonQuestionStatus];

export const CourseFormat = {
  coding: "coding",
  core: "core",
  exam: "exam",
  instrument: "instrument",
  language: "language",
  personalized: "personalized",
  practical: "practical",
  question: "question",
} as const;
export type CourseFormat = (typeof CourseFormat)[keyof typeof CourseFormat];

export const SubscriptionProvider = {
  stripe: "stripe",
  google: "google",
  apple: "apple",
  zoonk: "zoonk",
} as const;
export type SubscriptionProvider = (typeof SubscriptionProvider)[keyof typeof SubscriptionProvider];

export const BrandSiteState = {
  reading: "reading",
  /** Its website was read, so we know the company, and nothing is written yet. */
  found: "found",
  /** Its academy is written, and only its own team sees it. */
  draft: "draft",
  ready: "ready",
  unreadable: "unreadable",
  needsProof: "needsProof",
  refused: "refused",
} as const;
export type BrandSiteState = (typeof BrandSiteState)[keyof typeof BrandSiteState];

export const BrandClaimProof = {
  email: "email",
  tag: "tag",
  file: "file",
  dns: "dns",
  /** It and the company's own website link to each other, which counts for a help center kept at a host. */
  link: "link",
} as const;
export type BrandClaimProof = (typeof BrandClaimProof)[keyof typeof BrandClaimProof];

export const BrandClaimOutcome = { granted: "granted", kept: "kept" } as const;
export type BrandClaimOutcome = (typeof BrandClaimOutcome)[keyof typeof BrandClaimOutcome];

export const BrandOpeningStatus = { open: "open", closed: "closed" } as const;
export type BrandOpeningStatus = (typeof BrandOpeningStatus)[keyof typeof BrandOpeningStatus];

/** In the order a posting's page shows them. */
export const OpeningSection = {
  about: "about",
  does: "does",
  asks: "asks",
  plus: "plus",
  offers: "offers",
  steps: "steps",
  company: "company",
} as const;
export type OpeningSection = (typeof OpeningSection)[keyof typeof OpeningSection];

export const OpeningEmployment = {
  fullTime: "fullTime",
  partTime: "partTime",
  contract: "contract",
  internship: "internship",
  temporary: "temporary",
} as const;
export type OpeningEmployment = (typeof OpeningEmployment)[keyof typeof OpeningEmployment];

export const OpeningWorkMode = { onSite: "onSite", hybrid: "hybrid", remote: "remote" } as const;
export type OpeningWorkMode = (typeof OpeningWorkMode)[keyof typeof OpeningWorkMode];

export const OpeningPayPeriod = { hour: "hour", month: "month", year: "year" } as const;
export type OpeningPayPeriod = (typeof OpeningPayPeriod)[keyof typeof OpeningPayPeriod];

export const BrandDocumentOrigin = { site: "site", upload: "upload", github: "github" } as const;
export type BrandDocumentOrigin = (typeof BrandDocumentOrigin)[keyof typeof BrandDocumentOrigin];

export const BrandDocumentAudience = { public: "public", team: "team" } as const;
export type BrandDocumentAudience =
  (typeof BrandDocumentAudience)[keyof typeof BrandDocumentAudience];

export const BrandDocumentTopic = { product: "product", culture: "culture" } as const;
export type BrandDocumentTopic = (typeof BrandDocumentTopic)[keyof typeof BrandDocumentTopic];

export const BrandDocumentState = {
  owed: "owed",
  reading: "reading",
  ready: "ready",
  failed: "failed",
} as const;
export type BrandDocumentState = (typeof BrandDocumentState)[keyof typeof BrandDocumentState];

export const BrandDocumentProblem = {
  blocked: "blocked",
  notFound: "notFound",
  empty: "empty",
  unsupported: "unsupported",
  tooBig: "tooBig",
  /** A file with a page that can't be read, so none of it is used. */
  pagesUnread: "pagesUnread",
} as const;
export type BrandDocumentProblem = (typeof BrandDocumentProblem)[keyof typeof BrandDocumentProblem];

export const BrandBillNoticeKind = {
  limitNear: "limitNear",
  limitReached: "limitReached",
  usageJump: "usageJump",
  paymentFailed: "paymentFailed",
  /** Of our own ceiling on a company that never paid a bill, not of the limit it set. */
  ceilingNear: "ceilingNear",
  ceilingReached: "ceilingReached",
} as const;
export type BrandBillNoticeKind = (typeof BrandBillNoticeKind)[keyof typeof BrandBillNoticeKind];

export const BrandChargeKind = {
  ai: "ai",
  lesson: "lesson",
  /** A month's people, by the day. Never inside the limit on AI. */
  people: "people",
} as const;
export type BrandChargeKind = (typeof BrandChargeKind)[keyof typeof BrandChargeKind];

export const AcademyCourseKind = {
  /** Why its product is worth it, for someone deciding. */
  why: "why",
  howTo: "howTo",
} as const;
export type AcademyCourseKind = (typeof AcademyCourseKind)[keyof typeof AcademyCourseKind];

export const DraftAskKind = {
  recording: "recording",
  /** One lesson, from links, files and pictures. */
  material: "material",
  /** The lessons of a course, suggested from what the company has. */
  course: "course",
  /** One lesson of a course, from its own pages. */
  lesson: "lesson",
  /** The same lesson, in another language. */
  language: "language",
} as const;
export type DraftAskKind = (typeof DraftAskKind)[keyof typeof DraftAskKind];

/** What the person who pressed waits for. */
export const DraftAskState = {
  reading: "reading",
  /** Their own device to cut the pictures out of the recording, which only it has. */
  cutting: "cutting",
  ready: "ready",
  failed: "failed",
} as const;
export type DraftAskState = (typeof DraftAskState)[keyof typeof DraftAskState];

export const DraftAskProblem = {
  noSteps: "noSteps",
  /** The material shows no way to do anything, and `report` says what would. */
  noLesson: "noLesson",
  /** It said something the material doesn't. */
  madeUp: "madeUp",
  /** Past what one course is suggested from. */
  tooMuch: "tooMuch",
  unreadable: "unreadable",
  /** Ours: pressing again can work. */
  broke: "broke",
} as const;
export type DraftAskProblem = (typeof DraftAskProblem)[keyof typeof DraftAskProblem];

export const CertificateKind = { course: "course", languageLevel: "languageLevel" } as const;
export type CertificateKind = (typeof CertificateKind)[keyof typeof CertificateKind];

export const CodeRunStop = {
  done: "done",
  error: "error",
  timeout: "timeout",
  tooMuchOutput: "tooMuchOutput",
  unavailable: "unavailable",
} as const;
export type CodeRunStop = (typeof CodeRunStop)[keyof typeof CodeRunStop];

export const ContentFixStatus = {
  proposed: "proposed",
  approved: "approved",
  applied: "applied",
  rejected: "rejected",
  stale: "stale",
  /** Its proposer took it back before anyone approved it. */
  withdrawn: "withdrawn",
} as const;
export type ContentFixStatus = (typeof ContentFixStatus)[keyof typeof ContentFixStatus];

export const ContentFixUnit = {
  course: "course",
  chapter: "chapter",
  lesson: "lesson",
  item: "item",
  levelTest: "levelTest",
  skill: "skill",
  source: "source",
  mediaAsset: "mediaAsset",
  examBlueprint: "examBlueprint",
  itemSet: "itemSet",
  word: "word",
  sentence: "sentence",
  examSkillGraph: "examSkillGraph",
  languageSkillGraph: "languageSkillGraph",
  product: "product",
  organization: "organization",
  mindMap: "mindMap",
  lessonIcon: "lessonIcon",
  brandPage: "brandPage",
  brandDocument: "brandDocument",
  brandOpening: "brandOpening",
  brandProblem: "brandProblem",
  officialItem: "officialItem",
} as const;
export type ContentFixUnit = (typeof ContentFixUnit)[keyof typeof ContentFixUnit];

/** What's written for one official item. */
export const ContentPiece = {
  /** The class, its activity, its worksheet and its quick check. */
  classPlan: "classPlan",
  lessons: "lessons",
  /** A language outline (zero minutes), then each lesson by id. */
  languageLesson: "languageLesson",
  /** The questions of the check that finds where a student of a language starts, one set for each pair. */
  levelTest: "levelTest",
  /** One lesson from a teacher's own file, only for their school. `itemId` is the lesson's. */
  ownLesson: "ownLesson",
  /** Some questions on one skill, whose `itemId` is the skill's, or on a topic no skill was found for yet. */
  questions: "questions",
  /** One lesson of everyone's, on a topic no official item asks. `itemId` is the lesson's. */
  topicLesson: "topicLesson",
  /** A text for students to write, for an item that's about writing. */
  writingTask: "writingTask",
} as const;
export type ContentPiece = (typeof ContentPiece)[keyof typeof ContentPiece];

/** Whose money it is. */
export const ContentPayer = {
  contract: "contract",
  trial: "trial",
  /** Zoonk's, for what our team writes ahead. */
  zoonk: "zoonk",
} as const;
export type ContentPayer = (typeof ContentPayer)[keyof typeof ContentPayer];

export const ContentWritingState = {
  writing: "writing",
  written: "written",
  /** Its readers wouldn't let it through, or it failed too many times. */
  stopped: "stopped",
} as const;
export type ContentWritingState = (typeof ContentWritingState)[keyof typeof ContentWritingState];

/** Who a lesson is written for, when it isn't today's readers. Compared as strictly as the audience. */
export const ContentStage = {
  /** About 8 to 10. */
  children: "children",
  /** 6 and 7: they barely read, so a voice says what the screens show. */
  firstReaders: "firstReaders",
  /** About 11 to 14. */
  youngTeens: "youngTeens",
} as const;
export type ContentStage = (typeof ContentStage)[keyof typeof ContentStage];

/**
 * A private course is built from one learner's own material or for a private subject: `userId` is
 * its owner, and it is never indexed or reused.
 */
export const ContentAudience = { practitioner: "practitioner" } as const;
export type ContentAudience = (typeof ContentAudience)[keyof typeof ContentAudience];

/**
 * `handedIn` is a closed paper whose progress hasn't settled yet: its `result` is set once every
 * answer has a verdict, and `finished` follows when the `settleMock` follow-up has recorded it.
 */
export const MockExamStatus = {
  active: "active",
  handedIn: "handedIn",
  finished: "finished",
} as const;
export type MockExamStatus = (typeof MockExamStatus)[keyof typeof MockExamStatus];

export const FeedbackContentKind = {
  course: "course",
  chapter: "chapter",
  lesson: "lesson",
  step: "step",
  item: "item",
  mediaAsset: "mediaAsset",
  answerExplanation: "answerExplanation",
  lessonQuestion: "lessonQuestion",
  plan: "plan",
  planChange: "planChange",
} as const;
export type FeedbackContentKind = (typeof FeedbackContentKind)[keyof typeof FeedbackContentKind];

export const FeedbackStatus = { new: "new", read: "read", replied: "replied" } as const;
export type FeedbackStatus = (typeof FeedbackStatus)[keyof typeof FeedbackStatus];

export const FollowUpKind = {
  placeExamSkills: "placeExamSkills",
  refreshPath: "refreshPath",
  prepareGoal: "prepareGoal",
  prepareGoalLessons: "prepareGoalLessons",
  judgeGoalAudience: "judgeGoalAudience",
  prepareMockSupply: "prepareMockSupply",
  preparePlacementItems: "preparePlacementItems",
  prepareLevelTestBank: "prepareLevelTestBank",
  replenishLevelTestChecks: "replenishLevelTestChecks",
  rebuildGoalCurriculum: "rebuildGoalCurriculum",
  writeLesson: "writeLesson",
  writeSecondTake: "writeSecondTake",
  classifyMistakeCause: "classifyMistakeCause",
  findMistakePattern: "findMistakePattern",
  suggestProfileTools: "suggestProfileTools",
  drawTutorFigure: "drawTutorFigure",
  rememberOnboarding: "rememberOnboarding",
  checkFactSensitivity: "checkFactSensitivity",
  voiceWord: "voiceWord",
  checkSpeechClip: "checkSpeechClip",
  gradeMockEssays: "gradeMockEssays",
  writeSpeakingPaper: "writeSpeakingPaper",
  reviewAlphabetLesson: "reviewAlphabetLesson",
  checkUploadVisibility: "checkUploadVisibility",
  readUpload: "readUpload",
  answerResearchUpload: "answerResearchUpload",
  endWebPlusBesideStore: "endWebPlusBesideStore",
  askToCancelSecondStorePlus: "askToCancelSecondStorePlus",
  settleSessionDay: "settleSessionDay",
  settleTestOutPlans: "settleTestOutPlans",
  expirePersonPage: "expirePersonPage",
  findRoleBrands: "findRoleBrands",
  keepGooglePhoto: "keepGooglePhoto",
  makeChapterMindMap: "makeChapterMindMap",
  makeMindMap: "makeMindMap",
  prepareContentFixMedia: "prepareContentFixMedia",
  voiceContentFix: "voiceContentFix",
  writeSentenceOrders: "writeSentenceOrders",
  updateLessonsShowing: "updateLessonsShowing",
  catchUpMockReplan: "catchUpMockReplan",
  settleMock: "settleMock",
  researchGoal: "researchGoal",
  repairExamGraphPlans: "repairExamGraphPlans",
  readBrandDocument: "readBrandDocument",
  writeBrandCourse: "writeBrandCourse",
  rewriteLessons: "rewriteLessons",
  readJobsPage: "readJobsPage",
  correctGivenQuestions: "correctGivenQuestions",
  /** Any job of a company that trains its people, named in its input. */
  teams: "teams",
  removeFiles: "removeFiles",
  draftCompanyLesson: "draftCompanyLesson",
} as const;
export type FollowUpKind = (typeof FollowUpKind)[keyof typeof FollowUpKind];

export const GoalKind = {
  learn: "learn",
  explain: "explain",
  language: "language",
  exam: "exam",
} as const;
export type GoalKind = (typeof GoalKind)[keyof typeof GoalKind];

export const GoalStatus = {
  active: "active",
  paused: "paused",
  completed: "completed",
  archived: "archived",
} as const;
export type GoalStatus = (typeof GoalStatus)[keyof typeof GoalStatus];

export const PlanItemKind = {
  lesson: "lesson",
  chapter: "chapter",
  checkpoint: "checkpoint",
  boss: "boss",
  practice: "practice",
} as const;
export type PlanItemKind = (typeof PlanItemKind)[keyof typeof PlanItemKind];

export const PlanItemStatus = {
  todo: "todo",
  done: "done",
  skipped: "skipped",
  testedOut: "testedOut",
} as const;
export type PlanItemStatus = (typeof PlanItemStatus)[keyof typeof PlanItemStatus];

export const PlanSetupTask = { placement: "placement", notice: "notice", focus: "focus" } as const;
export type PlanSetupTask = (typeof PlanSetupTask)[keyof typeof PlanSetupTask];

/**
 * A waiting proposal is `replaced` when a newer change changes the same thing, so the learner
 * never answers two that contradict.
 */
export const PageRequestKind = { course: "course", exam: "exam" } as const;
export type PageRequestKind = (typeof PageRequestKind)[keyof typeof PageRequestKind];

export const PageRequestState = {
  making: "making",
  ready: "ready",
  /** No official notice was found or could be read, so the exam has nothing to show. */
  noNotice: "noNotice",
  failed: "failed",
} as const;
export type PageRequestState = (typeof PageRequestState)[keyof typeof PageRequestState];

export const PlanChangeStatus = {
  proposed: "proposed",
  applied: "applied",
  declined: "declined",
  undone: "undone",
  replaced: "replaced",
} as const;
export type PlanChangeStatus = (typeof PlanChangeStatus)[keyof typeof PlanChangeStatus];

export const ResearchUploadReason = {
  noOfficialSource: "noOfficialSource",
  unverified: "unverified",
  classMaterial: "classMaterial",
} as const;
export type ResearchUploadReason = (typeof ResearchUploadReason)[keyof typeof ResearchUploadReason];

export const GoalAudienceChoice = { general: "general", practitioner: "practitioner" } as const;
export type GoalAudienceChoice = (typeof GoalAudienceChoice)[keyof typeof GoalAudienceChoice];

export const LanguageSkill = {
  reading: "reading",
  listening: "listening",
  speaking: "speaking",
  writing: "writing",
} as const;
export type LanguageSkill = (typeof LanguageSkill)[keyof typeof LanguageSkill];

export const LanguageConversationKind = {
  practice: "practice",
  checkpoint: "checkpoint",
  speakingMock: "speakingMock",
  examSpeaking: "examSpeaking",
} as const;
export type LanguageConversationKind =
  (typeof LanguageConversationKind)[keyof typeof LanguageConversationKind];

export const LanguageConversationStatus = { ready: "ready", completed: "completed" } as const;
export type LanguageConversationStatus =
  (typeof LanguageConversationStatus)[keyof typeof LanguageConversationStatus];

export const MistakePatternKind = { pattern: "pattern", typos: "typos" } as const;
export type MistakePatternKind = (typeof MistakePatternKind)[keyof typeof MistakePatternKind];

export const SpokenTakeSurface = { lesson: "lesson", replay: "replay", review: "review" } as const;
export type SpokenTakeSurface = (typeof SpokenTakeSurface)[keyof typeof SpokenTakeSurface];

/** A staff listener's judgment of a disputed take; the learner's claim is never the label. */
export const SpokenTakeLabel = {
  understandable: "understandable",
  notUnderstandable: "notUnderstandable",
  /** Noise, another sentence or nobody speaking: nothing to judge. */
  unusable: "unusable",
} as const;
export type SpokenTakeLabel = (typeof SpokenTakeLabel)[keyof typeof SpokenTakeLabel];

export const SayingSource = {
  onboarding: "onboarding",
  settings: "settings",
  buddy: "buddy",
} as const;
export type SayingSource = (typeof SayingSource)[keyof typeof SayingSource];

export const MasteryState = {
  new: "new",
  learning: "learning",
  solid: "solid",
  mastered: "mastered",
} as const;
export type MasteryState = (typeof MasteryState)[keyof typeof MasteryState];

export const AttemptEvidence = {
  independent: "independent",
  guided: "guided",
  replay: "replay",
} as const;
export type AttemptEvidence = (typeof AttemptEvidence)[keyof typeof AttemptEvidence];

export const MistakeCause = {
  gap: "gap",
  misread: "misread",
  trap: "trap",
  time: "time",
  guess: "guess",
} as const;
export type MistakeCause = (typeof MistakeCause)[keyof typeof MistakeCause];

export const MistakeStatus = { open: "open", fixed: "fixed" } as const;
export type MistakeStatus = (typeof MistakeStatus)[keyof typeof MistakeStatus];

export const LessonQualityPhase = {
  codeCheck: "codeCheck",
  firstReview: "firstReview",
  practiceLoss: "practiceLoss",
} as const;
export type LessonQualityPhase = (typeof LessonQualityPhase)[keyof typeof LessonQualityPhase];

export const LessonQualityOutcome = { needsFix: "needsFix", passed: "passed" } as const;
export type LessonQualityOutcome = (typeof LessonQualityOutcome)[keyof typeof LessonQualityOutcome];

/** The server words a tapped suggestion itself, so its words are never a learner's. */
export const LessonScreenSuggestion = {
  simpler: "simpler",
  deeper: "deeper",
  example: "example",
} as const;
export type LessonScreenSuggestion =
  (typeof LessonScreenSuggestion)[keyof typeof LessonScreenSuggestion];

export const TutorFigureStatus = { drawing: "drawing", ready: "ready", failed: "failed" } as const;
export type TutorFigureStatus = (typeof TutorFigureStatus)[keyof typeof TutorFigureStatus];

export const TeachingChangeStatus = {
  proposed: "proposed",
  applied: "applied",
  undone: "undone",
} as const;
export type TeachingChangeStatus = (typeof TeachingChangeStatus)[keyof typeof TeachingChangeStatus];

export const CourseLevel = {
  overview: "overview",
  beginner: "beginner",
  intermediate: "intermediate",
  advanced: "advanced",
} as const;
export type CourseLevel = (typeof CourseLevel)[keyof typeof CourseLevel];

/**
 * Private content is built from one learner's own material or for a subject private all the way
 * through (`classifyGoalScope` in core). A class test or a goal narrowed by follow-up answers is
 * shared by its general subject. A company's private content is its team's. Private content is never
 * indexed, listed or reused.
 */
export const LibraryVisibility = { public: "public", private: "private" } as const;
export type LibraryVisibility = (typeof LibraryVisibility)[keyof typeof LibraryVisibility];

/** Mapped to `LibraryStepKind`: a legacy `StepKind` database type held the name. */
export const StepKind = {
  hook: "hook",
  explanation: "explanation",
  workedExample: "workedExample",
  check: "check",
  typedAnswer: "typedAnswer",
  spokenAnswer: "spokenAnswer",
  activity: "activity",
  multipleChoice: "multipleChoice",
  fillBlank: "fillBlank",
  matchColumns: "matchColumns",
  vocabulary: "vocabulary",
  reading: "reading",
  reply: "reply",
  listening: "listening",
  translation: "translation",
  alphabet: "alphabet",
  summary: "summary",
} as const;
export type StepKind = (typeof StepKind)[keyof typeof StepKind];

export const MediaKind = { image: "image", audio: "audio" } as const;
export type MediaKind = (typeof MediaKind)[keyof typeof MediaKind];

export const LiveCallState = {
  reserved: "reserved",
  starting: "starting",
  live: "live",
  ended: "ended",
} as const;
export type LiveCallState = (typeof LiveCallState)[keyof typeof LiveCallState];

export const LiveCallEndReason = {
  learner: "learner",
  deadline: "deadline",
  reconnect: "reconnect",
  takeover: "takeover",
  completion: "completion",
  failed: "failed",
} as const;
export type LiveCallEndReason = (typeof LiveCallEndReason)[keyof typeof LiveCallEndReason];

export const MemoryCategory = {
  goals: "goals",
  background: "background",
  routine: "routine",
  preferences: "preferences",
  learning: "learning",
  context: "context",
} as const;
export type MemoryCategory = (typeof MemoryCategory)[keyof typeof MemoryCategory];

export const MemoryOrigin = { said: "said", noticed: "noticed" } as const;
export type MemoryOrigin = (typeof MemoryOrigin)[keyof typeof MemoryOrigin];

export const MemoryFactStatus = {
  active: "active",
  superseded: "superseded",
  deleted: "deleted",
} as const;
export type MemoryFactStatus = (typeof MemoryFactStatus)[keyof typeof MemoryFactStatus];

export const MilestoneKind = {
  badge: "badge",
  belt: "belt",
  glasses: "glasses",
  buddyStage: "buddyStage",
} as const;
export type MilestoneKind = (typeof MilestoneKind)[keyof typeof MilestoneKind];

export const LearnerMindMapStatus = {
  /** The request is being read, matched or admitted. */
  reading: "reading",
  /** `mindMapId` names the map; its own status says whether it's drawn. */
  linked: "linked",
  /** The request can't become a map (harmful or not a topic). */
  refused: "refused",
  /** No allowance was left to draw a new map; `nearMapIds` holds maps close to it. */
  notDrawn: "notDrawn",
  failed: "failed",
} as const;
export type LearnerMindMapStatus = (typeof LearnerMindMapStatus)[keyof typeof LearnerMindMapStatus];

export const LearnerMindMapOrigin = { made: "made", reused: "reused", saved: "saved" } as const;
export type LearnerMindMapOrigin = (typeof LearnerMindMapOrigin)[keyof typeof LearnerMindMapOrigin];

/** Where the address was typed or turned on, so staff know which ones an account proves. */
export const NewsletterSource = {
  blog: "blog",
  /** Main's public pages. */
  site: "site",
  /** The switch on Reminders, with a signed-in account's address. */
  app: "app",
} as const;
export type NewsletterSource = (typeof NewsletterSource)[keyof typeof NewsletterSource];

export const OnboardingDraftStatus = {
  understanding: "understanding",
  understood: "understood",
  failed: "failed",
} as const;
export type OnboardingDraftStatus =
  (typeof OnboardingDraftStatus)[keyof typeof OnboardingDraftStatus];

/** What the learner chose to do with the material they attached on Start. */
export const MaterialIntent = { exam: "exam", understand: "understand" } as const;
export type MaterialIntent = (typeof MaterialIntent)[keyof typeof MaterialIntent];

export const ProfileQuestion = {
  work: "work",
  tools: "tools",
  studies: "studies",
  watch: "watch",
  listen: "listen",
  play: "play",
  read: "read",
  activities: "activities",
  conditions: "conditions",
  learningSupport: "learningSupport",
  addressForm: "addressForm",
} as const;
export type ProfileQuestion = (typeof ProfileQuestion)[keyof typeof ProfileQuestion];

export const ProfileAnswerOutcome = { answered: "answered", declined: "declined" } as const;
export type ProfileAnswerOutcome = (typeof ProfileAnswerOutcome)[keyof typeof ProfileAnswerOutcome];

export const AddressForm = {
  feminine: "feminine",
  masculine: "masculine",
  neutral: "neutral",
} as const;
export type AddressForm = (typeof AddressForm)[keyof typeof AddressForm];

export const LearnerConditionKind = {
  adhd: "adhd",
  autism: "autism",
  dyslexia: "dyslexia",
  dyscalculia: "dyscalculia",
  blindOrLowVision: "blindOrLowVision",
  colorBlind: "colorBlind",
  deafOrHardOfHearing: "deafOrHardOfHearing",
  speech: "speech",
  motor: "motor",
  anxiety: "anxiety",
  other: "other",
} as const;
export type LearnerConditionKind = (typeof LearnerConditionKind)[keyof typeof LearnerConditionKind];

export const SavedMindMapKind = { chapter: "chapter", lesson: "lesson" } as const;
export type SavedMindMapKind = (typeof SavedMindMapKind)[keyof typeof SavedMindMapKind];

export const SchoolKind = {
  school: "school",
  network: "network",
  /** A teacher alone. */
  solo: "solo",
} as const;
export type SchoolKind = (typeof SchoolKind)[keyof typeof SchoolKind];

export const SchoolKeyKind = {
  /** Follows what a class has on its board, for one day. */
  board: "board",
  classCode: "classCode",
  card: "card",
  pictures: "pictures",
  invitation: "invitation",
  /** A phone or a sent message, so an answer that comes back finds its delivery. */
  reply: "reply",
} as const;
export type SchoolKeyKind = (typeof SchoolKeyKind)[keyof typeof SchoolKeyKind];

export const SchoolSessionKind = { student: "student", family: "family" } as const;
export type SchoolSessionKind = (typeof SchoolSessionKind)[keyof typeof SchoolSessionKind];

export const SchoolReach = {
  school: "school",
  /** Every school of the network, for the network's own people. */
  network: "network",
  schoolClass: "schoolClass",
  classSubject: "classSubject",
  student: "student",
} as const;
export type SchoolReach = (typeof SchoolReach)[keyof typeof SchoolReach];

export const ContactChannel = {
  email: "email",
  text: "text",
  whatsapp: "whatsapp",
  /** A number to call by hand. */
  call: "call",
} as const;
export type ContactChannel = (typeof ContactChannel)[keyof typeof ContactChannel];

export const PersonNoteArea = { notes: "notes", health: "health" } as const;
export type PersonNoteArea = (typeof PersonNoteArea)[keyof typeof PersonNoteArea];

export const SchoolImportState = {
  reading: "reading",
  asking: "asking",
  saved: "saved",
  undone: "undone",
} as const;
export type SchoolImportState = (typeof SchoolImportState)[keyof typeof SchoolImportState];

export const SchoolYearState = { draft: "draft", open: "open", closed: "closed" } as const;
export type SchoolYearState = (typeof SchoolYearState)[keyof typeof SchoolYearState];

export const EnrollmentKind = {
  main: "main",
  /** Another class besides their own, such as a support group. */
  extra: "extra",
} as const;
export type EnrollmentKind = (typeof EnrollmentKind)[keyof typeof EnrollmentKind];

export const ClassSessionState = {
  planned: "planned",
  taught: "taught",
  skipped: "skipped",
} as const;
export type ClassSessionState = (typeof ClassSessionState)[keyof typeof ClassSessionState];

export const AssignmentKind = {
  lesson: "lesson",
  practice: "practice",
  quickCheck: "quickCheck",
  test: "test",
  writing: "writing",
  readAloud: "readAloud",
  file: "file",
} as const;
export type AssignmentKind = (typeof AssignmentKind)[keyof typeof AssignmentKind];

/** What a count of a school's answers is about, or of its work when it's "use". */
export const ResultTallyAbout = {
  use: "use",
  whole: "whole",
  skill: "skill",
  question: "question",
  point: "point",
} as const;
export type ResultTallyAbout = (typeof ResultTallyAbout)[keyof typeof ResultTallyAbout];

export const WorkState = {
  started: "started",
  handedIn: "handedIn",
  finished: "finished",
} as const;
export type WorkState = (typeof WorkState)[keyof typeof WorkState];

export const AnswerVia = { screen: "screen", sheet: "sheet", card: "card", tap: "tap" } as const;
export type AnswerVia = (typeof AnswerVia)[keyof typeof AnswerVia];

export const AnswerVerdict = {
  right: "right",
  wrong: "wrong",
  /** Code can't check it, so the teacher does. */
  waiting: "waiting",
  notAnAnswer: "notAnAnswer",
  /** Done to learn, and nobody scores it. */
  practice: "practice",
} as const;
export type AnswerVerdict = (typeof AnswerVerdict)[keyof typeof AnswerVerdict];

export const AttendanceMeaning = {
  excused: "excused",
  late: "late",
  notExpected: "notExpected",
  present: "present",
  unexcused: "unexcused",
} as const;
export type AttendanceMeaning = (typeof AttendanceMeaning)[keyof typeof AttendanceMeaning];

export const AbsenceState = {
  /** The family told us before. */
  announced: "announced",
  asked: "asked",
  /** The family said something a person at school has to read. */
  toRead: "toRead",
  explained: "explained",
  /** The family didn't know, and nobody has said where the child is. */
  alarm: "alarm",
  closed: "closed",
} as const;
export type AbsenceState = (typeof AbsenceState)[keyof typeof AbsenceState];

export const DeliveryState = {
  waiting: "waiting",
  /** Claimed, with its try written, and no answer from the provider yet. */
  sending: "sending",
  sent: "sent",
  /** No channel is left to try. */
  unreached: "unreached",
  /** Their right to it ended first. */
  stopped: "stopped",
} as const;
export type DeliveryState = (typeof DeliveryState)[keyof typeof DeliveryState];

export const ReceiptOutcome = {
  done: "done",
  refused: "refused",
  /** They'd left by the time it arrived, so the office decides. */
  held: "held",
} as const;
export type ReceiptOutcome = (typeof ReceiptOutcome)[keyof typeof ReceiptOutcome];

export const SchoolAction = { see: "see", change: "change" } as const;
export type SchoolAction = (typeof SchoolAction)[keyof typeof SchoolAction];

export const CurriculumTextUse = {
  /** Our short title, the code and a link. */
  ownWords: "ownWords",
  show: "show",
  /** A school's own file. */
  thisSchool: "thisSchool",
} as const;
export type CurriculumTextUse = (typeof CurriculumTextUse)[keyof typeof CurriculumTextUse];

export const ItemFormat = {
  multipleChoice: "multipleChoice",
  trueFalse: "trueFalse",
  typed: "typed",
  spoken: "spoken",
  essay: "essay",
  matchPairs: "matchPairs",
  order: "order",
  numeric: "numeric",
} as const;
export type ItemFormat = (typeof ItemFormat)[keyof typeof ItemFormat];

export const CefrLevel = { A1: "A1", A2: "A2", B1: "B1", B2: "B2", C1: "C1", C2: "C2" } as const;
export type CefrLevel = (typeof CefrLevel)[keyof typeof CefrLevel];

export const SkillMainMode = {
  spokenInteraction: "spokenInteraction",
  listening: "listening",
  reading: "reading",
  writing: "writing",
} as const;
export type SkillMainMode = (typeof SkillMainMode)[keyof typeof SkillMainMode];

export const ItemSetKind = { text: "text", chart: "chart", case: "case", audio: "audio" } as const;
export type ItemSetKind = (typeof ItemSetKind)[keyof typeof ItemSetKind];

export const SourceKind = {
  official: "official",
  secondary: "secondary",
  upload: "upload",
} as const;
export type SourceKind = (typeof SourceKind)[keyof typeof SourceKind];

export const SourceReadState = { owed: "owed", read: "read", failed: "failed" } as const;
export type SourceReadState = (typeof SourceReadState)[keyof typeof SourceReadState];

export const SourceLookupKind = { law: "law", guideline: "guideline" } as const;
export type SourceLookupKind = (typeof SourceLookupKind)[keyof typeof SourceLookupKind];

export const TargetCutoffStatus = { found: "found", unknown: "unknown" } as const;
export type TargetCutoffStatus = (typeof TargetCutoffStatus)[keyof typeof TargetCutoffStatus];

export const CourseWeightsStatus = { found: "found", unknown: "unknown" } as const;
export type CourseWeightsStatus = (typeof CourseWeightsStatus)[keyof typeof CourseWeightsStatus];

export const LearnerSourceOrigin = { upload: "upload", research: "research" } as const;
export type LearnerSourceOrigin = (typeof LearnerSourceOrigin)[keyof typeof LearnerSourceOrigin];

export const ContentReviewStatus = {
  open: "open",
  rewritten: "rewritten",
  dismissed: "dismissed",
} as const;
export type ContentReviewStatus = (typeof ContentReviewStatus)[keyof typeof ContentReviewStatus];

export const StaffJobItemStatus = {
  queued: "queued",
  running: "running",
  drafted: "drafted",
  skipped: "skipped",
  failed: "failed",
} as const;
export type StaffJobItemStatus = (typeof StaffJobItemStatus)[keyof typeof StaffJobItemStatus];

export const LearningEventKind = {
  lesson: "lesson",
  review: "review",
  questions: "questions",
  mock: "mock",
  checkpoint: "checkpoint",
  session: "session",
  explanation: "explanation",
  conversation: "conversation",
} as const;
export type LearningEventKind = (typeof LearningEventKind)[keyof typeof LearningEventKind];

export const PushPlatform = { ios: "ios", android: "android" } as const;
export type PushPlatform = (typeof PushPlatform)[keyof typeof PushPlatform];

export const StudyBlockKind = {
  review: "review",
  learn: "learn",
  practice: "practice",
  produce: "produce",
  checkpoint: "checkpoint",
} as const;
export type StudyBlockKind = (typeof StudyBlockKind)[keyof typeof StudyBlockKind];

export const StudyBlockStatus = {
  active: "active",
  completed: "completed",
  skipped: "skipped",
} as const;
export type StudyBlockStatus = (typeof StudyBlockStatus)[keyof typeof StudyBlockStatus];

export const UsageKind = {
  lessonStart: "lessonStart",
  explanation: "explanation",
  goal: "goal",
  tutorMessage: "tutorMessage",
  upload: "upload",
  conversation: "conversation",
  codeRun: "codeRun",
  assist: "assist",
  /** Reading one that exists is free. */
  mindMap: "mindMap",
  /** One that exists or is being written is free. */
  outline: "outline",
  /** Past the plan's fair use, the mock asks questions the learner answered before instead. */
  mockQuestions: "mockQuestions",
} as const;
export type UsageKind = (typeof UsageKind)[keyof typeof UsageKind];

export const BuddyKind = { zu: "zu", noodle: "noodle", beep: "beep", otto: "otto" } as const;
export type BuddyKind = (typeof BuddyKind)[keyof typeof BuddyKind];

export const BuddyGlasses = {
  round: "round",
  star: "star",
  aviator: "aviator",
  catEye: "catEye",
  retro: "retro",
  monocle: "monocle",
  diamond: "diamond",
  heart: "heart",
  shutter: "shutter",
  halfMoon: "halfMoon",
  goggles: "goggles",
  hexagon: "hexagon",
  flipUp: "flipUp",
} as const;
export type BuddyGlasses = (typeof BuddyGlasses)[keyof typeof BuddyGlasses];

/** Written like ISO 15924 codes, as `Intl.Locale` names scripts. */
export const ReadingScript = { Cyrl: "Cyrl", Latn: "Latn" } as const;
export type ReadingScript = (typeof ReadingScript)[keyof typeof ReadingScript];

/** What AI was for, on the bill of a company that trains its people. */
export const BrandChargeWork = {
  newLesson: "newLesson",
  /** Practice, by phone and by chat. */
  call: "call",
  chat: "chat",
  help: "help",
} as const;
export type BrandChargeWork = (typeof BrandChargeWork)[keyof typeof BrandChargeWork];

/** Which product they asked about. One company can have several, each with its own contract. */
export const ContractProduct = { schools: "schools", teams: "teams", brands: "brands" } as const;
export type ContractProduct = (typeof ContractProduct)[keyof typeof ContractProduct];

/** Whether it's running, over or still to start is read from its days. */
export const ContractState = {
  asked: "asked",
  agreed: "agreed",
  declined: "declined",
  /** Agreed, and then our team or another contract took it back before anything of it was billed. */
  takenBack: "takenBack",
} as const;
export type ContractState = (typeof ContractState)[keyof typeof ContractState];

export const ContractPaymentKind = {
  /** An installment of a price for everybody, known since the contract was agreed. */
  agreed: "agreed",
  /** What people and AI added in months that are over. */
  used: "used",
} as const;
export type ContractPaymentKind = (typeof ContractPaymentKind)[keyof typeof ContractPaymentKind];

export const ContractPriceUnit = {
  /** One amount for everybody, from the first day to the last. */
  everyone: "everyone",
  /** For each person, each month. */
  personMonth: "personMonth",
} as const;
export type ContractPriceUnit = (typeof ContractPriceUnit)[keyof typeof ContractPriceUnit];

export const LiveCallPurpose = {
  /** A language learner's. */
  conversation: "conversation",
  /** A practice at a company that trains its people. `conversationId` is then its run. */
  practice: "practice",
} as const;
export type LiveCallPurpose = (typeof LiveCallPurpose)[keyof typeof LiveCallPurpose];

export const PracticeChannel = {
  phone: "phone",
  chat: "chat",
  /** Two people, two phones. No words are kept. */
  colleague: "colleague",
} as const;
export type PracticeChannel = (typeof PracticeChannel)[keyof typeof PracticeChannel];

export const PracticeEnding = {
  /** The other person left, because of how it went or because they were done. */
  theyLeft: "theyLeft",
  /** The person ended it. */
  personLeft: "personLeft",
  /** Somebody said they were in danger, so it stopped and showed where to get help. Nobody is told. */
  danger: "danger",
  /** Nobody came back to it. */
  dropped: "dropped",
} as const;
export type PracticeEnding = (typeof PracticeEnding)[keyof typeof PracticeEnding];

export const PracticeSide = { person: "person", other: "other" } as const;
export type PracticeSide = (typeof PracticeSide)[keyof typeof PracticeSide];

export const TeamsOwnCourses = {
  everyone: "everyone",
  someGroups: "someGroups",
  nobody: "nobody",
} as const;
export type TeamsOwnCourses = (typeof TeamsOwnCourses)[keyof typeof TeamsOwnCourses];

/**
 * Each has what the one before has, except that whoever writes sees nobody's record. Leading a group is a
 * mark on `TeamsGroupPerson`.
 */
export const TeamsRole = {
  learns: "learns",
  writes: "writes",
  runs: "runs",
  owns: "owns",
} as const;
export type TeamsRole = (typeof TeamsRole)[keyof typeof TeamsRole];

export const TeamsLinkKind = {
  join: "join",
  /** Shows an inspector the proofs it names, and nothing else. */
  inspect: "inspect",
} as const;
export type TeamsLinkKind = (typeof TeamsLinkKind)[keyof typeof TeamsLinkKind];

export const TeamsImportKind = { people: "people", proofs: "proofs" } as const;
export type TeamsImportKind = (typeof TeamsImportKind)[keyof typeof TeamsImportKind];

export const TeamsContentState = {
  draft: "draft",
  ready: "ready",
  /** Not given or opened anymore. What people did with it still names it. */
  retired: "retired",
} as const;
export type TeamsContentState = (typeof TeamsContentState)[keyof typeof TeamsContentState];

export const TeamsPointState = {
  /** Nobody has settled it, so its course can't be approved or given. */
  open: "open",
  taught: "taught",
  practiced: "practiced",
  /** The company does this one itself, such as its own policy. */
  companyPart: "companyPart",
  leftOut: "leftOut",
} as const;
export type TeamsPointState = (typeof TeamsPointState)[keyof typeof TeamsPointState];

export const TeamsGivenKind = {
  training: "training",
  situation: "situation",
  /** A language learned on the person's own Zoonk. The company sees who started and nothing after. */
  language: "language",
  task: "task",
  meeting: "meeting",
  news: "news",
} as const;
export type TeamsGivenKind = (typeof TeamsGivenKind)[keyof typeof TeamsGivenKind];

export const TeamsResult = { notYet: "notYet", passed: "passed" } as const;
export type TeamsResult = (typeof TeamsResult)[keyof typeof TeamsResult];

export const TeamsProofSource = {
  here: "here",
  inPerson: "inPerson",
  elsewhere: "elsewhere",
  beforeZoonk: "beforeZoonk",
} as const;
export type TeamsProofSource = (typeof TeamsProofSource)[keyof typeof TeamsProofSource];

export const TeamsTextKind = {
  lesson: "lesson",
  policy: "policy",
  notice: "notice",
  card: "card",
} as const;
export type TeamsTextKind = (typeof TeamsTextKind)[keyof typeof TeamsTextKind];

export const TeamsNoteKind = {
  wrong: "wrong",
  question: "question",
  feedback: "feedback",
} as const;
export type TeamsNoteKind = (typeof TeamsNoteKind)[keyof typeof TeamsNoteKind];

export const TeamsProposalKind = {
  lessons: "lessons",
  give: "give",
  situation: "situation",
  path: "path",
  reminder: "reminder",
} as const;
export type TeamsProposalKind = (typeof TeamsProposalKind)[keyof typeof TeamsProposalKind];

export const TeamsProposalState = {
  waiting: "waiting",
  approved: "approved",
  applied: "applied",
  declined: "declined",
  withdrawn: "withdrawn",
} as const;
export type TeamsProposalState = (typeof TeamsProposalState)[keyof typeof TeamsProposalState];

export const TeamsTopicsKind = {
  hardLessons: "hardLessons",
  hardPractice: "hardPractice",
  knows: "knows",
  helped: "helped",
} as const;
export type TeamsTopicsKind = (typeof TeamsTopicsKind)[keyof typeof TeamsTopicsKind];

export const TeamsHistoryBy = { person: "person", tool: "tool", zoonk: "zoonk" } as const;
export type TeamsHistoryBy = (typeof TeamsHistoryBy)[keyof typeof TeamsHistoryBy];

export const ProfileRoleKind = { work: "work", school: "school" } as const;
export type ProfileRoleKind = (typeof ProfileRoleKind)[keyof typeof ProfileRoleKind];

export const InterestVerb = {
  read: "read",
  watch: "watch",
  listen: "listen",
  play: "play",
  do: "do",
  use: "use",
} as const;
export type InterestVerb = (typeof InterestVerb)[keyof typeof InterestVerb];

/** Why someone reported a page, and why staff took one down. */
export const ReportReason = {
  impersonation: "impersonation",
  offensive: "offensive",
  spam: "spam",
  other: "other",
} as const;
export type ReportReason = (typeof ReportReason)[keyof typeof ReportReason];

export const ReportOutcome = { removed: "removed", kept: "kept" } as const;
export type ReportOutcome = (typeof ReportOutcome)[keyof typeof ReportOutcome];
