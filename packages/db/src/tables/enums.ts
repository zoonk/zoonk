import { pgEnum } from "drizzle-orm/pg-core";
import {
  AbsenceState,
  AcademyCourseKind,
  AddressForm,
  AnswerVerdict,
  AnswerVia,
  AssignmentKind,
  AttemptEvidence,
  AttendanceMeaning,
  BrandBillNoticeKind,
  BrandChargeKind,
  BrandChargeWork,
  BrandClaimOutcome,
  BrandClaimProof,
  BrandDocumentAudience,
  BrandDocumentOrigin,
  BrandDocumentProblem,
  BrandDocumentState,
  BrandDocumentTopic,
  BrandOpeningStatus,
  BuddyGlasses,
  BuddyKind,
  CefrLevel,
  CertificateKind,
  ClassSessionState,
  CodeRunStop,
  ContactChannel,
  ContentAudience,
  ContentFixUnit,
  ContentPayer,
  ContentPiece,
  ContentReviewStatus,
  ContentStage,
  ContentWritingState,
  ContractPaymentKind,
  ContractPriceUnit,
  ContractProduct,
  ContractState,
  CourseFormat,
  CourseLevel,
  CourseWeightsStatus,
  CurriculumTextUse,
  DeliveryState,
  DraftAskKind,
  DraftAskProblem,
  DraftAskState,
  EnrollmentKind,
  FeedbackContentKind,
  FeedbackStatus,
  FollowUpKind,
  GenerationStatus,
  GoalAudienceChoice,
  GoalKind,
  GoalStatus,
  InterestVerb,
  ItemFormat,
  ItemSetKind,
  LanguageConversationKind,
  LanguageConversationStatus,
  LanguageSkill,
  LearnerConditionKind,
  LearnerMindMapOrigin,
  LearnerMindMapStatus,
  LearnerSourceOrigin,
  LearningEventKind,
  LessonQualityOutcome,
  LessonQualityPhase,
  LessonQuestionContextKind,
  LessonQuestionStatus,
  LessonScreenSuggestion,
  LibraryVisibility,
  LiveCallEndReason,
  LiveCallPurpose,
  LiveCallState,
  MasteryState,
  MaterialIntent,
  MediaKind,
  MemoryCategory,
  MemoryFactStatus,
  MemoryOrigin,
  MilestoneKind,
  MistakeCause,
  MistakePatternKind,
  MistakeStatus,
  NewsletterSource,
  OnboardingDraftStatus,
  OpeningEmployment,
  OpeningPayPeriod,
  OpeningSection,
  OpeningWorkMode,
  PageRequestKind,
  PageRequestState,
  PersonNoteArea,
  PlanChangeStatus,
  PlanItemKind,
  PlanItemStatus,
  PlanSetupTask,
  PracticeChannel,
  PracticeEnding,
  PracticeSide,
  ProfileAnswerOutcome,
  ProfileQuestion,
  ProfileRoleKind,
  PushPlatform,
  ReadingScript,
  ReceiptOutcome,
  ReportOutcome,
  ReportReason,
  ResearchUploadReason,
  ResultTallyAbout,
  SavedMindMapKind,
  SayingSource,
  SchoolAction,
  SchoolImportState,
  SchoolKeyKind,
  SchoolKind,
  SchoolReach,
  SchoolSessionKind,
  SchoolYearState,
  SkillMainMode,
  SourceKind,
  SourceLookupKind,
  SourceReadState,
  SpokenTakeLabel,
  SpokenTakeSurface,
  StaffJobItemStatus,
  StepKind,
  StudyBlockKind,
  StudyBlockStatus,
  SubscriptionProvider,
  TargetCutoffStatus,
  TeachingChangeStatus,
  TeamsContentState,
  TeamsGivenKind,
  TeamsHistoryBy,
  TeamsImportKind,
  TeamsLinkKind,
  TeamsNoteKind,
  TeamsOwnCourses,
  TeamsPointState,
  TeamsProofSource,
  TeamsProposalKind,
  TeamsProposalState,
  TeamsResult,
  TeamsRole,
  TeamsTextKind,
  TeamsTopicsKind,
  TutorFigureStatus,
  TutorThreadKind,
  UsageKind,
  WorkState,
} from "../enums";
import { namedEnum } from "./column-types";

export const generationStatus = pgEnum("GenerationStatus", GenerationStatus);
export const lessonQuestionContextKind = pgEnum(
  "LessonQuestionContextKind",
  LessonQuestionContextKind,
);
export const tutorThreadKind = pgEnum("TutorThreadKind", TutorThreadKind);
export const lessonQuestionStatus = pgEnum("LessonQuestionStatus", LessonQuestionStatus);
export const courseFormat = pgEnum("CourseFormat", CourseFormat);
export const subscriptionProvider = pgEnum("SubscriptionProvider", SubscriptionProvider);
export const brandSiteState = pgEnum("BrandSiteState", [
  "reading",
  "ready",
  "unreadable",
  "needsProof",
  "refused",
  "found",
  "draft",
]);
export const brandClaimProof = pgEnum("BrandClaimProof", BrandClaimProof);
export const brandClaimOutcome = pgEnum("BrandClaimOutcome", BrandClaimOutcome);
export const brandOpeningStatus = pgEnum("BrandOpeningStatus", BrandOpeningStatus);
export const openingEmployment = pgEnum("OpeningEmployment", OpeningEmployment);
export const openingPayPeriod = pgEnum("OpeningPayPeriod", OpeningPayPeriod);
export const openingSection = pgEnum("OpeningSection", OpeningSection);
export const openingWorkMode = pgEnum("OpeningWorkMode", OpeningWorkMode);
export const brandDocumentOrigin = pgEnum("BrandDocumentOrigin", BrandDocumentOrigin);
export const brandDocumentAudience = pgEnum("BrandDocumentAudience", BrandDocumentAudience);
export const brandDocumentTopic = pgEnum("BrandDocumentTopic", BrandDocumentTopic);
export const brandDocumentState = pgEnum("BrandDocumentState", BrandDocumentState);
export const brandDocumentProblem = pgEnum("BrandDocumentProblem", BrandDocumentProblem);
export const brandBillNoticeKind = pgEnum("BrandBillNoticeKind", BrandBillNoticeKind);
export const brandChargeKind = pgEnum("BrandChargeKind", BrandChargeKind);
export const draftAskKind = pgEnum("DraftAskKind", DraftAskKind);
export const draftAskProblem = namedEnum("DraftAskProblem", DraftAskProblem, {
  madeUp: "made_up",
  noLesson: "no_lesson",
  noSteps: "no_steps",
  tooMuch: "too_much",
});
export const draftAskState = pgEnum("DraftAskState", DraftAskState);
export const academyCourseKind = namedEnum("AcademyCourseKind", AcademyCourseKind, { why: "idea" });
export const certificateKind = namedEnum("CertificateKind", CertificateKind, {
  languageLevel: "language_level",
});
export const codeRunStop = namedEnum("CodeRunStop", CodeRunStop, {
  tooMuchOutput: "too_much_output",
});
export const contentFixStatus = pgEnum("ContentFixStatus", [
  "proposed",
  "applied",
  "rejected",
  "stale",
  "approved",
  "withdrawn",
]);
export const contentFixUnit = namedEnum("ContentFixUnit", ContentFixUnit, {
  brandDocument: "brand_document",
  brandOpening: "brand_opening",
  brandPage: "brand_page",
  brandProblem: "brand_problem",
  examBlueprint: "exam_blueprint",
  examSkillGraph: "exam_skill_graph",
  itemSet: "item_set",
  languageSkillGraph: "language_skill_graph",
  lessonIcon: "lesson_icon",
  levelTest: "level_test",
  mediaAsset: "media_asset",
  mindMap: "mind_map",
  officialItem: "official_item",
});
export const contentPiece = pgEnum("ContentPiece", ContentPiece);
export const contentPayer = pgEnum("ContentPayer", ContentPayer);
export const contentWritingState = pgEnum("ContentWritingState", ContentWritingState);
export const contentStage = pgEnum("ContentStage", ContentStage);
export const contentAudience = pgEnum("ContentAudience", ContentAudience);
export const mockExamStatus = pgEnum("MockExamStatus", ["active", "finished", "handedIn"]);
export const feedbackContentKind = namedEnum("FeedbackContentKind", FeedbackContentKind, {
  answerExplanation: "answer_explanation",
  lessonQuestion: "lesson_question",
  mediaAsset: "media_asset",
  planChange: "plan_change",
});
export const feedbackStatus = pgEnum("FeedbackStatus", FeedbackStatus);
export const followUpKind = namedEnum("FollowUpKind", FollowUpKind, {
  answerResearchUpload: "answer_research_upload",
  askToCancelSecondStorePlus: "ask_to_cancel_second_store_plus",
  catchUpMockReplan: "catch_up_mock_replan",
  checkFactSensitivity: "check_fact_sensitivity",
  checkSpeechClip: "check_speech_clip",
  checkUploadVisibility: "check_upload_visibility",
  classifyMistakeCause: "classify_mistake_cause",
  correctGivenQuestions: "correct_given_questions",
  draftCompanyLesson: "draft_company_lesson",
  drawTutorFigure: "draw_tutor_figure",
  endWebPlusBesideStore: "end_web_plus_beside_store",
  expirePersonPage: "expire_person_page",
  findMistakePattern: "find_mistake_pattern",
  findRoleBrands: "find_role_brands",
  gradeMockEssays: "grade_mock_essays",
  judgeGoalAudience: "judge_goal_audience",
  keepGooglePhoto: "keep_google_photo",
  makeChapterMindMap: "make_chapter_mind_map",
  makeMindMap: "make_mind_map",
  placeExamSkills: "place_exam_skills",
  prepareContentFixMedia: "prepare_content_fix_media",
  prepareGoal: "prepare_goal",
  prepareGoalLessons: "prepare_goal_lessons",
  prepareLevelTestBank: "prepare_level_test_bank",
  prepareMockSupply: "prepare_mock_supply",
  preparePlacementItems: "prepare_placement_items",
  readBrandDocument: "read_brand_document",
  readJobsPage: "read_jobs_page",
  readUpload: "read_upload",
  rebuildGoalCurriculum: "rebuild_goal_curriculum",
  refreshPath: "refresh_path",
  rememberOnboarding: "remember_onboarding",
  repairExamGraphPlans: "repair_exam_graph_plans",
  replenishLevelTestChecks: "replenish_level_test_checks",
  researchGoal: "research_goal",
  reviewAlphabetLesson: "review_alphabet_lesson",
  rewriteLessons: "rewrite_lessons",
  settleMock: "settle_mock",
  settleSessionDay: "settle_session_day",
  settleTestOutPlans: "settle_test_out_plans",
  suggestProfileTools: "suggest_profile_tools",
  updateLessonsShowing: "update_lessons_showing",
  voiceContentFix: "voice_content_fix",
  voiceWord: "voice_word",
  writeBrandCourse: "write_brand_course",
  writeLesson: "write_lesson",
  writeSecondTake: "write_second_take",
  writeSentenceOrders: "write_sentence_orders",
  writeSpeakingPaper: "write_speaking_paper",
  removeFiles: "remove_files",
});
export const goalKind = pgEnum("GoalKind", GoalKind);
export const goalStatus = pgEnum("GoalStatus", GoalStatus);
export const planItemKind = pgEnum("PlanItemKind", PlanItemKind);
export const planItemStatus = namedEnum("PlanItemStatus", PlanItemStatus, {
  testedOut: "tested_out",
});
export const planSetupTask = pgEnum("PlanSetupTask", PlanSetupTask);
export const pageRequestKind = pgEnum("PageRequestKind", PageRequestKind);
export const pageRequestState = pgEnum("PageRequestState", PageRequestState);
export const planChangeStatus = pgEnum("PlanChangeStatus", PlanChangeStatus);
export const researchUploadReason = namedEnum("ResearchUploadReason", ResearchUploadReason, {
  classMaterial: "class_material",
  noOfficialSource: "no_official_source",
});
export const goalAudienceChoice = pgEnum("GoalAudienceChoice", GoalAudienceChoice);
export const languageSkill = pgEnum("LanguageSkill", LanguageSkill);
export const languageConversationKind = namedEnum(
  "LanguageConversationKind",
  LanguageConversationKind,
  { examSpeaking: "exam_speaking", speakingMock: "speaking_mock" },
);
export const languageConversationStatus = pgEnum(
  "LanguageConversationStatus",
  LanguageConversationStatus,
);
export const mistakePatternKind = pgEnum("MistakePatternKind", MistakePatternKind);
export const spokenTakeSurface = pgEnum("SpokenTakeSurface", SpokenTakeSurface);
export const spokenTakeLabel = namedEnum("SpokenTakeLabel", SpokenTakeLabel, {
  notUnderstandable: "not_understandable",
});
export const sayingSource = pgEnum("SayingSource", SayingSource);
export const masteryState = pgEnum("MasteryState", MasteryState);
export const attemptEvidence = pgEnum("AttemptEvidence", AttemptEvidence);
export const mistakeCause = pgEnum("MistakeCause", MistakeCause);
export const mistakeStatus = pgEnum("MistakeStatus", MistakeStatus);
export const lessonQualityPhase = pgEnum("LessonQualityPhase", LessonQualityPhase);
export const lessonQualityOutcome = pgEnum("LessonQualityOutcome", LessonQualityOutcome);
export const lessonScreenSuggestion = pgEnum("LessonScreenSuggestion", LessonScreenSuggestion);
export const tutorFigureStatus = pgEnum("TutorFigureStatus", TutorFigureStatus);
export const teachingChangeStatus = pgEnum("TeachingChangeStatus", TeachingChangeStatus);
export const courseLevel = pgEnum("CourseLevel", CourseLevel);
export const libraryVisibility = pgEnum("LibraryVisibility", LibraryVisibility);
export const stepKind = namedEnum("LibraryStepKind", StepKind, {
  fillBlank: "fill_blank",
  matchColumns: "match_columns",
  multipleChoice: "multiple_choice",
  spokenAnswer: "spoken_answer",
  typedAnswer: "typed_answer",
  workedExample: "worked_example",
});
export const mediaKind = pgEnum("MediaKind", MediaKind);
export const liveCallState = pgEnum("LiveCallState", LiveCallState);
export const liveCallEndReason = pgEnum("LiveCallEndReason", LiveCallEndReason);
export const memoryCategory = pgEnum("MemoryCategory", MemoryCategory);
export const memoryOrigin = pgEnum("MemoryOrigin", MemoryOrigin);
export const memoryFactStatus = pgEnum("MemoryFactStatus", MemoryFactStatus);
export const milestoneKind = namedEnum("MilestoneKind", MilestoneKind, {
  buddyStage: "buddy_stage",
});
export const learnerMindMapStatus = pgEnum("LearnerMindMapStatus", LearnerMindMapStatus);
export const learnerMindMapOrigin = pgEnum("LearnerMindMapOrigin", LearnerMindMapOrigin);
export const newsletterSource = pgEnum("NewsletterSource", NewsletterSource);
export const onboardingDraftStatus = pgEnum("OnboardingDraftStatus", OnboardingDraftStatus);
export const materialIntent = pgEnum("MaterialIntent", MaterialIntent);
export const profileQuestion = namedEnum("ProfileQuestion", ProfileQuestion, {
  addressForm: "address_form",
  learningSupport: "learning_support",
});
export const profileAnswerOutcome = pgEnum("ProfileAnswerOutcome", ProfileAnswerOutcome);
export const addressForm = pgEnum("AddressForm", AddressForm);
export const learnerConditionKind = namedEnum("LearnerConditionKind", LearnerConditionKind, {
  blindOrLowVision: "blind_or_low_vision",
  colorBlind: "color_blind",
  deafOrHardOfHearing: "deaf_or_hard_of_hearing",
});
export const savedMindMapKind = pgEnum("SavedMindMapKind", SavedMindMapKind);
export const schoolKind = pgEnum("SchoolKind", SchoolKind);
export const schoolKeyKind = pgEnum("SchoolKeyKind", SchoolKeyKind);
export const schoolSessionKind = pgEnum("SchoolSessionKind", SchoolSessionKind);
export const schoolReach = pgEnum("SchoolReach", SchoolReach);
export const contactChannel = pgEnum("ContactChannel", ContactChannel);
export const personNoteArea = pgEnum("PersonNoteArea", PersonNoteArea);
export const schoolImportState = pgEnum("SchoolImportState", SchoolImportState);
export const schoolYearState = pgEnum("SchoolYearState", SchoolYearState);
export const enrollmentKind = pgEnum("EnrollmentKind", EnrollmentKind);
export const classSessionState = pgEnum("ClassSessionState", ClassSessionState);
export const assignmentKind = pgEnum("AssignmentKind", AssignmentKind);
export const resultTallyAbout = pgEnum("ResultTallyAbout", ResultTallyAbout);
export const workState = pgEnum("WorkState", WorkState);
export const answerVia = pgEnum("AnswerVia", AnswerVia);
export const answerVerdict = pgEnum("AnswerVerdict", AnswerVerdict);
export const attendanceMeaning = pgEnum("AttendanceMeaning", AttendanceMeaning);
export const absenceState = pgEnum("AbsenceState", AbsenceState);
export const deliveryState = pgEnum("DeliveryState", DeliveryState);
export const receiptOutcome = pgEnum("ReceiptOutcome", ReceiptOutcome);
export const schoolAction = pgEnum("SchoolAction", SchoolAction);
export const curriculumTextUse = pgEnum("CurriculumTextUse", CurriculumTextUse);
export const itemFormat = namedEnum("ItemFormat", ItemFormat, {
  matchPairs: "match_pairs",
  multipleChoice: "multiple_choice",
  trueFalse: "true_false",
});
export const cefrLevel = pgEnum("CefrLevel", CefrLevel);
export const skillMainMode = namedEnum("SkillMainMode", SkillMainMode, {
  spokenInteraction: "spoken_interaction",
});
export const itemSetKind = pgEnum("ItemSetKind", ItemSetKind);
export const sourceKind = pgEnum("SourceKind", SourceKind);
export const sourceReadState = pgEnum("SourceReadState", SourceReadState);
export const sourceLookupKind = pgEnum("SourceLookupKind", SourceLookupKind);
export const targetCutoffStatus = pgEnum("TargetCutoffStatus", TargetCutoffStatus);
export const courseWeightsStatus = pgEnum("CourseWeightsStatus", CourseWeightsStatus);
export const learnerSourceOrigin = pgEnum("LearnerSourceOrigin", LearnerSourceOrigin);
export const contentReviewStatus = pgEnum("ContentReviewStatus", ContentReviewStatus);
export const staffJobItemStatus = pgEnum("StaffJobItemStatus", StaffJobItemStatus);
export const learningEventKind = pgEnum("LearningEventKind", LearningEventKind);
export const pushPlatform = pgEnum("PushPlatform", PushPlatform);
export const studyBlockKind = pgEnum("StudyBlockKind", StudyBlockKind);
export const studyBlockStatus = pgEnum("StudyBlockStatus", StudyBlockStatus);
export const usageKind = namedEnum(
  "UsageKind",
  UsageKind,
  {
    codeRun: "code_run",
    lessonStart: "lesson_start",
    mindMap: "mind_map",
    mockQuestions: "mock_questions",
    tutorMessage: "tutor_message",
  },
  [
    "lessonStart",
    "explanation",
    "goal",
    "tutorMessage",
    "upload",
    "conversation",
    "assist",
    "mindMap",
    "outline",
    "mockQuestions",
    "codeRun",
  ],
);
export const buddyKind = pgEnum("BuddyKind", BuddyKind);
export const buddyGlasses = namedEnum("BuddyGlasses", BuddyGlasses, {
  catEye: "cat_eye",
  flipUp: "flip_up",
  halfMoon: "half_moon",
});
export const readingScript = pgEnum("ReadingScript", ReadingScript);
export const brandChargeWork = namedEnum("BrandChargeWork", BrandChargeWork, {
  newLesson: "new_lesson",
});
export const contractProduct = pgEnum("ContractProduct", ContractProduct);
export const contractState = pgEnum("ContractState", ContractState);
export const contractPaymentKind = pgEnum("ContractPaymentKind", ContractPaymentKind);
export const contractPriceUnit = pgEnum("ContractPriceUnit", ContractPriceUnit);
export const liveCallPurpose = pgEnum("LiveCallPurpose", LiveCallPurpose);
export const practiceChannel = pgEnum("PracticeChannel", PracticeChannel);
export const practiceEnding = namedEnum("PracticeEnding", PracticeEnding, {
  personLeft: "person_left",
  theyLeft: "they_left",
});
export const practiceSide = pgEnum("PracticeSide", PracticeSide);
export const teamsOwnCourses = namedEnum("TeamsOwnCourses", TeamsOwnCourses, {
  someGroups: "some_groups",
});
export const teamsRole = pgEnum("TeamsRole", TeamsRole);
export const teamsLinkKind = pgEnum("TeamsLinkKind", TeamsLinkKind);
export const teamsImportKind = pgEnum("TeamsImportKind", TeamsImportKind);
export const teamsContentState = pgEnum("TeamsContentState", TeamsContentState);
export const teamsPointState = namedEnum("TeamsPointState", TeamsPointState, {
  companyPart: "company_part",
  leftOut: "left_out",
});
export const teamsGivenKind = pgEnum("TeamsGivenKind", TeamsGivenKind);
export const teamsResult = namedEnum("TeamsResult", TeamsResult, { notYet: "not_yet" });
export const teamsProofSource = namedEnum("TeamsProofSource", TeamsProofSource, {
  beforeZoonk: "before_zoonk",
  inPerson: "in_person",
});
export const teamsTextKind = pgEnum("TeamsTextKind", TeamsTextKind);
export const teamsNoteKind = pgEnum("TeamsNoteKind", TeamsNoteKind);
export const teamsProposalKind = pgEnum("TeamsProposalKind", TeamsProposalKind);
export const teamsProposalState = pgEnum("TeamsProposalState", TeamsProposalState);
export const teamsTopicsKind = namedEnum("TeamsTopicsKind", TeamsTopicsKind, {
  hardLessons: "hard_lessons",
  hardPractice: "hard_practice",
});
export const teamsHistoryBy = pgEnum("TeamsHistoryBy", TeamsHistoryBy);
export const profileRoleKind = pgEnum("ProfileRoleKind", ProfileRoleKind);
export const interestVerb = pgEnum("InterestVerb", InterestVerb);
export const reportReason = pgEnum("ReportReason", ReportReason);
export const reportOutcome = pgEnum("ReportOutcome", ReportOutcome);
