// @ts-nocheck
import { pgTable, pgEnum, varchar, uuid, text, boolean, date, timestamp, doublePrecision, integer, customType, bigint, jsonb, smallint, char, index, uniqueIndex, foreignKey, primaryKey, check } from "drizzle-orm/pg-core"
import { sql } from "drizzle-orm"

export const addressForm = pgEnum("AddressForm", ["feminine", "masculine", "neutral"])
export const buddyGlasses = pgEnum("BuddyGlasses", ["round", "star", "aviator", "cat_eye", "retro", "monocle", "diamond", "heart", "shutter", "half_moon", "goggles", "hexagon", "flip_up"])
export const buddyKind = pgEnum("BuddyKind", ["zu", "noodle", "beep", "otto"])
export const cefrLevel = pgEnum("CefrLevel", ["A1", "A2", "B1", "B2", "C1", "C2"])
export const certificateKind = pgEnum("CertificateKind", ["course", "language_level"])
export const contentFixStatus = pgEnum("ContentFixStatus", ["proposed", "applied", "rejected", "stale", "approved", "withdrawn"])
export const contentReviewStatus = pgEnum("ContentReviewStatus", ["open", "rewritten", "dismissed"])
export const courseFormat = pgEnum("CourseFormat", ["coding", "core", "exam", "instrument", "language", "personalized", "practical", "question"])
export const courseLevel = pgEnum("CourseLevel", ["overview", "beginner", "intermediate", "advanced"])
export const courseWeightsStatus = pgEnum("CourseWeightsStatus", ["found", "unknown"])
export const feedbackStatus = pgEnum("FeedbackStatus", ["new", "read", "replied"])
export const generationStatus = pgEnum("GenerationStatus", ["pending", "running", "completed", "failed"])
export const goalKind = pgEnum("GoalKind", ["learn", "explain", "language", "exam"])
export const goalStatus = pgEnum("GoalStatus", ["active", "paused", "completed", "archived"])
export const itemFormat = pgEnum("ItemFormat", ["multiple_choice", "true_false", "typed", "spoken", "essay", "match_pairs", "order", "numeric"])
export const itemSetKind = pgEnum("ItemSetKind", ["text", "chart", "case", "audio"])
export const languageConversationKind = pgEnum("LanguageConversationKind", ["practice", "checkpoint", "speaking_mock", "exam_speaking"])
export const languageConversationStatus = pgEnum("LanguageConversationStatus", ["ready", "completed"])
export const languageSkill = pgEnum("LanguageSkill", ["reading", "listening", "speaking", "writing"])
export const learnerConditionKind = pgEnum("LearnerConditionKind", ["adhd", "autism", "dyslexia", "dyscalculia", "blind_or_low_vision", "color_blind", "deaf_or_hard_of_hearing", "speech", "motor", "anxiety", "other"])
export const learnerSourceOrigin = pgEnum("LearnerSourceOrigin", ["upload", "research"])
export const learningEventKind = pgEnum("LearningEventKind", ["lesson", "review", "questions", "mock", "checkpoint", "session", "explanation", "conversation"])
export const lessonQualityOutcome = pgEnum("LessonQualityOutcome", ["needsFix", "passed"])
export const lessonQualityPhase = pgEnum("LessonQualityPhase", ["codeCheck", "firstReview", "practiceLoss"])
export const lessonQuestionContextKind = pgEnum("LessonQuestionContextKind", ["lesson", "step", "answer", "chapter", "plan", "mock", "subject", "item", "call"])
export const lessonQuestionStatus = pgEnum("LessonQuestionStatus", ["pending", "running", "completed", "failed"])
export const lessonScreenSuggestion = pgEnum("LessonScreenSuggestion", ["simpler", "deeper", "example"])
export const libraryVisibility = pgEnum("LibraryVisibility", ["public", "private"])
export const liveCallState = pgEnum("LiveCallState", ["reserved", "starting", "live", "ended"])
export const masteryState = pgEnum("MasteryState", ["new", "learning", "solid", "mastered"])
export const materialIntent = pgEnum("MaterialIntent", ["exam", "understand"])
export const mediaKind = pgEnum("MediaKind", ["image", "audio"])
export const memoryCategory = pgEnum("MemoryCategory", ["goals", "background", "routine", "preferences", "learning", "context"])
export const memoryFactStatus = pgEnum("MemoryFactStatus", ["active", "superseded", "deleted"])
export const memoryOrigin = pgEnum("MemoryOrigin", ["said", "noticed"])
export const milestoneKind = pgEnum("MilestoneKind", ["badge", "belt", "glasses", "buddy_stage"])
export const mistakeCause = pgEnum("MistakeCause", ["gap", "misread", "trap", "time", "guess"])
export const mistakePatternKind = pgEnum("MistakePatternKind", ["pattern", "typos"])
export const mistakeStatus = pgEnum("MistakeStatus", ["open", "fixed"])
export const mockExamStatus = pgEnum("MockExamStatus", ["active", "finished", "handedIn"])
export const onboardingDraftStatus = pgEnum("OnboardingDraftStatus", ["understanding", "understood", "failed"])
export const planChangeStatus = pgEnum("PlanChangeStatus", ["proposed", "applied", "declined", "undone", "replaced"])
export const planItemStatus = pgEnum("PlanItemStatus", ["todo", "done", "skipped", "tested_out"])
export const profileAnswerOutcome = pgEnum("ProfileAnswerOutcome", ["answered", "declined"])
export const profileQuestion = pgEnum("ProfileQuestion", ["work", "tools", "studies", "watch", "listen", "play", "read", "activities", "conditions", "learning_support", "address_form"])
export const pushPlatform = pgEnum("PushPlatform", ["ios", "android"])
export const researchUploadReason = pgEnum("ResearchUploadReason", ["no_official_source", "unverified", "class_material"])
export const savedMindMapKind = pgEnum("SavedMindMapKind", ["chapter", "lesson"])
export const sourceKind = pgEnum("SourceKind", ["official", "secondary", "upload"])
export const sourceReadState = pgEnum("SourceReadState", ["owed", "read", "failed"])
export const studyBlockKind = pgEnum("StudyBlockKind", ["review", "learn", "practice", "produce", "checkpoint"])
export const subscriptionProvider = pgEnum("SubscriptionProvider", ["stripe", "google", "apple", "zoonk"])
export const targetCutoffStatus = pgEnum("TargetCutoffStatus", ["found", "unknown"])
export const tutorThreadKind = pgEnum("TutorThreadKind", ["lesson", "chapter", "plan", "mock", "subject", "item", "call"])
export const usageKind = pgEnum("UsageKind", ["lesson_start", "explanation", "goal", "tutor_message", "upload", "conversation", "assist", "mind_map", "outline", "mock_questions", "code_run"])
export const attemptEvidence = pgEnum("AttemptEvidence", ["independent", "guided", "replay"])
export const codeRunStop = pgEnum("CodeRunStop", ["done", "error", "timeout", "too_much_output", "unavailable"])
export const spokenTakeSurface = pgEnum("SpokenTakeSurface", ["lesson", "replay", "review"])
export const spokenTakeLabel = pgEnum("SpokenTakeLabel", ["understandable", "not_understandable", "unusable"])
export const skillMainMode = pgEnum("SkillMainMode", ["spoken_interaction", "listening", "reading", "writing"])
export const readingScript = pgEnum("ReadingScript", ["Cyrl", "Latn"])
export const contentAudience = pgEnum("ContentAudience", ["practitioner"])
export const goalAudienceChoice = pgEnum("GoalAudienceChoice", ["general", "practitioner"])
export const planItemKind = pgEnum("PlanItemKind", ["lesson", "chapter", "checkpoint", "boss", "practice"])
export const planSetupTask = pgEnum("PlanSetupTask", ["placement", "notice"])
export const learnerMindMapStatus = pgEnum("LearnerMindMapStatus", ["reading", "linked", "refused", "notDrawn", "failed"])
export const learnerMindMapOrigin = pgEnum("LearnerMindMapOrigin", ["made", "reused", "saved"])
export const sourceLookupKind = pgEnum("SourceLookupKind", ["law", "guideline"])
export const studyBlockStatus = pgEnum("StudyBlockStatus", ["active", "completed", "skipped"])
export const newsletterSource = pgEnum("NewsletterSource", ["blog", "site", "app"])
export const contentFixUnit = pgEnum("ContentFixUnit", ["course", "chapter", "lesson", "item", "level_test", "skill", "source", "media_asset", "exam_blueprint", "item_set", "word", "sentence", "exam_skill_graph", "language_skill_graph", "product", "organization", "mind_map", "brand_page", "brand_document", "brand_opening", "brand_problem"])
export const feedbackContentKind = pgEnum("FeedbackContentKind", ["course", "chapter", "lesson", "step", "item", "media_asset", "answer_explanation", "lesson_question", "plan", "plan_change"])
export const libraryStepKind = pgEnum("LibraryStepKind", ["hook", "explanation", "worked_example", "check", "typed_answer", "spoken_answer", "activity", "multiple_choice", "fill_blank", "match_columns", "vocabulary", "reading", "reply", "listening", "translation", "alphabet", "summary"])
export const sayingSource = pgEnum("SayingSource", ["onboarding", "settings", "buddy"])
export const tutorFigureStatus = pgEnum("TutorFigureStatus", ["drawing", "ready", "failed"])
export const teachingChangeStatus = pgEnum("TeachingChangeStatus", ["proposed", "applied", "undone"])
export const followUpKind = pgEnum("FollowUpKind", ["place_exam_skills", "refresh_path", "prepare_goal", "prepare_goal_lessons", "judge_goal_audience", "prepare_mock_supply", "prepare_placement_items", "prepare_level_test_bank", "replenish_level_test_checks", "rebuild_goal_curriculum", "write_lesson", "write_second_take", "classify_mistake_cause", "find_mistake_pattern", "suggest_profile_tools", "draw_tutor_figure", "remember_onboarding", "check_fact_sensitivity", "voice_word", "check_speech_clip", "grade_mock_essays", "write_speaking_paper", "review_alphabet_lesson", "check_upload_visibility", "read_upload", "answer_research_upload", "end_web_plus_beside_store", "ask_to_cancel_second_store_plus", "settle_session_day", "settle_test_out_plans", "make_chapter_mind_map", "make_mind_map", "prepare_content_fix_media", "voice_content_fix", "write_sentence_orders", "update_lessons_showing", "catch_up_mock_replan", "settle_mock", "research_goal", "repair_exam_graph_plans", "read_brand_document", "write_brand_course", "rewrite_lessons", "read_jobs_page"])
export const liveCallEndReason = pgEnum("LiveCallEndReason", ["learner", "deadline", "reconnect", "takeover", "completion", "failed"])
export const staffJobItemStatus = pgEnum("StaffJobItemStatus", ["queued", "running", "drafted", "skipped", "failed"])
export const brandSiteState = pgEnum("BrandSiteState", ["reading", "ready", "unreadable", "needsProof", "refused"])
export const brandClaimProof = pgEnum("BrandClaimProof", ["email", "tag", "file", "dns"])
export const brandClaimOutcome = pgEnum("BrandClaimOutcome", ["granted", "kept"])
export const brandOpeningStatus = pgEnum("BrandOpeningStatus", ["open", "closed"])
export const brandDocumentOrigin = pgEnum("BrandDocumentOrigin", ["site", "upload", "github"])
export const brandDocumentAudience = pgEnum("BrandDocumentAudience", ["public", "team"])
export const brandDocumentTopic = pgEnum("BrandDocumentTopic", ["product", "culture"])
export const brandDocumentState = pgEnum("BrandDocumentState", ["owed", "reading", "ready", "failed"])
export const brandDocumentProblem = pgEnum("BrandDocumentProblem", ["blocked", "notFound", "empty", "unsupported", "tooBig", "pagesUnread"])
export const brandBillNoticeKind = pgEnum("BrandBillNoticeKind", ["limitNear", "limitReached", "usageJump", "paymentFailed"])
export const brandChargeKind = pgEnum("BrandChargeKind", ["ai", "lesson"])


export const prismaMigrations = pgTable("_prisma_migrations", {
	id: varchar({ length: 36 }).primaryKey(),
	checksum: varchar({ length: 64 }).notNull(),
	finishedAt: timestamp("finished_at", { withTimezone: true }),
	migrationName: varchar("migration_name", { length: 255 }).notNull(),
	logs: text(),
	rolledBackAt: timestamp("rolled_back_at", { withTimezone: true }),
	startedAt: timestamp("started_at", { withTimezone: true }).default(sql`now()`).notNull(),
	appliedStepsCount: integer("applied_steps_count").default(0).notNull(),
});

export const accessRecords = pgTable("access_records", {
	id: uuid().primaryKey(),
	userId: uuid("user_id").notNull(),
	ipAddress: text("ip_address"),
	createdAt: timestamp("created_at", { precision: 3 }).notNull(),
}, (table) => [
	index("access_records_created_at_idx").using("btree", table.createdAt.asc().nullsLast()),
]);

export const accountDeletions = pgTable("account_deletions", {
	id: uuid().default(sql`uuidv7()`).primaryKey(),
	userId: uuid("user_id").notNull(),
	deletedAt: timestamp("deleted_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	analyticsRemovedAt: timestamp("analytics_removed_at", { precision: 3 }),
}, (table) => [
	index("account_deletions_analytics_removed_at_deleted_at_idx").using("btree", table.analyticsRemovedAt.asc().nullsLast(), table.deletedAt.asc().nullsLast()),
]);

export const accounts = pgTable("accounts", {
	accountId: text("account_id").notNull(),
	providerId: text("provider_id").notNull(),
	accessToken: text("access_token"),
	refreshToken: text("refresh_token"),
	idToken: text("id_token"),
	accessTokenExpiresAt: timestamp("access_token_expires_at", { precision: 3 }),
	refreshTokenExpiresAt: timestamp("refresh_token_expires_at", { precision: 3 }),
	scope: text(),
	password: text(),
	createdAt: timestamp("created_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	updatedAt: timestamp("updated_at", { precision: 3 }).notNull(),
	id: uuid().default(sql`uuidv7()`).primaryKey(),
	userId: uuid("user_id").notNull(),
}, (table) => [
	foreignKey({
		columns: [table.userId],
		foreignColumns: [users.id],
		name: "accounts_user_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	uniqueIndex("accounts_provider_id_account_id_key").using("btree", table.providerId.asc().nullsLast(), table.accountId.asc().nullsLast()),
	index("accounts_user_id_idx").using("btree", table.userId.asc().nullsLast()),
]);

export const aiCalls = pgTable("ai_calls", {
	id: uuid().default(sql`uuidv7()`).primaryKey(),
	task: text().notNull(),
	model: text().notNull(),
	requestedModel: text("requested_model").notNull(),
	provider: text().notNull(),
	serviceTier: varchar("service_tier", { length: 10 }),
	credential: varchar({ length: 10 }),
	promptVersion: text("prompt_version").notNull(),
	runId: text("run_id").notNull(),
	traceId: text("trace_id"),
	userId: uuid("user_id"),
	goalId: uuid("goal_id"),
	contentScope: varchar("content_scope", { length: 10 }).notNull(),
	inputTokens: integer("input_tokens").default(0).notNull(),
	cacheReadTokens: integer("cache_read_tokens").default(0).notNull(),
	cacheWriteTokens: integer("cache_write_tokens").default(0).notNull(),
	outputTokens: integer("output_tokens").default(0).notNull(),
	reasoningTokens: integer("reasoning_tokens").default(0).notNull(),
	audioSeconds: doublePrecision("audio_seconds"),
	characters: integer(),
	images: integer(),
	costUsd: doublePrecision("cost_usd"),
	gatewayCostUsd: doublePrecision("gateway_cost_usd"),
	latencyMs: integer("latency_ms").notNull(),
	createdAt: timestamp("created_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	failed: boolean(),
	payerOrganizationId: uuid("payer_organization_id"),
}, (table) => [
	foreignKey({
		columns: [table.goalId],
		foreignColumns: [goals.id],
		name: "ai_calls_goal_id_fkey"
	}).onUpdate("cascade").onDelete("set null"),
	foreignKey({
		columns: [table.userId],
		foreignColumns: [users.id],
		name: "ai_calls_user_id_fkey"
	}).onUpdate("cascade").onDelete("set null"),
	index("ai_calls_created_at_idx").using("btree", table.createdAt.asc().nullsLast()),
	index("ai_calls_goal_id_idx").using("btree", table.goalId.asc().nullsLast()),
	index("ai_calls_payer_organization_id_created_at_idx").using("btree", table.payerOrganizationId.asc().nullsLast(), table.createdAt.asc().nullsLast()).where(sql`(payer_organization_id IS NOT NULL)`),
	index("ai_calls_run_id_idx").using("btree", table.runId.asc().nullsLast()),
	index("ai_calls_task_created_at_idx").using("btree", table.task.asc().nullsLast(), table.createdAt.asc().nullsLast()),
	index("ai_calls_user_id_created_at_idx").using("btree", table.userId.asc().nullsLast(), table.createdAt.asc().nullsLast()),
]);

export const aiFailureDismissals = pgTable("ai_failure_dismissals", {
	workflow: text().notNull(),
	targetId: uuid("target_id").notNull(),
	run: text().notNull(),
	dismissedAt: timestamp("dismissed_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
}, (table) => [
	primaryKey({ columns: [table.workflow, table.targetId, table.run], name: "ai_failure_dismissals_pkey"}),
]);

export const anonymousExamResults = pgTable("anonymous_exam_results", {
	id: uuid().defaultRandom().primaryKey(),
	examBlueprintId: uuid("exam_blueprint_id").notNull(),
	score: doublePrecision().notNull(),
	scale: text().notNull(),
	maxScore: doublePrecision("max_score"),
	estimateLow: doublePrecision("estimate_low").notNull(),
	estimateHigh: doublePrecision("estimate_high").notNull(),
	reportedOn: date("reported_on").notNull(),
}, (table) => [
	foreignKey({
		columns: [table.examBlueprintId],
		foreignColumns: [examBlueprints.id],
		name: "anonymous_exam_results_exam_blueprint_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	index("anonymous_exam_results_exam_blueprint_id_reported_on_idx").using("btree", table.examBlueprintId.asc().nullsLast(), table.reportedOn.asc().nullsLast()),
]);

export const anonymousFirstAnswers = pgTable("anonymous_first_answers", {
	id: uuid().defaultRandom().primaryKey(),
	itemId: uuid("item_id").notNull(),
	isCorrect: boolean("is_correct").notNull(),
}, (table) => [
	foreignKey({
		columns: [table.itemId],
		foreignColumns: [items.id],
		name: "anonymous_first_answers_item_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	index("anonymous_first_answers_item_id_idx").using("btree", table.itemId.asc().nullsLast()),
]);

export const anonymousLevelTests = pgTable("anonymous_level_tests", {
	id: uuid().primaryKey(),
	language: varchar({ length: 10 }).notNull(),
	targetLanguage: varchar("target_language", { length: 10 }).notNull(),
	bankRunId: text("bank_run_id").notNull(),
	startScore: doublePrecision("start_score").notNull(),
	answers: jsonb().notNull(),
	questions: jsonb().notNull(),
}, (table) => [
	index("anonymous_level_tests_language_target_language_bank_run_id_idx").using("btree", table.language.asc().nullsLast(), table.targetLanguage.asc().nullsLast(), table.bankRunId.asc().nullsLast()),
]);

export const anonymousMockAnswers = pgTable("anonymous_mock_answers", {
	id: uuid().defaultRandom().primaryKey(),
	examBlueprintId: uuid("exam_blueprint_id").notNull(),
	mockKey: uuid("mock_key").notNull(),
	learnerKey: uuid("learner_key").notNull(),
	finishedOn: date("finished_on").notNull(),
	durationMs: integer("duration_ms").notNull(),
}, (table) => [
	foreignKey({
		columns: [table.examBlueprintId],
		foreignColumns: [examBlueprints.id],
		name: "anonymous_mock_answers_exam_blueprint_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	index("anonymous_mock_answers_exam_blueprint_id_finished_on_idx").using("btree", table.examBlueprintId.asc().nullsLast(), table.finishedOn.asc().nullsLast()),
	index("anonymous_mock_answers_mock_key_idx").using("btree", table.mockKey.asc().nullsLast()),
]);

export const answerExplanations = pgTable("answer_explanations", {
	id: uuid().default(sql`uuidv7()`).primaryKey(),
	itemId: uuid("item_id"),
	stepId: uuid("step_id"),
	language: varchar({ length: 10 }).notNull(),
	normalizedAnswer: text("normalized_answer").notNull(),
	explanation: text().notNull(),
	model: text().notNull(),
	promptVersion: text("prompt_version").notNull(),
	runId: text("run_id").notNull(),
	generatedAt: timestamp("generated_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	createdAt: timestamp("created_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
}, (table) => [
	foreignKey({
		columns: [table.itemId],
		foreignColumns: [items.id],
		name: "answer_explanations_item_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	foreignKey({
		columns: [table.stepId],
		foreignColumns: [librarySteps.id],
		name: "answer_explanations_step_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	uniqueIndex("answer_explanations_item_id_normalized_answer_language_key").using("btree", table.itemId.asc().nullsLast(), table.normalizedAnswer.asc().nullsLast(), table.language.asc().nullsLast()),
	uniqueIndex("answer_explanations_step_id_normalized_answer_language_key").using("btree", table.stepId.asc().nullsLast(), table.normalizedAnswer.asc().nullsLast(), table.language.asc().nullsLast()),
]);

export const attempts = pgTable("attempts", {
	id: uuid().default(sql`uuidv7()`).primaryKey(),
	userId: uuid("user_id").notNull(),
	stepId: uuid("step_id"),
	itemId: uuid("item_id"),
	skillId: uuid("skill_id"),
	studySessionId: uuid("study_session_id"),
	mockExamId: uuid("mock_exam_id"),
	answer: jsonb().notNull(),
	targetLanguage: varchar("target_language", { length: 10 }),
	isCorrect: boolean("is_correct").notNull(),
	score: doublePrecision(),
	durationMs: integer("duration_ms").notNull(),
	answeredAt: timestamp("answered_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	localDate: date("local_date").notNull(),
	hour: smallint().notNull(),
	weekday: smallint().notNull(),
	isPlacement: boolean("is_placement").default(false).notNull(),
	focusTestId: uuid("focus_test_id"),
	fromLesson: boolean("from_lesson").notNull(),
	cause: mistakeCause(),
	evidence: attemptEvidence(),
}, (table) => [
	foreignKey({
		columns: [table.itemId],
		foreignColumns: [items.id],
		name: "attempts_item_id_fkey"
	}).onUpdate("cascade").onDelete("set null"),
	foreignKey({
		columns: [table.mockExamId],
		foreignColumns: [mockExams.id],
		name: "attempts_mock_exam_id_fkey"
	}).onUpdate("cascade").onDelete("set null"),
	foreignKey({
		columns: [table.skillId],
		foreignColumns: [skills.id],
		name: "attempts_skill_id_fkey"
	}).onUpdate("cascade").onDelete("set null"),
	foreignKey({
		columns: [table.stepId],
		foreignColumns: [librarySteps.id],
		name: "attempts_step_id_fkey"
	}).onUpdate("cascade").onDelete("set null"),
	foreignKey({
		columns: [table.studySessionId],
		foreignColumns: [studySessions.id],
		name: "attempts_study_session_id_fkey"
	}).onUpdate("cascade").onDelete("set null"),
	foreignKey({
		columns: [table.userId],
		foreignColumns: [users.id],
		name: "attempts_user_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	index("attempts_item_id_idx").using("btree", table.itemId.asc().nullsLast()),
	uniqueIndex("attempts_mock_exam_id_item_id_key").using("btree", table.mockExamId.asc().nullsLast(), table.itemId.asc().nullsLast()),
	index("attempts_skill_id_idx").using("btree", table.skillId.asc().nullsLast()),
	index("attempts_step_id_idx").using("btree", table.stepId.asc().nullsLast()),
	index("attempts_study_session_id_idx").using("btree", table.studySessionId.asc().nullsLast()),
	index("attempts_test_answers_user_id_skill_id_idx").using("btree", table.userId.asc().nullsLast(), table.skillId.asc().nullsLast()).where(sql`((mock_exam_id IS NULL) AND (is_placement OR ((item_id IS NOT NULL) AND (NOT from_lesson) AND (study_session_id IS NULL))))`),
	index("attempts_user_id_answered_at_idx").using("btree", table.userId.asc().nullsLast(), table.answeredAt.asc().nullsLast()),
	index("attempts_user_id_skill_id_idx").using("btree", table.userId.asc().nullsLast(), table.skillId.asc().nullsLast()),
]);

export const brandBillNotices = pgTable("brand_bill_notices", {
	periodId: uuid("period_id").notNull(),
	kind: brandBillNoticeKind().notNull(),
	sentAt: timestamp("sent_at", { precision: 3 }),
	createdAt: timestamp("created_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
}, (table) => [
	primaryKey({ columns: [table.periodId, table.kind], name: "brand_bill_notices_pkey"}),
	foreignKey({
		columns: [table.periodId],
		foreignColumns: [brandPeriods.id],
		name: "brand_bill_notices_period_id_fkey"
	}).onUpdate("cascade").onDelete("restrict"),
	index("brand_bill_notices_sent_at_idx").using("btree", table.sentAt.asc().nullsLast()),
]);

export const brandCharges = pgTable("brand_charges", {
	id: uuid().default(sql`uuidv7()`).primaryKey(),
	organizationId: uuid("organization_id").notNull(),
	kind: brandChargeKind().notNull(),
	sourceKey: text("source_key").notNull(),
	periodId: uuid("period_id").notNull(),
	amountMicros: integer("amount_micros").notNull(),
	lessonId: uuid("lesson_id"),
	occurredAt: timestamp("occurred_at", { precision: 3 }).notNull(),
	createdAt: timestamp("created_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
}, (table) => [
	foreignKey({
		columns: [table.periodId],
		foreignColumns: [brandPeriods.id],
		name: "brand_charges_period_id_fkey"
	}).onUpdate("cascade").onDelete("restrict"),
	uniqueIndex("brand_charges_organization_id_kind_source_key_key").using("btree", table.organizationId.asc().nullsLast(), table.kind.asc().nullsLast(), table.sourceKey.asc().nullsLast()),
	index("brand_charges_period_id_kind_idx").using("btree", table.periodId.asc().nullsLast(), table.kind.asc().nullsLast()),
]);

export const brandClaimDisputes = pgTable("brand_claim_disputes", {
	id: uuid().default(sql`uuidv7()`).primaryKey(),
	organizationId: uuid("organization_id").notNull(),
	userId: uuid("user_id").notNull(),
	proof: brandClaimProof().notNull(),
	outcome: brandClaimOutcome(),
	settledAt: timestamp("settled_at", { precision: 3 }),
	settledById: uuid("settled_by_id"),
	createdAt: timestamp("created_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
}, (table) => [
	foreignKey({
		columns: [table.organizationId],
		foreignColumns: [organizations.id],
		name: "brand_claim_disputes_organization_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	foreignKey({
		columns: [table.settledById],
		foreignColumns: [users.id],
		name: "brand_claim_disputes_settled_by_id_fkey"
	}).onUpdate("cascade").onDelete("set null"),
	foreignKey({
		columns: [table.userId],
		foreignColumns: [users.id],
		name: "brand_claim_disputes_user_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	uniqueIndex("brand_claim_disputes_open_key").using("btree", table.organizationId.asc().nullsLast(), table.userId.asc().nullsLast()).where(sql`(settled_at IS NULL)`),
	index("brand_claim_disputes_organization_id_idx").using("btree", table.organizationId.asc().nullsLast()),
	index("brand_claim_disputes_settled_by_id_idx").using("btree", table.settledById.asc().nullsLast()),
	index("brand_claim_disputes_user_id_idx").using("btree", table.userId.asc().nullsLast()),
]);

export const brandDocumentSources = pgTable("brand_document_sources", {
	documentId: uuid("document_id").notNull(),
	sourceId: uuid("source_id").notNull(),
	createdAt: timestamp("created_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
}, (table) => [
	primaryKey({ columns: [table.documentId, table.sourceId], name: "brand_document_sources_pkey"}),
	foreignKey({
		columns: [table.documentId],
		foreignColumns: [brandDocuments.id],
		name: "brand_document_sources_document_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	foreignKey({
		columns: [table.sourceId],
		foreignColumns: [sources.id],
		name: "brand_document_sources_source_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	index("brand_document_sources_source_id_idx").using("btree", table.sourceId.asc().nullsLast()),
]);

export const brandDocuments = pgTable("brand_documents", {
	id: uuid().default(sql`uuidv7()`).primaryKey(),
	organizationId: uuid("organization_id").notNull(),
	origin: brandDocumentOrigin().notNull(),
	audience: brandDocumentAudience().default("public").notNull(),
	topic: brandDocumentTopic().default("product").notNull(),
	title: text().notNull(),
	url: text(),
	replacementUrl: text("replacement_url"),
	replacementTitle: text("replacement_title"),
	state: brandDocumentState().default("owed").notNull(),
	problem: brandDocumentProblem(),
	unreadPages: integer("unread_pages").array().default(sql`ARRAY[]`),
	pagesRead: jsonb("pages_read"),
	runId: text("run_id"),
	pagesFound: integer("pages_found"),
	readAt: timestamp("read_at", { precision: 3 }),
	nextReadAt: timestamp("next_read_at", { precision: 3 }),
	archivedAt: timestamp("archived_at", { precision: 3 }),
	createdAt: timestamp("created_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	updatedAt: timestamp("updated_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
}, (table) => [
	foreignKey({
		columns: [table.organizationId],
		foreignColumns: [organizations.id],
		name: "brand_documents_organization_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	index("brand_documents_next_read_at_idx").using("btree", table.nextReadAt.asc().nullsLast()),
	index("brand_documents_organization_id_idx").using("btree", table.organizationId.asc().nullsLast()),
]);

export const brandDomains = pgTable("brand_domains", {
	id: uuid().default(sql`uuidv7()`).primaryKey(),
	organizationId: uuid("organization_id").notNull(),
	hostname: text().notNull(),
	challenge: text().notNull(),
	provedAt: timestamp("proved_at", { precision: 3 }),
	verifiedAt: timestamp("verified_at", { precision: 3 }),
	removeOwedAt: timestamp("remove_owed_at", { precision: 3 }),
	checkedAt: timestamp("checked_at", { precision: 3 }),
	failingSince: timestamp("failing_since", { precision: 3 }),
	createdAt: timestamp("created_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	updatedAt: timestamp("updated_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
}, (table) => [
	foreignKey({
		columns: [table.organizationId],
		foreignColumns: [organizations.id],
		name: "brand_domains_organization_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	uniqueIndex("brand_domains_organization_id_key").using("btree", table.organizationId.asc().nullsLast()),
	uniqueIndex("brand_domains_proved_hostname_key").using("btree", table.hostname.asc().nullsLast()).where(sql`(proved_at IS NOT NULL)`),
	uniqueIndex("brand_domains_verified_hostname_key").using("btree", table.hostname.asc().nullsLast()).where(sql`(verified_at IS NOT NULL)`),
]);

export const brandGuestSharedDays = pgTable("brand_guest_shared_days", {
	day: date().primaryKey(),
	spentMicros: integer("spent_micros").default(0).notNull(),
});

export const brandGuestSpendDays = pgTable("brand_guest_spend_days", {
	organizationId: uuid("organization_id").notNull(),
	day: date().notNull(),
	spentMicros: integer("spent_micros").default(0).notNull(),
}, (table) => [
	primaryKey({ columns: [table.organizationId, table.day], name: "brand_guest_spend_days_pkey"}),
	foreignKey({
		columns: [table.organizationId],
		foreignColumns: [organizations.id],
		name: "brand_guest_spend_days_organization_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
]);

export const brandHandoverAgreements = pgTable("brand_handover_agreements", {
	handoverId: uuid("handover_id").notNull(),
	userId: uuid("user_id").notNull(),
	consentedAt: timestamp("consented_at", { precision: 3 }),
	followedAt: timestamp("followed_at", { precision: 3 }),
	followAgreedAt: timestamp("follow_agreed_at", { precision: 3 }),
	newsSeenAt: timestamp("news_seen_at", { precision: 3 }),
}, (table) => [
	primaryKey({ columns: [table.handoverId, table.userId], name: "brand_handover_agreements_pkey"}),
	foreignKey({
		columns: [table.handoverId],
		foreignColumns: [brandHandovers.id],
		name: "brand_handover_agreements_handover_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	foreignKey({
		columns: [table.userId],
		foreignColumns: [users.id],
		name: "brand_handover_agreements_user_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	index("brand_handover_agreements_user_id_idx").using("btree", table.userId.asc().nullsLast()),
]);

export const brandHandoverPeople = pgTable("brand_handover_people", {
	handoverId: uuid("handover_id").notNull(),
	userId: uuid("user_id").notNull(),
	role: text().notNull(),
}, (table) => [
	primaryKey({ columns: [table.handoverId, table.userId], name: "brand_handover_people_pkey"}),
	foreignKey({
		columns: [table.handoverId],
		foreignColumns: [brandHandovers.id],
		name: "brand_handover_people_handover_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	foreignKey({
		columns: [table.userId],
		foreignColumns: [users.id],
		name: "brand_handover_people_user_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	index("brand_handover_people_user_id_idx").using("btree", table.userId.asc().nullsLast()),
]);

export const brandHandovers = pgTable("brand_handovers", {
	id: uuid().default(sql`uuidv7()`).primaryKey(),
	hiddenId: uuid("hidden_id").notNull(),
	organizationId: uuid("organization_id").notNull(),
	disputeId: uuid("dispute_id"),
	claimProof: brandClaimProof("claim_proof"),
	undoneAt: timestamp("undone_at", { precision: 3 }),
	sweptAt: timestamp("swept_at", { precision: 3 }),
	createdAt: timestamp("created_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
}, (table) => [
	foreignKey({
		columns: [table.hiddenId],
		foreignColumns: [organizations.id],
		name: "brand_handovers_hidden_id_fkey"
	}).onUpdate("cascade").onDelete("restrict"),
	foreignKey({
		columns: [table.organizationId],
		foreignColumns: [organizations.id],
		name: "brand_handovers_organization_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	uniqueIndex("brand_handovers_dispute_id_key").using("btree", table.disputeId.asc().nullsLast()),
	uniqueIndex("brand_handovers_hidden_id_key").using("btree", table.hiddenId.asc().nullsLast()),
	index("brand_handovers_organization_id_created_at_idx").using("btree", table.organizationId.asc().nullsLast(), table.createdAt.asc().nullsLast()),
	index("brand_handovers_swept_at_created_at_idx").using("btree", table.sweptAt.asc().nullsLast(), table.createdAt.asc().nullsLast()),
]);

export const brandHolds = pgTable("brand_holds", {
	id: uuid().default(sql`uuidv7()`).primaryKey(),
	workKey: text("work_key").notNull(),
	organizationId: uuid("organization_id").notNull(),
	periodId: uuid("period_id").notNull(),
	userId: uuid("user_id"),
	goalId: uuid("goal_id"),
	lessonId: uuid("lesson_id"),
	heldMicros: integer("held_micros").notNull(),
	settledMicros: integer("settled_micros"),
	settledAt: timestamp("settled_at", { precision: 3 }),
	createdAt: timestamp("created_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
}, (table) => [
	foreignKey({
		columns: [table.periodId],
		foreignColumns: [brandPeriods.id],
		name: "brand_holds_period_id_fkey"
	}).onUpdate("cascade").onDelete("restrict"),
	index("brand_holds_period_id_settled_at_idx").using("btree", table.periodId.asc().nullsLast(), table.settledAt.asc().nullsLast()),
	index("brand_holds_settled_at_created_at_idx").using("btree", table.settledAt.asc().nullsLast(), table.createdAt.asc().nullsLast()),
	index("brand_holds_user_id_idx").using("btree", table.userId.asc().nullsLast()),
	uniqueIndex("brand_holds_work_key_key").using("btree", table.workKey.asc().nullsLast()),
]);

export const brandOpenings = pgTable("brand_openings", {
	id: uuid().default(sql`uuidv7()`).primaryKey(),
	organizationId: uuid("organization_id").notNull(),
	slug: text().notNull(),
	title: text().notNull(),
	place: text(),
	team: text(),
	applyUrl: text("apply_url").notNull(),
	postingUrl: text("posting_url"),
	asks: jsonb().default([]).notNull(),
	applicantsKnow: text("applicants_know"),
	sourceId: uuid("source_id"),
	sourceHash: text("source_hash"),
	status: brandOpeningStatus().default("open").notNull(),
	courseId: uuid("course_id"),
	model: text(),
	promptVersion: text("prompt_version"),
	runId: text("run_id"),
	generatedAt: timestamp("generated_at", { precision: 3 }),
	editedAt: timestamp("edited_at", { precision: 3 }),
	createdAt: timestamp("created_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	updatedAt: timestamp("updated_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
}, (table) => [
	foreignKey({
		columns: [table.courseId],
		foreignColumns: [courses.id],
		name: "brand_openings_course_id_fkey"
	}).onUpdate("cascade").onDelete("set null"),
	foreignKey({
		columns: [table.organizationId],
		foreignColumns: [organizations.id],
		name: "brand_openings_organization_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	foreignKey({
		columns: [table.sourceId],
		foreignColumns: [sources.id],
		name: "brand_openings_source_id_fkey"
	}).onUpdate("cascade").onDelete("set null"),
	index("brand_openings_course_id_idx").using("btree", table.courseId.asc().nullsLast()),
	uniqueIndex("brand_openings_organization_id_slug_key").using("btree", table.organizationId.asc().nullsLast(), table.slug.asc().nullsLast()),
	index("brand_openings_source_id_idx").using("btree", table.sourceId.asc().nullsLast()),
]);

export const brandPages = pgTable("brand_pages", {
	id: uuid().default(sql`uuidv7()`).primaryKey(),
	organizationId: uuid("organization_id").notNull(),
	language: varchar({ length: 10 }).notNull(),
	question: text().notNull(),
	example: text().notNull(),
	explorer: jsonb(),
	productLines: jsonb("product_lines").default([]).notNull(),
	editedAt: timestamp("edited_at", { precision: 3 }),
	model: text(),
	promptVersion: text("prompt_version"),
	runId: text("run_id"),
	generatedAt: timestamp("generated_at", { precision: 3 }),
	createdAt: timestamp("created_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	updatedAt: timestamp("updated_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
}, (table) => [
	foreignKey({
		columns: [table.organizationId],
		foreignColumns: [organizations.id],
		name: "brand_pages_organization_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	uniqueIndex("brand_pages_organization_id_language_key").using("btree", table.organizationId.asc().nullsLast(), table.language.asc().nullsLast()),
]);

export const brandPeople = pgTable("brand_people", {
	organizationId: uuid("organization_id").notNull(),
	userId: uuid("user_id").notNull(),
	consentedAt: timestamp("consented_at", { precision: 3 }),
	followedAt: timestamp("followed_at", { precision: 3 }),
	followAgreedAt: timestamp("follow_agreed_at", { precision: 3 }),
	newsSeenAt: timestamp("news_seen_at", { precision: 3 }),
	currentGoalId: uuid("current_goal_id"),
	createdAt: timestamp("created_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	updatedAt: timestamp("updated_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
}, (table) => [
	primaryKey({ columns: [table.organizationId, table.userId], name: "brand_people_pkey"}),
	foreignKey({
		columns: [table.currentGoalId],
		foreignColumns: [goals.id],
		name: "brand_people_current_goal_id_fkey"
	}).onUpdate("cascade").onDelete("set null"),
	foreignKey({
		columns: [table.organizationId],
		foreignColumns: [organizations.id],
		name: "brand_people_organization_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	foreignKey({
		columns: [table.userId],
		foreignColumns: [users.id],
		name: "brand_people_user_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	index("brand_people_current_goal_id_idx").using("btree", table.currentGoalId.asc().nullsLast()),
	index("brand_people_user_id_idx").using("btree", table.userId.asc().nullsLast()),
]);

export const brandPeriods = pgTable("brand_periods", {
	id: uuid().default(sql`uuidv7()`).primaryKey(),
	organizationId: uuid("organization_id").notNull(),
	subscriptionId: uuid("subscription_id").notNull(),
	startsAt: timestamp("starts_at", { precision: 3 }).notNull(),
	endsAt: timestamp("ends_at", { precision: 3 }).notNull(),
	reservedMicros: bigint("reserved_micros", { mode: 'number' }).default(0).notNull(),
	settledMicros: bigint("settled_micros", { mode: 'number' }).default(0).notNull(),
	closedAt: timestamp("closed_at", { precision: 3 }),
	billedAt: timestamp("billed_at", { precision: 3 }),
	createdAt: timestamp("created_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	updatedAt: timestamp("updated_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
}, (table) => [
	foreignKey({
		columns: [table.organizationId],
		foreignColumns: [organizations.id],
		name: "brand_periods_organization_id_fkey"
	}).onUpdate("cascade").onDelete("restrict"),
	foreignKey({
		columns: [table.subscriptionId],
		foreignColumns: [subscriptions.id],
		name: "brand_periods_subscription_id_fkey"
	}).onUpdate("cascade").onDelete("restrict"),
	index("brand_periods_organization_id_starts_at_idx").using("btree", table.organizationId.asc().nullsLast(), table.startsAt.asc().nullsLast()),
	uniqueIndex("brand_periods_subscription_id_starts_at_key").using("btree", table.subscriptionId.asc().nullsLast(), table.startsAt.asc().nullsLast()),
]);

export const brandProblemProducts = pgTable("brand_problem_products", {
	problemId: uuid("problem_id").notNull(),
	productId: uuid("product_id").notNull(),
	line: text().notNull(),
	position: smallint().notNull(),
}, (table) => [
	primaryKey({ columns: [table.problemId, table.productId], name: "brand_problem_products_pkey"}),
	foreignKey({
		columns: [table.problemId],
		foreignColumns: [brandProblems.id],
		name: "brand_problem_products_problem_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	foreignKey({
		columns: [table.productId],
		foreignColumns: [products.id],
		name: "brand_problem_products_product_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	index("brand_problem_products_product_id_idx").using("btree", table.productId.asc().nullsLast()),
]);

export const brandProblems = pgTable("brand_problems", {
	id: uuid().default(sql`uuidv7()`).primaryKey(),
	organizationId: uuid("organization_id").notNull(),
	language: varchar({ length: 10 }).notNull(),
	identityKey: text("identity_key").notNull(),
	title: text().notNull(),
	summary: text().notNull(),
	answerable: boolean().notNull(),
	courseId: uuid("course_id"),
	starterPosition: smallint("starter_position"),
	publishedAt: timestamp("published_at", { precision: 3 }),
	ticketCount: integer("ticket_count").default(0).notNull(),
	model: text(),
	promptVersion: text("prompt_version"),
	runId: text("run_id"),
	generatedAt: timestamp("generated_at", { precision: 3 }),
	createdAt: timestamp("created_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	updatedAt: timestamp("updated_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	mergedIntoId: uuid("merged_into_id"),
}, (table) => [
	foreignKey({
		columns: [table.courseId],
		foreignColumns: [courses.id],
		name: "brand_problems_course_id_fkey"
	}).onUpdate("cascade").onDelete("set null"),
	foreignKey({
		columns: [table.mergedIntoId],
		foreignColumns: [table.id],
		name: "brand_problems_merged_into_id_fkey"
	}).onUpdate("cascade").onDelete("set null"),
	foreignKey({
		columns: [table.organizationId],
		foreignColumns: [organizations.id],
		name: "brand_problems_organization_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	index("brand_problems_course_id_idx").using("btree", table.courseId.asc().nullsLast()),
	index("brand_problems_merged_into_id_idx").using("btree", table.mergedIntoId.asc().nullsLast()),
	uniqueIndex("brand_problems_organization_id_language_identity_key_key").using("btree", table.organizationId.asc().nullsLast(), table.language.asc().nullsLast(), table.identityKey.asc().nullsLast()),
]);

export const brandSites = pgTable("brand_sites", {
	id: uuid().default(sql`uuidv7()`).primaryKey(),
	organizationId: uuid("organization_id").notNull(),
	state: brandSiteState().default("reading").notNull(),
	siteKind: text("site_kind"),
	runId: text("run_id"),
	color: varchar({ length: 7 }),
	languages: text().array(),
	previewKey: text("preview_key").notNull(),
	claimedAt: timestamp("claimed_at", { precision: 3 }),
	claimProof: brandClaimProof("claim_proof"),
	removedAt: timestamp("removed_at", { precision: 3 }),
	paysJobPrep: boolean("pays_job_prep").default(false).notNull(),
	monthlyLimitMicros: bigint("monthly_limit_micros", { mode: 'number' }),
	toolsSeeTeam: boolean("tools_see_team").default(false).notNull(),
	jobsUrl: text("jobs_url"),
	jobsHash: text("jobs_hash"),
	jobsReadAt: timestamp("jobs_read_at", { precision: 3 }),
	firstOpenedAt: timestamp("first_opened_at", { precision: 3 }),
	prospectedAt: timestamp("prospected_at", { precision: 3 }),
	createdAt: timestamp("created_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	updatedAt: timestamp("updated_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
}, (table) => [
	foreignKey({
		columns: [table.organizationId],
		foreignColumns: [organizations.id],
		name: "brand_sites_organization_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	uniqueIndex("brand_sites_organization_id_key").using("btree", table.organizationId.asc().nullsLast()),
	uniqueIndex("brand_sites_preview_key_key").using("btree", table.previewKey.asc().nullsLast()),
]);

export const certificates = pgTable("certificates", {
	id: uuid().default(sql`uuidv7()`).primaryKey(),
	userId: uuid("user_id").notNull(),
	kind: certificateKind().notNull(),
	key: text().notNull(),
	code: varchar({ length: 12 }).notNull(),
	goalId: uuid("goal_id"),
	courseId: uuid("course_id"),
	language: varchar({ length: 10 }).notNull(),
	targetLanguage: varchar("target_language", { length: 10 }),
	level: varchar({ length: 2 }),
	title: text(),
	details: jsonb().default({}).notNull(),
	completedOn: date("completed_on").notNull(),
	shownAt: timestamp("shown_at", { precision: 3 }),
	createdAt: timestamp("created_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	courseLevel: courseLevel("course_level"),
	issuedAt: timestamp("issued_at", { precision: 3 }),
}, (table) => [
	foreignKey({
		columns: [table.courseId],
		foreignColumns: [courses.id],
		name: "certificates_course_id_fkey"
	}).onUpdate("cascade").onDelete("set null"),
	foreignKey({
		columns: [table.goalId],
		foreignColumns: [goals.id],
		name: "certificates_goal_id_fkey"
	}).onUpdate("cascade").onDelete("set null"),
	foreignKey({
		columns: [table.userId],
		foreignColumns: [users.id],
		name: "certificates_user_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	uniqueIndex("certificates_code_key").using("btree", table.code.asc().nullsLast()),
	index("certificates_course_id_idx").using("btree", table.courseId.asc().nullsLast()),
	index("certificates_goal_id_idx").using("btree", table.goalId.asc().nullsLast()),
	uniqueIndex("certificates_user_id_kind_key_key").using("btree", table.userId.asc().nullsLast(), table.kind.asc().nullsLast(), table.key.asc().nullsLast()),
]);

export const chapterLessons = pgTable("chapter_lessons", {
	chapterId: uuid("chapter_id").notNull(),
	lessonId: uuid("lesson_id").notNull(),
	position: integer().notNull(),
	createdAt: timestamp("created_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
}, (table) => [
	primaryKey({ columns: [table.chapterId, table.lessonId], name: "chapter_lessons_pkey"}),
	foreignKey({
		columns: [table.chapterId],
		foreignColumns: [libraryChapters.id],
		name: "chapter_lessons_chapter_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	foreignKey({
		columns: [table.lessonId],
		foreignColumns: [libraryLessons.id],
		name: "chapter_lessons_lesson_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	uniqueIndex("chapter_lessons_chapter_id_position_key").using("btree", table.chapterId.asc().nullsLast(), table.position.asc().nullsLast()),
	index("chapter_lessons_lesson_id_idx").using("btree", table.lessonId.asc().nullsLast()),
]);

export const chapterMindMaps = pgTable("chapter_mind_maps", {
	id: uuid().default(sql`uuidv7()`).primaryKey(),
	chapterId: uuid("chapter_id").notNull(),
	language: varchar({ length: 10 }).notNull(),
	status: generationStatus().default("pending").notNull(),
	runId: text("run_id"),
	structure: jsonb(),
	imageUrl: text("image_url"),
	imageWidth: integer("image_width"),
	imageHeight: integer("image_height"),
	thumbnailUrl: text("thumbnail_url"),
	model: text(),
	imageModel: text("image_model"),
	promptVersion: text("prompt_version"),
	generatedAt: timestamp("generated_at", { precision: 3 }),
	createdAt: timestamp("created_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	updatedAt: timestamp("updated_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	redrawOwedAt: timestamp("redraw_owed_at", { precision: 3 }),
	redrawAttempts: smallint("redraw_attempts").default(0).notNull(),
	imageCheckedAt: timestamp("image_checked_at", { precision: 3 }),
}, (table) => [
	foreignKey({
		columns: [table.chapterId],
		foreignColumns: [libraryChapters.id],
		name: "chapter_mind_maps_chapter_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	uniqueIndex("chapter_mind_maps_chapter_id_key").using("btree", table.chapterId.asc().nullsLast()),
]);

export const chapterSkills = pgTable("chapter_skills", {
	chapterId: uuid("chapter_id").notNull(),
	skillId: uuid("skill_id").notNull(),
	createdAt: timestamp("created_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
}, (table) => [
	primaryKey({ columns: [table.chapterId, table.skillId], name: "chapter_skills_pkey"}),
	foreignKey({
		columns: [table.chapterId],
		foreignColumns: [libraryChapters.id],
		name: "chapter_skills_chapter_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	foreignKey({
		columns: [table.skillId],
		foreignColumns: [skills.id],
		name: "chapter_skills_skill_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	index("chapter_skills_skill_id_idx").using("btree", table.skillId.asc().nullsLast()),
]);

export const chapterSources = pgTable("chapter_sources", {
	chapterId: uuid("chapter_id").notNull(),
	sourceId: uuid("source_id").notNull(),
	position: integer().notNull(),
	createdAt: timestamp("created_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
}, (table) => [
	primaryKey({ columns: [table.chapterId, table.sourceId], name: "chapter_sources_pkey"}),
	foreignKey({
		columns: [table.chapterId],
		foreignColumns: [libraryChapters.id],
		name: "chapter_sources_chapter_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	foreignKey({
		columns: [table.sourceId],
		foreignColumns: [sources.id],
		name: "chapter_sources_source_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	index("chapter_sources_source_id_idx").using("btree", table.sourceId.asc().nullsLast()),
]);

export const codeLanguageDemand = pgTable("code_language_demand", {
	language: text().primaryKey(),
	lessons: integer().notNull(),
});

export const codeRuns = pgTable("code_runs", {
	id: uuid().primaryKey(),
	userId: uuid("user_id").notNull(),
	requestId: uuid("request_id").notNull(),
	language: text().notNull(),
	sandboxName: text("sandbox_name").notNull(),
	stop: codeRunStop(),
	output: text(),
	errorOutput: text("error_output"),
	startedAt: timestamp("started_at", { precision: 3 }).notNull(),
	finishedAt: timestamp("finished_at", { precision: 3 }),
	input: text().array().default(sql`ARRAY[]`),
}, (table) => [
	foreignKey({
		columns: [table.userId],
		foreignColumns: [users.id],
		name: "code_runs_user_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	uniqueIndex("code_runs_user_id_request_id_key").using("btree", table.userId.asc().nullsLast(), table.requestId.asc().nullsLast()),
	index("code_runs_user_id_started_at_idx").using("btree", table.userId.asc().nullsLast(), table.startedAt.asc().nullsLast()),
]);

export const contentFixes = pgTable("content_fixes", {
	id: uuid().default(sql`uuidv7()`).primaryKey(),
	status: contentFixStatus().default("proposed").notNull(),
	unit: contentFixUnit().notNull(),
	unitId: uuid("unit_id").notNull(),
	reason: text().notNull(),
	changes: jsonb().notNull(),
	effects: jsonb().notNull(),
	feedbackId: uuid("feedback_id"),
	revertsId: uuid("reverts_id"),
	proposerId: uuid("proposer_id"),
	proposerClientId: text("proposer_client_id").notNull(),
	deciderId: uuid("decider_id"),
	decidedAt: timestamp("decided_at", { precision: 3 }),
	staleReason: text("stale_reason"),
	approvalChallenge: text("approval_challenge"),
	approvalExpiresAt: timestamp("approval_expires_at", { precision: 3 }),
	createdAt: timestamp("created_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	updatedAt: timestamp("updated_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	batchId: uuid("batch_id").notNull(),
	voiceOwedAt: timestamp("voice_owed_at", { precision: 3 }),
	media: jsonb().notNull(),
	mediaUnconfirmed: boolean("media_unconfirmed").default(false).notNull(),
	organizationId: uuid("organization_id"),
	requestKey: text("request_key"),
	requestKept: text("request_kept").array().default(sql`ARRAY[]`),
}, (table) => [
	foreignKey({
		columns: [table.deciderId],
		foreignColumns: [users.id],
		name: "content_fixes_decider_id_fkey"
	}).onUpdate("cascade").onDelete("set null"),
	foreignKey({
		columns: [table.feedbackId],
		foreignColumns: [feedback.id],
		name: "content_fixes_feedback_id_fkey"
	}).onUpdate("cascade").onDelete("set null"),
	foreignKey({
		columns: [table.proposerId],
		foreignColumns: [users.id],
		name: "content_fixes_proposer_id_fkey"
	}).onUpdate("cascade").onDelete("set null"),
	foreignKey({
		columns: [table.revertsId],
		foreignColumns: [table.id],
		name: "content_fixes_reverts_id_fkey"
	}).onUpdate("cascade").onDelete("set null"),
	index("content_fixes_batch_id_idx").using("btree", table.batchId.asc().nullsLast()),
	index("content_fixes_decider_id_idx").using("btree", table.deciderId.asc().nullsLast()),
	index("content_fixes_feedback_id_idx").using("btree", table.feedbackId.asc().nullsLast()),
	uniqueIndex("content_fixes_organization_id_request_key_key").using("btree", table.organizationId.asc().nullsLast(), table.requestKey.asc().nullsLast()),
	index("content_fixes_organization_id_status_created_at_idx").using("btree", table.organizationId.asc().nullsLast(), table.status.asc().nullsLast(), table.createdAt.asc().nullsLast()).where(sql`(organization_id IS NOT NULL)`),
	index("content_fixes_proposer_id_idx").using("btree", table.proposerId.asc().nullsLast()),
	index("content_fixes_reverts_id_idx").using("btree", table.revertsId.asc().nullsLast()),
	index("content_fixes_status_created_at_idx").using("btree", table.status.asc().nullsLast(), table.createdAt.asc().nullsLast()),
	index("content_fixes_unit_unit_id_idx").using("btree", table.unit.asc().nullsLast(), table.unitId.asc().nullsLast()),
]);

export const contentReviewFlags = pgTable("content_review_flags", {
	id: uuid().default(sql`uuidv7()`).primaryKey(),
	noticeId: uuid("notice_id").notNull(),
	lessonId: uuid("lesson_id"),
	itemId: uuid("item_id"),
	status: contentReviewStatus().default("open").notNull(),
	resolvedAt: timestamp("resolved_at", { precision: 3 }),
	createdAt: timestamp("created_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	updatedAt: timestamp("updated_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	rewriteFailedAt: timestamp("rewrite_failed_at", { precision: 3 }),
}, (table) => [
	foreignKey({
		columns: [table.itemId],
		foreignColumns: [items.id],
		name: "content_review_flags_item_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	foreignKey({
		columns: [table.lessonId],
		foreignColumns: [libraryLessons.id],
		name: "content_review_flags_lesson_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	foreignKey({
		columns: [table.noticeId],
		foreignColumns: [sourceChangeNotices.id],
		name: "content_review_flags_notice_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	index("content_review_flags_item_id_status_idx").using("btree", table.itemId.asc().nullsLast(), table.status.asc().nullsLast()),
	index("content_review_flags_lesson_id_status_idx").using("btree", table.lessonId.asc().nullsLast(), table.status.asc().nullsLast()),
	uniqueIndex("content_review_flags_notice_id_item_id_key").using("btree", table.noticeId.asc().nullsLast(), table.itemId.asc().nullsLast()),
	uniqueIndex("content_review_flags_notice_id_lesson_id_key").using("btree", table.noticeId.asc().nullsLast(), table.lessonId.asc().nullsLast()),
	index("content_review_flags_status_created_at_idx").using("btree", table.status.asc().nullsLast(), table.createdAt.asc().nullsLast()),
check("content_review_flags_one_target_check", sql`((lesson_id IS NULL) <> (item_id IS NULL))`),]);

export const conversationScenarios = pgTable("conversation_scenarios", {
	id: uuid().default(sql`uuidv7()`).primaryKey(),
	chapterId: uuid("chapter_id").notNull(),
	level: varchar({ length: 3 }).notNull(),
	content: jsonb().notNull(),
	model: text().notNull(),
	promptVersion: text("prompt_version").notNull(),
	runId: text("run_id").notNull(),
	generatedAt: timestamp("generated_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	createdAt: timestamp("created_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	targetRegion: varchar("target_region", { length: 2 }).default("").notNull(),
}, (table) => [
	foreignKey({
		columns: [table.chapterId],
		foreignColumns: [libraryChapters.id],
		name: "conversation_scenarios_chapter_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	uniqueIndex("conversation_scenarios_chapter_id_level_target_region_key").using("btree", table.chapterId.asc().nullsLast(), table.level.asc().nullsLast(), table.targetRegion.asc().nullsLast()),
]);

export const courseCategories = pgTable("course_categories", {
	category: varchar({ length: 50 }).notNull(),
	createdAt: timestamp("created_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	id: uuid().default(sql`uuidv7()`).primaryKey(),
	courseId: uuid("course_id").notNull(),
}, (table) => [
	foreignKey({
		columns: [table.courseId],
		foreignColumns: [courses.id],
		name: "course_categories_course_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	index("course_categories_category_idx").using("btree", table.category.asc().nullsLast()),
	uniqueIndex("course_categories_course_id_category_key").using("btree", table.courseId.asc().nullsLast(), table.category.asc().nullsLast()),
]);

export const courseChapters = pgTable("course_chapters", {
	courseId: uuid("course_id").notNull(),
	chapterId: uuid("chapter_id").notNull(),
	level: courseLevel().notNull(),
	position: integer().notNull(),
	createdAt: timestamp("created_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	area: text(),
}, (table) => [
	primaryKey({ columns: [table.courseId, table.chapterId], name: "course_chapters_pkey"}),
	foreignKey({
		columns: [table.chapterId],
		foreignColumns: [libraryChapters.id],
		name: "course_chapters_chapter_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	foreignKey({
		columns: [table.courseId],
		foreignColumns: [courses.id],
		name: "course_chapters_course_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	index("course_chapters_chapter_id_idx").using("btree", table.chapterId.asc().nullsLast()),
	uniqueIndex("course_chapters_course_id_level_position_key").using("btree", table.courseId.asc().nullsLast(), table.level.asc().nullsLast(), table.position.asc().nullsLast()),
]);

export const courseFamilies = pgTable("course_families", {
	id: uuid().default(sql`uuidv7()`).primaryKey(),
	createdAt: timestamp("created_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
});

export const courses = pgTable("courses", {
	isPublished: boolean("is_published").default(false).notNull(),
	language: varchar({ length: 10 }).notNull(),
	slug: text().notNull(),
	title: text().notNull(),
	description: text(),
	imageUrl: text("image_url"),
	createdAt: timestamp("created_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	updatedAt: timestamp("updated_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	normalizedTitle: text("normalized_title").notNull(),
	targetLanguage: varchar("target_language", { length: 10 }),
	id: uuid().default(sql`uuidv7()`).primaryKey(),
	organizationId: uuid("organization_id"),
	userId: uuid("user_id"),
	landingPage: jsonb("landing_page"),
	format: courseFormat().default("core").notNull(),
	familyId: uuid("family_id"),
	detailsGeneratedAt: timestamp("details_generated_at", { precision: 3 }),
	detailsModel: text("details_model"),
	detailsPromptVersion: text("details_prompt_version"),
	detailsRunId: text("details_run_id"),
	generatedAt: timestamp("generated_at", { precision: 3 }),
	iconGeneratedAt: timestamp("icon_generated_at", { precision: 3 }),
	iconModel: text("icon_model"),
	iconPromptVersion: text("icon_prompt_version"),
	iconRunId: text("icon_run_id"),
	model: text(),
	outlineRunId: text("outline_run_id"),
	outlineStatus: generationStatus("outline_status"),
	promptVersion: text("prompt_version"),
	runId: text("run_id"),
	visibility: libraryVisibility().default("public").notNull(),
	isPinned: boolean("is_pinned").default(false).notNull(),
	productId: uuid("product_id"),
	productReleaseId: uuid("product_release_id"),
	uncomparableNotesHash: text("uncomparable_notes_hash"),
	uncomparableReleaseId: uuid("uncomparable_release_id"),
	country: varchar({ length: 2 }),
	audience: contentAudience(),
	instrument: varchar({ length: 20 }),
	archivedAt: timestamp("archived_at", { precision: 3 }),
}, (table) => [
	foreignKey({
		columns: [table.familyId],
		foreignColumns: [courseFamilies.id],
		name: "courses_family_id_fkey"
	}).onUpdate("cascade").onDelete("set null"),
	foreignKey({
		columns: [table.organizationId],
		foreignColumns: [organizations.id],
		name: "courses_organization_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	foreignKey({
		columns: [table.productId],
		foreignColumns: [products.id],
		name: "courses_product_id_fkey"
	}).onUpdate("cascade").onDelete("set null"),
	foreignKey({
		columns: [table.productReleaseId],
		foreignColumns: [productReleases.id],
		name: "courses_product_release_id_fkey"
	}).onUpdate("cascade").onDelete("set null"),
	foreignKey({
		columns: [table.userId],
		foreignColumns: [users.id],
		name: "courses_user_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	index("courses_family_id_language_idx").using("btree", table.familyId.asc().nullsLast(), table.language.asc().nullsLast()),
	uniqueIndex("courses_instrument_language_key").using("btree", table.instrument.asc().nullsLast(), table.language.asc().nullsLast()),
	index("courses_is_published_language_created_at_id_idx").using("btree", table.isPublished.asc().nullsLast(), table.language.asc().nullsLast(), table.createdAt.asc().nullsLast(), table.id.asc().nullsLast()),
	index("courses_is_published_normalized_title_idx").using("btree", table.isPublished.asc().nullsLast(), table.normalizedTitle.asc().nullsLast()),
	index("courses_organization_id_is_published_created_at_idx").using("btree", table.organizationId.asc().nullsLast(), table.isPublished.asc().nullsLast(), table.createdAt.asc().nullsLast()),
	index("courses_organization_id_normalized_title_idx").using("btree", table.organizationId.asc().nullsLast(), table.normalizedTitle.asc().nullsLast()),
	uniqueIndex("courses_organization_id_slug_key").using("btree", table.organizationId.asc().nullsLast(), table.slug.asc().nullsLast()),
	index("courses_product_id_language_idx").using("btree", table.productId.asc().nullsLast(), table.language.asc().nullsLast()),
	index("courses_product_release_id_idx").using("btree", table.productReleaseId.asc().nullsLast()),
	index("courses_search_idx").using("gin", sql`library_search_vector((language)::text, ARRAY[title, normalized_title, description])`),
	index("courses_user_id_format_idx").using("btree", table.userId.asc().nullsLast(), table.format.asc().nullsLast()),
	uniqueIndex("courses_user_id_slug_key").using("btree", table.userId.asc().nullsLast(), table.slug.asc().nullsLast()),
check("courses_team_teaches_no_language", sql`((visibility = 'public'::"LibraryVisibility") OR (user_id IS NOT NULL) OR (target_language IS NULL))`),]);

export const dailyProgress = pgTable("daily_progress", {
	date: date().notNull(),
	correctAnswers: integer("correct_answers").default(0).notNull(),
	incorrectAnswers: integer("incorrect_answers").default(0).notNull(),
	brainPowerEarned: integer("brain_power_earned").default(0).notNull(),
	timeSpentSeconds: integer("time_spent_seconds").default(0).notNull(),
	energyAtEnd: doublePrecision("energy_at_end").default(0).notNull(),
	dayOfWeek: smallint("day_of_week").notNull(),
	id: uuid().default(sql`uuidv7()`).primaryKey(),
	userId: uuid("user_id").notNull(),
	lessonsCompleted: integer("lessons_completed").default(0).notNull(),
}, (table) => [
	foreignKey({
		columns: [table.userId],
		foreignColumns: [users.id],
		name: "daily_progress_user_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	index("daily_progress_date_idx").using("btree", table.date.asc().nullsLast()),
	uniqueIndex("daily_progress_user_id_date_key").using("btree", table.userId.asc().nullsLast(), table.date.asc().nullsLast()),
	index("daily_progress_user_id_day_of_week_idx").using("btree", table.userId.asc().nullsLast(), table.dayOfWeek.asc().nullsLast()),
]);

export const dataTables = pgTable("data_tables", {
	id: uuid().default(sql`uuidv7()`).primaryKey(),
	requestKey: text("request_key").notNull(),
	publisher: text().notNull(),
	publication: text().notNull(),
	title: text(),
	measure: text().notNull(),
	population: text(),
	geography: text(),
	period: text().notNull(),
	unit: text(),
	language: varchar({ length: 10 }).notNull(),
	url: text(),
	sourceId: uuid("source_id"),
	sourceHash: text("source_hash"),
	cells: jsonb(),
	observations: jsonb(),
	checkedAt: timestamp("checked_at", { precision: 3 }).notNull(),
	createdAt: timestamp("created_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	updatedAt: timestamp("updated_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
}, (table) => [
	foreignKey({
		columns: [table.sourceId],
		foreignColumns: [sources.id],
		name: "data_tables_source_id_fkey"
	}).onUpdate("cascade").onDelete("set null"),
	uniqueIndex("data_tables_request_key_key").using("btree", table.requestKey.asc().nullsLast()),
	index("data_tables_source_id_idx").using("btree", table.sourceId.asc().nullsLast()),
]);

export const deviceCodes = pgTable("device_codes", {
	id: uuid().default(sql`uuidv7()`).primaryKey(),
	deviceCode: text("device_code").notNull(),
	userCode: text("user_code").notNull(),
	userId: text("user_id"),
	expiresAt: timestamp("expires_at", { precision: 3 }).notNull(),
	status: text().notNull(),
	lastPolledAt: timestamp("last_polled_at", { precision: 3 }),
	pollingInterval: integer("polling_interval"),
	clientId: text("client_id"),
	scope: text(),
	oauthClientId: text("oauth_client_id"),
	resources: text().array(),
}, (table) => [
	uniqueIndex("device_codes_device_code_key").using("btree", table.deviceCode.asc().nullsLast()),
	uniqueIndex("device_codes_user_code_key").using("btree", table.userCode.asc().nullsLast()),
]);

export const evaluationRuns = pgTable("evaluation_runs", {
	id: uuid().default(sql`uuidv7()`).primaryKey(),
	task: text().notNull(),
	model: text().notNull(),
	requestedModel: text("requested_model").notNull(),
	promptVersion: text("prompt_version").notNull(),
	userId: uuid("user_id"),
	goalId: uuid("goal_id"),
	contentScope: varchar("content_scope", { length: 10 }).notNull(),
	traceId: text("trace_id"),
	input: jsonb(),
	inputHash: text("input_hash").notNull(),
	answers: jsonb().notNull(),
	latencyMs: integer("latency_ms").notNull(),
	runId: text("run_id").notNull(),
	createdAt: timestamp("created_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
}, (table) => [
	foreignKey({
		columns: [table.goalId],
		foreignColumns: [goals.id],
		name: "evaluation_runs_goal_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	foreignKey({
		columns: [table.userId],
		foreignColumns: [users.id],
		name: "evaluation_runs_user_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	index("evaluation_runs_created_at_idx").using("btree", table.createdAt.asc().nullsLast()),
	index("evaluation_runs_goal_id_idx").using("btree", table.goalId.asc().nullsLast()),
	index("evaluation_runs_task_created_at_idx").using("btree", table.task.asc().nullsLast(), table.createdAt.asc().nullsLast()),
	index("evaluation_runs_user_id_idx").using("btree", table.userId.asc().nullsLast()),
]);

export const examBlueprintWords = pgTable("exam_blueprint_words", {
	id: uuid().default(sql`uuidv7()`).primaryKey(),
	examBlueprintId: uuid("exam_blueprint_id").notNull(),
	language: varchar({ length: 10 }).notNull(),
	registered: boolean().default(true).notNull(),
	wordingDue: boolean("wording_due").default(false).notNull(),
	wordingOwner: uuid("wording_owner"),
	wordingFailedAt: timestamp("wording_failed_at", { precision: 3 }),
	wordingInput: text("wording_input"),
	wordedAt: timestamp("worded_at", { precision: 3 }),
	words: jsonb().default({}).notNull(),
	createdAt: timestamp("created_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	updatedAt: timestamp("updated_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
}, (table) => [
	foreignKey({
		columns: [table.examBlueprintId],
		foreignColumns: [examBlueprints.id],
		name: "exam_blueprint_words_exam_blueprint_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	uniqueIndex("exam_blueprint_words_exam_blueprint_id_language_key").using("btree", table.examBlueprintId.asc().nullsLast(), table.language.asc().nullsLast()),
]);

export const examBlueprints = pgTable("exam_blueprints", {
	id: uuid().default(sql`uuidv7()`).primaryKey(),
	language: varchar({ length: 10 }).notNull(),
	identityKey: text("identity_key").notNull(),
	name: text().notNull(),
	country: varchar({ length: 2 }).notNull(),
	board: text(),
	role: text(),
	visibility: libraryVisibility().default("public").notNull(),
	ownerId: uuid("owner_id"),
	structure: jsonb().notNull(),
	edition: jsonb(),
	topicFrequency: jsonb("topic_frequency"),
	sourceId: uuid("source_id"),
	validUntil: timestamp("valid_until", { precision: 3 }),
	nextCheckAt: timestamp("next_check_at", { precision: 3 }),
	registrationEndsAt: timestamp("registration_ends_at", { precision: 3 }),
	examDate: timestamp("exam_date", { precision: 3 }),
	model: text().notNull(),
	promptVersion: text("prompt_version").notNull(),
	runId: text("run_id").notNull(),
	generatedAt: timestamp("generated_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	createdAt: timestamp("created_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	updatedAt: timestamp("updated_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
}, (table) => [
	foreignKey({
		columns: [table.ownerId],
		foreignColumns: [users.id],
		name: "exam_blueprints_owner_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	foreignKey({
		columns: [table.sourceId],
		foreignColumns: [sources.id],
		name: "exam_blueprints_source_id_fkey"
	}).onUpdate("cascade").onDelete("set null"),
	uniqueIndex("exam_blueprints_language_identity_key_key").using("btree", table.language.asc().nullsLast(), table.identityKey.asc().nullsLast()),
	index("exam_blueprints_next_check_at_idx").using("btree", table.nextCheckAt.asc().nullsLast()),
	index("exam_blueprints_owner_id_idx").using("btree", table.ownerId.asc().nullsLast()),
	index("exam_blueprints_search_idx").using("gin", sql`library_search_vector((language)::text, ARRAY[name, board, role, replace(identity_key, '-'::text, ' '::text)])`).where(sql`(visibility = 'public'::"LibraryVisibility")`),
	index("exam_blueprints_source_id_idx").using("btree", table.sourceId.asc().nullsLast()),
]);

export const examCourseWeights = pgTable("exam_course_weights", {
	id: uuid().default(sql`uuidv7()`).primaryKey(),
	examBlueprintId: uuid("exam_blueprint_id").notNull(),
	targetKey: text("target_key").notNull(),
	year: smallint().notNull(),
	status: courseWeightsStatus().notNull(),
	subjects: jsonb().default([]).notNull(),
	edition: text(),
	sourceUrl: text("source_url"),
	sourceTitle: text("source_title"),
	model: text().notNull(),
	promptVersion: text("prompt_version").notNull(),
	runId: text("run_id").notNull(),
	createdAt: timestamp("created_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	updatedAt: timestamp("updated_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
}, (table) => [
	foreignKey({
		columns: [table.examBlueprintId],
		foreignColumns: [examBlueprints.id],
		name: "exam_course_weights_exam_blueprint_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	uniqueIndex("exam_course_weights_exam_blueprint_id_target_key_year_key").using("btree", table.examBlueprintId.asc().nullsLast(), table.targetKey.asc().nullsLast(), table.year.asc().nullsLast()),
]);

export const examResults = pgTable("exam_results", {
	id: uuid().default(sql`uuidv7()`).primaryKey(),
	userId: uuid("user_id").notNull(),
	goalId: uuid("goal_id"),
	examBlueprintId: uuid("exam_blueprint_id"),
	examName: text("exam_name").notNull(),
	examDate: date("exam_date"),
	score: doublePrecision(),
	scale: text(),
	maxScore: doublePrecision("max_score"),
	passed: boolean(),
	estimateLow: doublePrecision("estimate_low"),
	estimateHigh: doublePrecision("estimate_high"),
	mocksTaken: smallint("mocks_taken").default(0).notNull(),
	reportedAt: timestamp("reported_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	createdAt: timestamp("created_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	updatedAt: timestamp("updated_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
}, (table) => [
	foreignKey({
		columns: [table.examBlueprintId],
		foreignColumns: [examBlueprints.id],
		name: "exam_results_exam_blueprint_id_fkey"
	}).onUpdate("cascade").onDelete("set null"),
	foreignKey({
		columns: [table.goalId],
		foreignColumns: [goals.id],
		name: "exam_results_goal_id_fkey"
	}).onUpdate("cascade").onDelete("set null"),
	foreignKey({
		columns: [table.userId],
		foreignColumns: [users.id],
		name: "exam_results_user_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	index("exam_results_exam_blueprint_id_reported_at_idx").using("btree", table.examBlueprintId.asc().nullsLast(), table.reportedAt.asc().nullsLast()),
	uniqueIndex("exam_results_goal_id_key").using("btree", table.goalId.asc().nullsLast()),
	index("exam_results_user_id_idx").using("btree", table.userId.asc().nullsLast()),
]);

export const feedback = pgTable("feedback", {
	id: uuid().default(sql`uuidv7()`).primaryKey(),
	userId: uuid("user_id"),
	email: text(),
	message: text().notNull(),
	context: jsonb().default({}).notNull(),
	status: feedbackStatus().default("new").notNull(),
	createdAt: timestamp("created_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	updatedAt: timestamp("updated_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
}, (table) => [
	foreignKey({
		columns: [table.userId],
		foreignColumns: [users.id],
		name: "feedback_user_id_fkey"
	}).onUpdate("cascade").onDelete("set null"),
	index("feedback_status_created_at_idx").using("btree", table.status.asc().nullsLast(), table.createdAt.asc().nullsLast()),
	index("feedback_user_id_idx").using("btree", table.userId.asc().nullsLast()),
]);

export const followUps = pgTable("follow_ups", {
	id: uuid().default(sql`uuidv7()`).primaryKey(),
	userId: uuid("user_id").notNull(),
	kind: followUpKind().notNull(),
	key: text().notNull(),
	input: jsonb().notNull(),
	revision: integer().default(0).notNull(),
	requestedAt: timestamp("requested_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	failedAt: timestamp("failed_at", { precision: 3 }),
}, (table) => [
	foreignKey({
		columns: [table.userId],
		foreignColumns: [users.id],
		name: "follow_ups_user_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	index("follow_ups_requested_at_idx").using("btree", table.requestedAt.asc().nullsLast()),
	uniqueIndex("follow_ups_user_id_kind_key_key").using("btree", table.userId.asc().nullsLast(), table.kind.asc().nullsLast(), table.key.asc().nullsLast()),
]);

export const goalSources = pgTable("goal_sources", {
	goalId: uuid("goal_id").notNull(),
	sourceId: uuid("source_id").notNull(),
	origin: learnerSourceOrigin().notNull(),
	answeredAt: timestamp("answered_at", { precision: 3 }),
	createdAt: timestamp("created_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
}, (table) => [
	primaryKey({ columns: [table.goalId, table.sourceId], name: "goal_sources_pkey"}),
	foreignKey({
		columns: [table.goalId],
		foreignColumns: [goals.id],
		name: "goal_sources_goal_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	foreignKey({
		columns: [table.sourceId],
		foreignColumns: [sources.id],
		name: "goal_sources_source_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	index("goal_sources_source_id_idx").using("btree", table.sourceId.asc().nullsLast()),
]);

export const goalUnderstandings = pgTable("goal_understandings", {
	id: uuid().default(sql`uuidv7()`).primaryKey(),
	language: varchar({ length: 10 }).notNull(),
	normalizedPrompt: text("normalized_prompt").notNull(),
	result: jsonb().notNull(),
	model: text(),
	promptVersion: text("prompt_version"),
	runId: text("run_id"),
	generatedAt: timestamp("generated_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	createdAt: timestamp("created_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	updatedAt: timestamp("updated_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	userId: uuid("user_id").notNull(),
}, (table) => [
	foreignKey({
		columns: [table.userId],
		foreignColumns: [users.id],
		name: "goal_understandings_user_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	uniqueIndex("goal_understandings_user_id_language_normalized_prompt_key").using("btree", table.userId.asc().nullsLast(), table.language.asc().nullsLast(), table.normalizedPrompt.asc().nullsLast()),
]);

export const goals = pgTable("goals", {
	id: uuid().default(sql`uuidv7()`).primaryKey(),
	userId: uuid("user_id").notNull(),
	kind: goalKind().notNull(),
	status: goalStatus().default("active").notNull(),
	prompt: text().notNull(),
	title: text().notNull(),
	details: jsonb().default({}).notNull(),
	language: varchar({ length: 10 }).notNull(),
	targetLanguage: varchar("target_language", { length: 10 }),
	targetDate: date("target_date"),
	timezone: text(),
	examBlueprintId: uuid("exam_blueprint_id"),
	primaryCourseId: uuid("primary_course_id"),
	generationRunId: text("generation_run_id"),
	researchRunId: text("research_run_id"),
	researchUploadReason: researchUploadReason("research_upload_reason"),
	createdAt: timestamp("created_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	updatedAt: timestamp("updated_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	replacesGoalId: uuid("replaces_goal_id"),
	productCheckedAt: timestamp("product_checked_at", { precision: 3 }),
	productId: uuid("product_id"),
	productReleaseId: uuid("product_release_id"),
	openingLessonId: uuid("opening_lesson_id"),
	planRevealedAt: timestamp("plan_revealed_at", { precision: 3 }),
	openingSkill: jsonb("opening_skill"),
	curriculumQuestions: text("curriculum_questions").array().default(sql`ARRAY[]`),
	displayName: text("display_name").notNull(),
	targetRegion: varchar("target_region", { length: 2 }),
	contentCountry: varchar("content_country", { length: 2 }),
	requestedMock: jsonb("requested_mock"),
	sourceCourseId: uuid("source_course_id"),
	onboardingDraftId: uuid("onboarding_draft_id"),
	onboardingPlace: smallint("onboarding_place"),
	livingPlanWindow: jsonb("living_plan_window"),
	audience: contentAudience(),
	audienceBuildStartedAt: timestamp("audience_build_started_at", { precision: 3 }),
	audienceChoice: goalAudienceChoice("audience_choice"),
	audienceClaimId: text("audience_claim_id"),
	audienceEvidenceHash: text("audience_evidence_hash"),
	audienceJudgedPractitioner: boolean("audience_judged_practitioner"),
	subjectIsDiscipline: boolean("subject_is_discipline").notNull(),
	sourcePlanId: uuid("source_plan_id"),
	openingStartedAt: timestamp("opening_started_at", { precision: 3 }),
	questionsLaterAt: timestamp("questions_later_at", { precision: 3 }),
	brandOpeningId: uuid("brand_opening_id"),
	brandProblemId: uuid("brand_problem_id"),
	organizationId: uuid("organization_id"),
}, (table) => [
	foreignKey({
		columns: [table.brandOpeningId],
		foreignColumns: [brandOpenings.id],
		name: "goals_brand_opening_id_fkey"
	}).onUpdate("cascade").onDelete("set null"),
	foreignKey({
		columns: [table.brandProblemId],
		foreignColumns: [brandProblems.id],
		name: "goals_brand_problem_id_fkey"
	}).onUpdate("cascade").onDelete("set null"),
	foreignKey({
		columns: [table.examBlueprintId],
		foreignColumns: [examBlueprints.id],
		name: "goals_exam_blueprint_id_fkey"
	}).onUpdate("cascade").onDelete("set null"),
	foreignKey({
		columns: [table.onboardingDraftId],
		foreignColumns: [onboardingDrafts.id],
		name: "goals_onboarding_draft_id_fkey"
	}).onUpdate("cascade").onDelete("set null"),
	foreignKey({
		columns: [table.openingLessonId],
		foreignColumns: [libraryLessons.id],
		name: "goals_opening_lesson_id_fkey"
	}).onUpdate("cascade").onDelete("set null"),
	foreignKey({
		columns: [table.organizationId],
		foreignColumns: [organizations.id],
		name: "goals_organization_id_fkey"
	}).onUpdate("cascade").onDelete("set null"),
	foreignKey({
		columns: [table.primaryCourseId],
		foreignColumns: [courses.id],
		name: "goals_primary_course_id_fkey"
	}).onUpdate("cascade").onDelete("set null"),
	foreignKey({
		columns: [table.productId],
		foreignColumns: [products.id],
		name: "goals_product_id_fkey"
	}).onUpdate("cascade").onDelete("set null"),
	foreignKey({
		columns: [table.productReleaseId],
		foreignColumns: [productReleases.id],
		name: "goals_product_release_id_fkey"
	}).onUpdate("cascade").onDelete("set null"),
	foreignKey({
		columns: [table.replacesGoalId],
		foreignColumns: [table.id],
		name: "goals_replaces_goal_id_fkey"
	}).onUpdate("cascade").onDelete("set null"),
	foreignKey({
		columns: [table.sourceCourseId],
		foreignColumns: [courses.id],
		name: "goals_source_course_id_fkey"
	}).onUpdate("cascade").onDelete("set null"),
	foreignKey({
		columns: [table.userId],
		foreignColumns: [users.id],
		name: "goals_user_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	index("goals_brand_opening_id_idx").using("btree", table.brandOpeningId.asc().nullsLast()).where(sql`(brand_opening_id IS NOT NULL)`),
	index("goals_brand_problem_id_idx").using("btree", table.brandProblemId.asc().nullsLast()).where(sql`(brand_problem_id IS NOT NULL)`),
	index("goals_exam_blueprint_id_idx").using("btree", table.examBlueprintId.asc().nullsLast()),
	index("goals_onboarding_draft_id_onboarding_place_idx").using("btree", table.onboardingDraftId.asc().nullsLast(), table.onboardingPlace.asc().nullsLast()),
	index("goals_opening_lesson_id_idx").using("btree", table.openingLessonId.asc().nullsLast()),
	index("goals_organization_id_created_at_idx").using("btree", table.organizationId.asc().nullsLast(), table.createdAt.asc().nullsLast()).where(sql`(organization_id IS NOT NULL)`),
	index("goals_primary_course_id_idx").using("btree", table.primaryCourseId.asc().nullsLast()),
	index("goals_product_id_idx").using("btree", table.productId.asc().nullsLast()),
	index("goals_product_release_id_idx").using("btree", table.productReleaseId.asc().nullsLast()),
	uniqueIndex("goals_replaces_goal_id_key").using("btree", table.replacesGoalId.asc().nullsLast()),
	index("goals_source_course_id_idx").using("btree", table.sourceCourseId.asc().nullsLast()),
	index("goals_user_id_status_idx").using("btree", table.userId.asc().nullsLast(), table.status.asc().nullsLast()),
]);

export const guestSpendDays = pgTable("guest_spend_days", {
	day: date().primaryKey(),
	spentMicros: integer("spent_micros").default(0).notNull(),
});

export const instrumentWaitlistEntries = pgTable("instrument_waitlist_entries", {
	id: uuid().default(sql`uuidv7()`).primaryKey(),
	userId: uuid("user_id").notNull(),
	instrument: text().notNull(),
	normalizedInstrument: text("normalized_instrument").notNull(),
	language: varchar({ length: 10 }).notNull(),
	createdAt: timestamp("created_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
}, (table) => [
	foreignKey({
		columns: [table.userId],
		foreignColumns: [users.id],
		name: "instrument_waitlist_entries_user_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	index("instrument_waitlist_entries_normalized_instrument_idx").using("btree", table.normalizedInstrument.asc().nullsLast()),
	uniqueIndex("instrument_waitlist_entries_user_id_normalized_instrument_key").using("btree", table.userId.asc().nullsLast(), table.normalizedInstrument.asc().nullsLast()),
]);

export const invitations = pgTable("invitations", {
	email: text().notNull(),
	role: text(),
	status: text().default("pending").notNull(),
	expiresAt: timestamp("expires_at", { precision: 3 }).notNull(),
	createdAt: timestamp("created_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	id: uuid().default(sql`uuidv7()`).primaryKey(),
	organizationId: uuid("organization_id").notNull(),
	inviterId: uuid("inviter_id").notNull(),
}, (table) => [
	foreignKey({
		columns: [table.inviterId],
		foreignColumns: [users.id],
		name: "invitations_inviter_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	foreignKey({
		columns: [table.organizationId],
		foreignColumns: [organizations.id],
		name: "invitations_organization_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	index("invitations_email_idx").using("btree", table.email.asc().nullsLast()),
	index("invitations_organization_id_idx").using("btree", table.organizationId.asc().nullsLast()),
]);

export const itemSets = pgTable("item_sets", {
	id: uuid().default(sql`uuidv7()`).primaryKey(),
	language: varchar({ length: 10 }).notNull(),
	kind: itemSetKind().notNull(),
	content: jsonb().notNull(),
	examBlueprintId: uuid("exam_blueprint_id"),
	mediaAssetId: uuid("media_asset_id"),
	model: text().notNull(),
	promptVersion: text("prompt_version").notNull(),
	runId: text("run_id").notNull(),
	generatedAt: timestamp("generated_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	createdAt: timestamp("created_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	updatedAt: timestamp("updated_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	mockOnly: boolean("mock_only").default(false).notNull(),
}, (table) => [
	foreignKey({
		columns: [table.examBlueprintId],
		foreignColumns: [examBlueprints.id],
		name: "item_sets_exam_blueprint_id_fkey"
	}).onUpdate("cascade").onDelete("set null"),
	foreignKey({
		columns: [table.mediaAssetId],
		foreignColumns: [mediaAssets.id],
		name: "item_sets_media_asset_id_fkey"
	}).onUpdate("cascade").onDelete("set null"),
	index("item_sets_exam_blueprint_id_idx").using("btree", table.examBlueprintId.asc().nullsLast()),
	index("item_sets_media_asset_id_idx").using("btree", table.mediaAssetId.asc().nullsLast()),
]);

export const items = pgTable("items", {
	id: uuid().default(sql`uuidv7()`).primaryKey(),
	skillId: uuid("skill_id").notNull(),
	language: varchar({ length: 10 }).notNull(),
	format: itemFormat().notNull(),
	field: text(),
	content: jsonb().notNull(),
	difficulty: doublePrecision(),
	discrimination: doublePrecision(),
	examBlueprintId: uuid("exam_blueprint_id"),
	sourceId: uuid("source_id"),
	sourceCitation: text("source_citation"),
	mediaAssetId: uuid("media_asset_id"),
	model: text().notNull(),
	promptVersion: text("prompt_version").notNull(),
	runId: text("run_id").notNull(),
	generatedAt: timestamp("generated_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	createdAt: timestamp("created_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	updatedAt: timestamp("updated_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	setId: uuid("set_id"),
	setPosition: integer("set_position"),
	retiredAt: timestamp("retired_at", { precision: 3 }),
	sourceHash: text("source_hash"),
	mockOnly: boolean("mock_only").default(false).notNull(),
	organizationId: uuid("organization_id"),
	teamOnly: boolean("team_only").default(false).notNull(),
	originId: uuid("origin_id"),
}, (table) => [
	foreignKey({
		columns: [table.examBlueprintId],
		foreignColumns: [examBlueprints.id],
		name: "items_exam_blueprint_id_fkey"
	}).onUpdate("cascade").onDelete("set null"),
	foreignKey({
		columns: [table.mediaAssetId],
		foreignColumns: [mediaAssets.id],
		name: "items_media_asset_id_fkey"
	}).onUpdate("cascade").onDelete("set null"),
	foreignKey({
		columns: [table.organizationId],
		foreignColumns: [organizations.id],
		name: "items_organization_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	foreignKey({
		columns: [table.setId],
		foreignColumns: [itemSets.id],
		name: "items_set_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	foreignKey({
		columns: [table.skillId],
		foreignColumns: [skills.id],
		name: "items_skill_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	foreignKey({
		columns: [table.sourceId],
		foreignColumns: [sources.id],
		name: "items_source_id_fkey"
	}).onUpdate("cascade").onDelete("set null"),
	index("items_exam_blueprint_id_idx").using("btree", table.examBlueprintId.asc().nullsLast()),
	index("items_media_asset_id_idx").using("btree", table.mediaAssetId.asc().nullsLast()),
	index("items_organization_id_idx").using("btree", table.organizationId.asc().nullsLast()).where(sql`(organization_id IS NOT NULL)`),
	index("items_set_id_idx").using("btree", table.setId.asc().nullsLast()),
	index("items_skill_id_format_idx").using("btree", table.skillId.asc().nullsLast(), table.format.asc().nullsLast()),
	index("items_source_id_idx").using("btree", table.sourceId.asc().nullsLast()),
]);

export const languageConversations = pgTable("language_conversations", {
	id: uuid().default(sql`uuidv7()`).primaryKey(),
	userId: uuid("user_id").notNull(),
	goalId: uuid("goal_id"),
	chapterId: uuid("chapter_id"),
	studyBlockId: uuid("study_block_id"),
	kind: languageConversationKind().notNull(),
	status: languageConversationStatus().default("ready").notNull(),
	language: varchar({ length: 10 }).notNull(),
	targetLanguage: varchar("target_language", { length: 10 }).notNull(),
	level: varchar({ length: 3 }).notNull(),
	minutes: smallint().notNull(),
	scenario: jsonb().notNull(),
	titleSnapshot: text("title_snapshot").notNull(),
	liveModel: text("live_model"),
	objectivesMet: text("objectives_met").array().default(sql`ARRAY[]`),
	spokenSeconds: integer("spoken_seconds").default(0).notNull(),
	feedback: jsonb(),
	model: text(),
	promptVersion: text("prompt_version"),
	runId: text("run_id"),
	generatedAt: timestamp("generated_at", { precision: 3 }),
	startedAt: timestamp("started_at", { precision: 3 }),
	endedAt: timestamp("ended_at", { precision: 3 }),
	createdAt: timestamp("created_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	updatedAt: timestamp("updated_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	sectionId: uuid("section_id"),
	reviewRunId: text("review_run_id"),
	checkedTurns: smallint("checked_turns").default(0).notNull(),
	objectiveChecks: smallint("objective_checks").default(0).notNull(),
	memoryFactId: uuid("memory_fact_id"),
	checkedConnectionId: uuid("checked_connection_id"),
	targetRegion: varchar("target_region", { length: 2 }),
	spoke: boolean().default(false).notNull(),
	unitEvidence: boolean("unit_evidence").default(false).notNull(),
}, (table) => [
	foreignKey({
		columns: [table.chapterId],
		foreignColumns: [libraryChapters.id],
		name: "language_conversations_chapter_id_fkey"
	}).onUpdate("cascade").onDelete("set null"),
	foreignKey({
		columns: [table.goalId],
		foreignColumns: [goals.id],
		name: "language_conversations_goal_id_fkey"
	}).onUpdate("cascade").onDelete("set null"),
	foreignKey({
		columns: [table.memoryFactId],
		foreignColumns: [memoryFacts.id],
		name: "language_conversations_memory_fact_id_fkey"
	}).onUpdate("cascade").onDelete("set null"),
	foreignKey({
		columns: [table.studyBlockId],
		foreignColumns: [studySessionBlocks.id],
		name: "language_conversations_study_block_id_fkey"
	}).onUpdate("cascade").onDelete("set null"),
	foreignKey({
		columns: [table.userId],
		foreignColumns: [users.id],
		name: "language_conversations_user_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	index("language_conversations_chapter_id_idx").using("btree", table.chapterId.asc().nullsLast()),
	index("language_conversations_goal_id_idx").using("btree", table.goalId.asc().nullsLast()),
	index("language_conversations_memory_fact_id_idx").using("btree", table.memoryFactId.asc().nullsLast()),
	index("language_conversations_section_id_idx").using("btree", table.sectionId.asc().nullsLast()),
	uniqueIndex("language_conversations_study_block_id_key").using("btree", table.studyBlockId.asc().nullsLast()),
	index("language_conversations_user_id_created_at_idx").using("btree", table.userId.asc().nullsLast(), table.createdAt.asc().nullsLast()),
]);

export const languageLevelTests = pgTable("language_level_tests", {
	id: uuid().default(sql`uuidv7()`).primaryKey(),
	language: varchar({ length: 10 }).notNull(),
	targetLanguage: varchar("target_language", { length: 10 }).notNull(),
	content: jsonb().notNull(),
	model: text().notNull(),
	promptVersion: text("prompt_version").notNull(),
	runId: text("run_id").notNull(),
	generatedAt: timestamp("generated_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	createdAt: timestamp("created_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	checkedAt: timestamp("checked_at", { precision: 3 }),
	audioFailures: integer("audio_failures").default(0).notNull(),
	audioOwedAt: timestamp("audio_owed_at", { precision: 3 }),
}, (table) => [
	uniqueIndex("language_level_tests_language_target_language_key").using("btree", table.language.asc().nullsLast(), table.targetLanguage.asc().nullsLast()),
]);

export const languageSkillGraphs = pgTable("language_skill_graphs", {
	id: uuid().default(sql`uuidv7()`).primaryKey(),
	promptKey: text("prompt_key").notNull(),
	graph: jsonb().notNull(),
	primaryCourseId: uuid("primary_course_id"),
	model: text().notNull(),
	promptVersion: text("prompt_version").notNull(),
	runId: text("run_id").notNull(),
	generatedAt: timestamp("generated_at", { precision: 3 }).notNull(),
	createdAt: timestamp("created_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
}, (table) => [
	foreignKey({
		columns: [table.primaryCourseId],
		foreignColumns: [courses.id],
		name: "language_skill_graphs_primary_course_id_fkey"
	}).onUpdate("cascade").onDelete("set null"),
	index("language_skill_graphs_primary_course_id_idx").using("btree", table.primaryCourseId.asc().nullsLast()),
	uniqueIndex("language_skill_graphs_prompt_key_key").using("btree", table.promptKey.asc().nullsLast()),
]);

export const languageSkillLevels = pgTable("language_skill_levels", {
	id: uuid().default(sql`uuidv7()`).primaryKey(),
	userId: uuid("user_id").notNull(),
	language: varchar({ length: 10 }).notNull(),
	skill: languageSkill().notNull(),
	score: doublePrecision().notNull(),
	startScore: doublePrecision("start_score").notNull(),
	windowCorrect: integer("window_correct").default(0).notNull(),
	windowTotal: integer("window_total").default(0).notNull(),
	windowCeiling: doublePrecision("window_ceiling"),
	createdAt: timestamp("created_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	updatedAt: timestamp("updated_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	raisedAt: timestamp("raised_at", { precision: 3 }),
	livingPlanWindow: jsonb("living_plan_window"),
}, (table) => [
	foreignKey({
		columns: [table.userId],
		foreignColumns: [users.id],
		name: "language_skill_levels_user_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	uniqueIndex("language_skill_levels_user_id_language_skill_key").using("btree", table.userId.asc().nullsLast(), table.language.asc().nullsLast(), table.skill.asc().nullsLast()),
]);

export const learnerCallScenarios = pgTable("learner_call_scenarios", {
	id: uuid().default(sql`uuidv7()`).primaryKey(),
	userId: uuid("user_id").notNull(),
	goalId: uuid("goal_id").notNull(),
	scenarioId: uuid("scenario_id").notNull(),
	situation: text().notNull(),
	level: varchar({ length: 3 }).notNull(),
	targetRegion: varchar("target_region", { length: 2 }),
	content: jsonb(),
	model: text(),
	promptVersion: text("prompt_version"),
	runId: text("run_id"),
	generatedAt: timestamp("generated_at", { precision: 3 }),
	createdAt: timestamp("created_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
}, (table) => [
	foreignKey({
		columns: [table.goalId],
		foreignColumns: [goals.id],
		name: "learner_call_scenarios_goal_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	foreignKey({
		columns: [table.userId],
		foreignColumns: [users.id],
		name: "learner_call_scenarios_user_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	index("learner_call_scenarios_goal_id_created_at_idx").using("btree", table.goalId.asc().nullsLast(), table.createdAt.asc().nullsLast()),
	uniqueIndex("learner_call_scenarios_user_id_goal_id_scenario_id_key").using("btree", table.userId.asc().nullsLast(), table.goalId.asc().nullsLast(), table.scenarioId.asc().nullsLast()),
]);

export const learnerConditions = pgTable("learner_conditions", {
	id: uuid().default(sql`uuidv7()`).primaryKey(),
	userId: uuid("user_id").notNull(),
	condition: learnerConditionKind().notNull(),
	note: text(),
	createdAt: timestamp("created_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
}, (table) => [
	foreignKey({
		columns: [table.userId],
		foreignColumns: [users.id],
		name: "learner_conditions_user_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	uniqueIndex("learner_conditions_user_id_condition_key").using("btree", table.userId.asc().nullsLast(), table.condition.asc().nullsLast()),
]);

export const learnerLanguages = pgTable("learner_languages", {
	id: uuid().default(sql`uuidv7()`).primaryKey(),
	userId: uuid("user_id").notNull(),
	language: text().notNull(),
	readingScript: readingScript("reading_script").notNull(),
	createdAt: timestamp("created_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	updatedAt: timestamp("updated_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
}, (table) => [
	foreignKey({
		columns: [table.userId],
		foreignColumns: [users.id],
		name: "learner_languages_user_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	uniqueIndex("learner_languages_user_id_language_key").using("btree", table.userId.asc().nullsLast(), table.language.asc().nullsLast()),
]);

export const learnerMindMaps = pgTable("learner_mind_maps", {
	id: uuid().default(sql`uuidv7()`).primaryKey(),
	userId: uuid("user_id").notNull(),
	clientKey: text("client_key").notNull(),
	inputHash: text("input_hash").notNull(),
	language: varchar({ length: 10 }).notNull(),
	words: text(),
	sourceIds: uuid("source_ids").array().default(sql`ARRAY[]`),
	status: learnerMindMapStatus().default("reading").notNull(),
	origin: learnerMindMapOrigin().default("made").notNull(),
	runId: text("run_id"),
	title: text(),
	nearMapIds: uuid("near_map_ids").array().default(sql`ARRAY[]`),
	mindMapId: uuid("mind_map_id"),
	createdAt: timestamp("created_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	updatedAt: timestamp("updated_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
}, (table) => [
	foreignKey({
		columns: [table.mindMapId],
		foreignColumns: [mindMaps.id],
		name: "learner_mind_maps_mind_map_id_fkey"
	}).onUpdate("cascade").onDelete("set null"),
	foreignKey({
		columns: [table.userId],
		foreignColumns: [users.id],
		name: "learner_mind_maps_user_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	index("learner_mind_maps_mind_map_id_idx").using("btree", table.mindMapId.asc().nullsLast()),
	uniqueIndex("learner_mind_maps_user_id_client_key_key").using("btree", table.userId.asc().nullsLast(), table.clientKey.asc().nullsLast()),
	index("learner_mind_maps_user_id_created_at_idx").using("btree", table.userId.asc().nullsLast(), table.createdAt.asc().nullsLast()),
]);

export const learnerSayings = pgTable("learner_sayings", {
	id: uuid().default(sql`uuidv7()`).primaryKey(),
	userId: uuid("user_id").notNull(),
	goalId: uuid("goal_id"),
	text: text().notNull(),
	source: sayingSource().notNull(),
	sourceRef: text("source_ref"),
	removedAt: timestamp("removed_at", { precision: 3 }),
	createdAt: timestamp("created_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	updatedAt: timestamp("updated_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
}, (table) => [
	foreignKey({
		columns: [table.goalId],
		foreignColumns: [goals.id],
		name: "learner_sayings_goal_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	foreignKey({
		columns: [table.userId],
		foreignColumns: [users.id],
		name: "learner_sayings_user_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	index("learner_sayings_goal_id_idx").using("btree", table.goalId.asc().nullsLast()),
	index("learner_sayings_user_id_removed_at_idx").using("btree", table.userId.asc().nullsLast(), table.removedAt.asc().nullsLast()),
]);

export const learnerSkills = pgTable("learner_skills", {
	id: uuid().default(sql`uuidv7()`).primaryKey(),
	userId: uuid("user_id").notNull(),
	skillId: uuid("skill_id").notNull(),
	state: masteryState().default("new").notNull(),
	stability: doublePrecision().default(0).notNull(),
	difficulty: doublePrecision().default(0).notNull(),
	due: timestamp({ precision: 3 }),
	lastReviewedAt: timestamp("last_reviewed_at", { precision: 3 }),
	reps: integer().default(0).notNull(),
	lapses: integer().default(0).notNull(),
	recallDays: integer("recall_days").default(0).notNull(),
	createdAt: timestamp("created_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	updatedAt: timestamp("updated_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	helpedAt: timestamp("helped_at", { precision: 3 }),
}, (table) => [
	foreignKey({
		columns: [table.skillId],
		foreignColumns: [skills.id],
		name: "learner_skills_skill_id_fkey"
	}).onUpdate("cascade").onDelete("restrict"),
	foreignKey({
		columns: [table.userId],
		foreignColumns: [users.id],
		name: "learner_skills_user_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	index("learner_skills_skill_id_idx").using("btree", table.skillId.asc().nullsLast()),
	index("learner_skills_user_id_due_idx").using("btree", table.userId.asc().nullsLast(), table.due.asc().nullsLast()),
	uniqueIndex("learner_skills_user_id_skill_id_key").using("btree", table.userId.asc().nullsLast(), table.skillId.asc().nullsLast()),
]);

export const learnerSources = pgTable("learner_sources", {
	id: uuid().default(sql`uuidv7()`).primaryKey(),
	userId: uuid("user_id").notNull(),
	sourceId: uuid("source_id").notNull(),
	origin: learnerSourceOrigin().notNull(),
	createdAt: timestamp("created_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	organizationIds: uuid("organization_ids").array().default(sql`ARRAY[]`),
}, (table) => [
	foreignKey({
		columns: [table.sourceId],
		foreignColumns: [sources.id],
		name: "learner_sources_source_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	foreignKey({
		columns: [table.userId],
		foreignColumns: [users.id],
		name: "learner_sources_user_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	index("learner_sources_source_id_idx").using("btree", table.sourceId.asc().nullsLast()),
	index("learner_sources_user_id_created_at_idx").using("btree", table.userId.asc().nullsLast(), table.createdAt.asc().nullsLast()),
	uniqueIndex("learner_sources_user_id_source_id_key").using("btree", table.userId.asc().nullsLast(), table.sourceId.asc().nullsLast()),
]);

export const learnerWords = pgTable("learner_words", {
	id: uuid().default(sql`uuidv7()`).primaryKey(),
	userId: uuid("user_id").notNull(),
	language: varchar({ length: 10 }).notNull(),
	wordId: uuid("word_id").notNull(),
	text: text().notNull(),
	learnedAt: timestamp("learned_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
}, (table) => [
	foreignKey({
		columns: [table.userId],
		foreignColumns: [users.id],
		name: "learner_words_user_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	index("learner_words_user_id_language_learned_at_idx").using("btree", table.userId.asc().nullsLast(), table.language.asc().nullsLast(), table.learnedAt.asc().nullsLast()),
	uniqueIndex("learner_words_user_id_word_id_key").using("btree", table.userId.asc().nullsLast(), table.wordId.asc().nullsLast()),
]);

export const learningEvents = pgTable("learning_events", {
	id: uuid().default(sql`uuidv7()`).primaryKey(),
	userId: uuid("user_id").notNull(),
	kind: learningEventKind().notNull(),
	lessonKind: text("lesson_kind"),
	goalId: uuid("goal_id"),
	startedAt: timestamp("started_at", { precision: 3 }).notNull(),
	endedAt: timestamp("ended_at", { precision: 3 }),
	localDate: date("local_date").notNull(),
	hour: smallint().notNull(),
	weekday: smallint().notNull(),
	correctAnswers: integer("correct_answers").default(0).notNull(),
	incorrectAnswers: integer("incorrect_answers").default(0).notNull(),
	seconds: integer().default(0).notNull(),
	brainPower: integer("brain_power").default(0).notNull(),
	energyDelta: doublePrecision("energy_delta").default(0).notNull(),
	contentIds: jsonb("content_ids").default({}).notNull(),
	titleSnapshot: text("title_snapshot"),
	createdAt: timestamp("created_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	place: jsonb(),
}, (table) => [
	foreignKey({
		columns: [table.userId],
		foreignColumns: [users.id],
		name: "learning_events_user_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	index("learning_events_content_ids_idx").using("gin", table.contentIds.asc().nullsLast().op("jsonb_path_ops")),
	index("learning_events_local_date_idx").using("btree", table.localDate.asc().nullsLast()),
	index("learning_events_user_id_hour_idx").using("btree", table.userId.asc().nullsLast(), table.hour.asc().nullsLast()),
	index("learning_events_user_id_lesson_kind_id_idx").using("btree", table.userId.asc().nullsLast(), table.lessonKind.asc().nullsLast(), table.id.asc().nullsLast()),
	index("learning_events_user_id_local_date_idx").using("btree", table.userId.asc().nullsLast(), table.localDate.asc().nullsLast()),
]);

export const lessonActivityDrafts = pgTable("lesson_activity_drafts", {
	lessonId: uuid("lesson_id").notNull(),
	base: text().notNull(),
	draft: jsonb(),
	createdAt: timestamp("created_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
}, (table) => [
	primaryKey({ columns: [table.lessonId, table.base], name: "lesson_activity_drafts_pkey"}),
]);

export const lessonIcons = pgTable("lesson_icons", {
	id: uuid().default(sql`uuidv7()`).primaryKey(),
	name: text().notNull(),
	tags: text().array(),
	description: text().notNull(),
	status: generationStatus().notNull(),
	url: text(),
	smallUrl: text("small_url"),
	styleVersion: smallint("style_version").notNull(),
	model: text(),
	promptVersion: text("prompt_version"),
	generatedAt: timestamp("generated_at", { precision: 3 }),
	createdAt: timestamp("created_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	runId: text("run_id").notNull(),
}, (table) => [
	uniqueIndex("lesson_icons_name_key").using("btree", table.name.asc().nullsLast()),
	index("lesson_icons_search_idx").using("gin", sql`library_search_vector('en'::text, (ARRAY[name] || tags))`).where(sql`(status = 'completed'::"GenerationStatus")`),
]);

export const lessonQualityDecisions = pgTable("lesson_quality_decisions", {
	id: uuid().default(sql`uuidv7()`).primaryKey(),
	lessonId: uuid("lesson_id").notNull(),
	phase: lessonQualityPhase().notNull(),
	outcome: lessonQualityOutcome().notNull(),
	writerRunId: text("writer_run_id").notNull(),
	reviewerRunId: text("reviewer_run_id"),
	blocking: jsonb().notNull(),
	minor: jsonb().notNull(),
	createdAt: timestamp("created_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
}, (table) => [
	foreignKey({
		columns: [table.lessonId],
		foreignColumns: [libraryLessons.id],
		name: "lesson_quality_decisions_lesson_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	uniqueIndex("lesson_quality_decisions_lesson_id_writer_run_id_phase_key").using("btree", table.lessonId.asc().nullsLast(), table.writerRunId.asc().nullsLast(), table.phase.asc().nullsLast()),
	index("lesson_quality_decisions_phase_created_at_idx").using("btree", table.phase.asc().nullsLast(), table.createdAt.asc().nullsLast()),
]);

export const lessonQuestionThreads = pgTable("lesson_question_threads", {
	id: uuid().default(sql`uuidv7()`).primaryKey(),
	userId: uuid("user_id").notNull(),
	createdAt: timestamp("created_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	updatedAt: timestamp("updated_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	chapterId: uuid("chapter_id"),
	goalId: uuid("goal_id"),
	kind: tutorThreadKind().default("lesson").notNull(),
	libraryLessonId: uuid("library_lesson_id"),
	mockExamId: uuid("mock_exam_id"),
	subjectGoalId: uuid("subject_goal_id"),
	subjectKey: text("subject_key"),
	itemId: uuid("item_id"),
	languageConversationId: uuid("language_conversation_id"),
}, (table) => [
	foreignKey({
		columns: [table.chapterId],
		foreignColumns: [libraryChapters.id],
		name: "lesson_question_threads_chapter_id_fkey"
	}).onUpdate("cascade").onDelete("set null"),
	foreignKey({
		columns: [table.goalId],
		foreignColumns: [goals.id],
		name: "lesson_question_threads_goal_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	foreignKey({
		columns: [table.itemId],
		foreignColumns: [items.id],
		name: "lesson_question_threads_item_id_fkey"
	}).onUpdate("cascade").onDelete("set null"),
	foreignKey({
		columns: [table.languageConversationId],
		foreignColumns: [languageConversations.id],
		name: "lesson_question_threads_language_conversation_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	foreignKey({
		columns: [table.libraryLessonId],
		foreignColumns: [libraryLessons.id],
		name: "lesson_question_threads_library_lesson_id_fkey"
	}).onUpdate("cascade").onDelete("set null"),
	foreignKey({
		columns: [table.mockExamId],
		foreignColumns: [mockExams.id],
		name: "lesson_question_threads_mock_exam_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	foreignKey({
		columns: [table.subjectGoalId],
		foreignColumns: [goals.id],
		name: "lesson_question_threads_subject_goal_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	foreignKey({
		columns: [table.userId],
		foreignColumns: [users.id],
		name: "lesson_question_threads_user_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	index("lesson_question_threads_chapter_id_idx").using("btree", table.chapterId.asc().nullsLast()),
	index("lesson_question_threads_goal_id_idx").using("btree", table.goalId.asc().nullsLast()),
	index("lesson_question_threads_item_id_idx").using("btree", table.itemId.asc().nullsLast()),
	index("lesson_question_threads_language_conversation_id_idx").using("btree", table.languageConversationId.asc().nullsLast()),
	index("lesson_question_threads_library_lesson_id_idx").using("btree", table.libraryLessonId.asc().nullsLast()),
	index("lesson_question_threads_mock_exam_id_idx").using("btree", table.mockExamId.asc().nullsLast()),
	index("lesson_question_threads_subject_goal_id_idx").using("btree", table.subjectGoalId.asc().nullsLast()),
	uniqueIndex("lesson_question_threads_user_id_chapter_id_key").using("btree", table.userId.asc().nullsLast(), table.chapterId.asc().nullsLast()),
	index("lesson_question_threads_user_id_goal_id_updated_at_id_idx").using("btree", table.userId.asc().nullsLast(), table.goalId.asc().nullsLast(), table.updatedAt.asc().nullsLast(), table.id.asc().nullsLast()),
	uniqueIndex("lesson_question_threads_user_id_item_id_key").using("btree", table.userId.asc().nullsLast(), table.itemId.asc().nullsLast()),
	uniqueIndex("lesson_question_threads_user_id_language_conversation_id_key").using("btree", table.userId.asc().nullsLast(), table.languageConversationId.asc().nullsLast()),
	uniqueIndex("lesson_question_threads_user_id_library_lesson_id_key").using("btree", table.userId.asc().nullsLast(), table.libraryLessonId.asc().nullsLast()),
	uniqueIndex("lesson_question_threads_user_id_mock_exam_id_key").using("btree", table.userId.asc().nullsLast(), table.mockExamId.asc().nullsLast()),
	uniqueIndex("lesson_question_threads_user_id_subject_goal_id_subject_key_key").using("btree", table.userId.asc().nullsLast(), table.subjectGoalId.asc().nullsLast(), table.subjectKey.asc().nullsLast()),
]);

export const lessonQuestions = pgTable("lesson_questions", {
	id: uuid().default(sql`uuidv7()`).primaryKey(),
	threadId: uuid("thread_id").notNull(),
	contextKind: lessonQuestionContextKind("context_kind").notNull(),
	contextSnapshot: jsonb("context_snapshot").notNull(),
	question: text().notNull(),
	answer: text(),
	status: lessonQuestionStatus().default("pending").notNull(),
	generationRevision: integer("generation_revision").default(0).notNull(),
	requestedModel: text("requested_model"),
	model: text(),
	provider: text(),
	finishReason: text("finish_reason"),
	createdAt: timestamp("created_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	updatedAt: timestamp("updated_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	requestFingerprint: text("request_fingerprint").notNull(),
	requestId: uuid("request_id").notNull(),
	stepNumber: integer("step_number"),
	generatedAt: timestamp("generated_at", { precision: 3 }),
	libraryStepId: uuid("library_step_id"),
	planChangeId: uuid("plan_change_id"),
	promptVersion: text("prompt_version"),
	runId: text("run_id"),
	sharedAnswerId: uuid("shared_answer_id"),
	toolOffer: jsonb("tool_offer"),
	suggestion: lessonScreenSuggestion(),
	goalId: uuid("goal_id"),
}, (table) => [
	foreignKey({
		columns: [table.goalId],
		foreignColumns: [goals.id],
		name: "lesson_questions_goal_id_fkey"
	}).onUpdate("cascade").onDelete("set null"),
	foreignKey({
		columns: [table.libraryStepId],
		foreignColumns: [librarySteps.id],
		name: "lesson_questions_library_step_id_fkey"
	}).onUpdate("cascade").onDelete("set null"),
	foreignKey({
		columns: [table.planChangeId],
		foreignColumns: [planChanges.id],
		name: "lesson_questions_plan_change_id_fkey"
	}).onUpdate("cascade").onDelete("set null"),
	foreignKey({
		columns: [table.sharedAnswerId],
		foreignColumns: [tutorSharedAnswers.id],
		name: "lesson_questions_shared_answer_id_fkey"
	}).onUpdate("cascade").onDelete("set null"),
	foreignKey({
		columns: [table.threadId],
		foreignColumns: [lessonQuestionThreads.id],
		name: "lesson_questions_thread_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	index("lesson_questions_created_at_idx").using("btree", table.createdAt.asc().nullsLast()),
	index("lesson_questions_goal_id_idx").using("btree", table.goalId.asc().nullsLast()),
	index("lesson_questions_library_step_id_idx").using("btree", table.libraryStepId.asc().nullsLast()),
	index("lesson_questions_plan_change_id_idx").using("btree", table.planChangeId.asc().nullsLast()),
	index("lesson_questions_shared_answer_id_idx").using("btree", table.sharedAnswerId.asc().nullsLast()),
	index("lesson_questions_thread_id_created_at_idx").using("btree", table.threadId.asc().nullsLast(), table.createdAt.asc().nullsLast()),
	uniqueIndex("lesson_questions_thread_id_request_id_key").using("btree", table.threadId.asc().nullsLast(), table.requestId.asc().nullsLast()),
]);

export const lessonSentences = pgTable("lesson_sentences", {
	lessonId: uuid("lesson_id").notNull(),
	sentenceId: uuid("sentence_id").notNull(),
	position: smallint().notNull(),
	translation: text().notNull(),
	explanation: text().notNull(),
	distractors: text().array().default(sql`ARRAY[]`),
	translationDistractors: text("translation_distractors").array().default(sql`ARRAY[]`),
	model: text().notNull(),
	promptVersion: text("prompt_version").notNull(),
	runId: text("run_id").notNull(),
	generatedAt: timestamp("generated_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	createdAt: timestamp("created_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	otherSentenceOrders: text("other_sentence_orders").array().default(sql`ARRAY[]`),
	otherTranslationOrders: text("other_translation_orders").array().default(sql`ARRAY[]`),
	ordersOwedAt: timestamp("orders_owed_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`),
}, (table) => [
	primaryKey({ columns: [table.lessonId, table.sentenceId], name: "lesson_sentences_pkey"}),
	foreignKey({
		columns: [table.lessonId],
		foreignColumns: [libraryLessons.id],
		name: "lesson_sentences_lesson_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	foreignKey({
		columns: [table.sentenceId],
		foreignColumns: [sentences.id],
		name: "lesson_sentences_sentence_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	index("lesson_sentences_orders_owed_at_lesson_id_idx").using("btree", table.ordersOwedAt.asc().nullsLast(), table.lessonId.asc().nullsLast()),
	index("lesson_sentences_sentence_id_idx").using("btree", table.sentenceId.asc().nullsLast()),
]);

export const lessonSkills = pgTable("lesson_skills", {
	lessonId: uuid("lesson_id").notNull(),
	skillId: uuid("skill_id").notNull(),
	createdAt: timestamp("created_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
}, (table) => [
	primaryKey({ columns: [table.lessonId, table.skillId], name: "lesson_skills_pkey"}),
	foreignKey({
		columns: [table.lessonId],
		foreignColumns: [libraryLessons.id],
		name: "lesson_skills_lesson_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	foreignKey({
		columns: [table.skillId],
		foreignColumns: [skills.id],
		name: "lesson_skills_skill_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	index("lesson_skills_skill_id_idx").using("btree", table.skillId.asc().nullsLast()),
]);

export const lessonWords = pgTable("lesson_words", {
	lessonId: uuid("lesson_id").notNull(),
	wordId: uuid("word_id").notNull(),
	position: smallint().notNull(),
	translation: text().notNull(),
	distractors: text().array().default(sql`ARRAY[]`),
	note: text(),
	model: text().notNull(),
	promptVersion: text("prompt_version").notNull(),
	runId: text("run_id").notNull(),
	generatedAt: timestamp("generated_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	createdAt: timestamp("created_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	pronunciation: text(),
	pronunciationTip: text("pronunciation_tip"),
}, (table) => [
	primaryKey({ columns: [table.lessonId, table.wordId], name: "lesson_words_pkey"}),
	foreignKey({
		columns: [table.lessonId],
		foreignColumns: [libraryLessons.id],
		name: "lesson_words_lesson_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	foreignKey({
		columns: [table.wordId],
		foreignColumns: [words.id],
		name: "lesson_words_word_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	index("lesson_words_word_id_idx").using("btree", table.wordId.asc().nullsLast()),
]);

export const libraryChapters = pgTable("library_chapters", {
	id: uuid().default(sql`uuidv7()`).primaryKey(),
	language: varchar({ length: 10 }).notNull(),
	targetLanguage: varchar("target_language", { length: 10 }),
	identityKey: text("identity_key").notNull(),
	slug: text().notNull(),
	title: text().notNull(),
	normalizedTitle: text("normalized_title").notNull(),
	description: text().notNull(),
	objectives: text().array().default(sql`ARRAY[]`),
	level: courseLevel().notNull(),
	homeCourseId: uuid("home_course_id"),
	visibility: libraryVisibility().default("public").notNull(),
	ownerId: uuid("owner_id"),
	outlineStatus: generationStatus("outline_status").default("pending").notNull(),
	outlineRunId: text("outline_run_id"),
	tools: jsonb().default([]).notNull(),
	model: text().notNull(),
	promptVersion: text("prompt_version").notNull(),
	runId: text("run_id").notNull(),
	generatedAt: timestamp("generated_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	createdAt: timestamp("created_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	updatedAt: timestamp("updated_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	organizationId: uuid("organization_id"),
}, (table) => [
	foreignKey({
		columns: [table.homeCourseId],
		foreignColumns: [courses.id],
		name: "library_chapters_home_course_id_fkey"
	}).onUpdate("cascade").onDelete("set null"),
	foreignKey({
		columns: [table.organizationId],
		foreignColumns: [organizations.id],
		name: "library_chapters_organization_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	foreignKey({
		columns: [table.ownerId],
		foreignColumns: [users.id],
		name: "library_chapters_owner_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	uniqueIndex("library_chapters_home_course_id_slug_key").using("btree", table.homeCourseId.asc().nullsLast(), table.slug.asc().nullsLast()),
	uniqueIndex("library_chapters_language_identity_key_key").using("btree", table.language.asc().nullsLast(), table.identityKey.asc().nullsLast()),
	index("library_chapters_language_level_normalized_title_idx").using("btree", table.language.asc().nullsLast(), table.level.asc().nullsLast(), table.normalizedTitle.asc().nullsLast()),
	index("library_chapters_organization_id_idx").using("btree", table.organizationId.asc().nullsLast()).where(sql`(organization_id IS NOT NULL)`),
	index("library_chapters_owner_id_idx").using("btree", table.ownerId.asc().nullsLast()),
	index("library_chapters_search_idx").using("gin", sql`library_search_vector((language)::text, (ARRAY[title, normalized_title, description] || objectives))`),
]);

export const libraryLessonDataTables = pgTable("library_lesson_data_tables", {
	lessonId: uuid("lesson_id").notNull(),
	dataTableId: uuid("data_table_id").notNull(),
	createdAt: timestamp("created_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
}, (table) => [
	primaryKey({ columns: [table.lessonId, table.dataTableId], name: "library_lesson_data_tables_pkey"}),
	foreignKey({
		columns: [table.dataTableId],
		foreignColumns: [dataTables.id],
		name: "library_lesson_data_tables_data_table_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	foreignKey({
		columns: [table.lessonId],
		foreignColumns: [libraryLessons.id],
		name: "library_lesson_data_tables_lesson_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	index("library_lesson_data_tables_data_table_id_idx").using("btree", table.dataTableId.asc().nullsLast()),
]);

export const libraryLessonSources = pgTable("library_lesson_sources", {
	lessonId: uuid("lesson_id").notNull(),
	sourceId: uuid("source_id").notNull(),
	articles: text().array(),
	createdAt: timestamp("created_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	searchTerms: text("search_terms").array().default(sql`ARRAY[]`),
}, (table) => [
	primaryKey({ columns: [table.lessonId, table.sourceId], name: "library_lesson_sources_pkey"}),
	foreignKey({
		columns: [table.lessonId],
		foreignColumns: [libraryLessons.id],
		name: "library_lesson_sources_lesson_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	foreignKey({
		columns: [table.sourceId],
		foreignColumns: [sources.id],
		name: "library_lesson_sources_source_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	index("library_lesson_sources_source_id_idx").using("btree", table.sourceId.asc().nullsLast()),
]);

export const libraryLessons = pgTable("library_lessons", {
	id: uuid().default(sql`uuidv7()`).primaryKey(),
	language: varchar({ length: 10 }).notNull(),
	targetLanguage: varchar("target_language", { length: 10 }),
	identityKey: text("identity_key").notNull(),
	slug: text().notNull(),
	title: text().notNull(),
	normalizedTitle: text("normalized_title").notNull(),
	description: text().notNull(),
	canDo: text("can_do"),
	level: courseLevel().notNull(),
	estimatedMinutes: smallint("estimated_minutes").notNull(),
	homeChapterId: uuid("home_chapter_id"),
	visibility: libraryVisibility().default("public").notNull(),
	ownerId: uuid("owner_id"),
	spec: jsonb(),
	specStatus: generationStatus("spec_status").default("pending").notNull(),
	specRunId: text("spec_run_id"),
	contentStatus: generationStatus("content_status").default("pending").notNull(),
	contentRunId: text("content_run_id"),
	heldBackDrafts: jsonb("held_back_drafts").default([]).notNull(),
	setAsideAt: timestamp("set_aside_at", { precision: 3 }),
	summary: jsonb(),
	model: text().notNull(),
	promptVersion: text("prompt_version").notNull(),
	runId: text("run_id").notNull(),
	generatedAt: timestamp("generated_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	createdAt: timestamp("created_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	updatedAt: timestamp("updated_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	relatedQuestions: text("related_questions").array().default(sql`ARRAY[]`),
	goFurtherCourseId: uuid("go_further_course_id"),
	stagedSummary: jsonb("staged_summary"),
	sentenceOrdersAttempts: smallint("sentence_orders_attempts").default(0).notNull(),
	organizationId: uuid("organization_id"),
}, (table) => [
	foreignKey({
		columns: [table.goFurtherCourseId],
		foreignColumns: [courses.id],
		name: "library_lessons_go_further_course_id_fkey"
	}).onUpdate("cascade").onDelete("set null"),
	foreignKey({
		columns: [table.homeChapterId],
		foreignColumns: [libraryChapters.id],
		name: "library_lessons_home_chapter_id_fkey"
	}).onUpdate("cascade").onDelete("set null"),
	foreignKey({
		columns: [table.organizationId],
		foreignColumns: [organizations.id],
		name: "library_lessons_organization_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	foreignKey({
		columns: [table.ownerId],
		foreignColumns: [users.id],
		name: "library_lessons_owner_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	index("library_lessons_go_further_course_id_idx").using("btree", table.goFurtherCourseId.asc().nullsLast()),
	uniqueIndex("library_lessons_home_chapter_id_slug_key").using("btree", table.homeChapterId.asc().nullsLast(), table.slug.asc().nullsLast()),
	uniqueIndex("library_lessons_language_identity_key_key").using("btree", table.language.asc().nullsLast(), table.identityKey.asc().nullsLast()),
	index("library_lessons_language_level_normalized_title_idx").using("btree", table.language.asc().nullsLast(), table.level.asc().nullsLast(), table.normalizedTitle.asc().nullsLast()),
	index("library_lessons_organization_id_idx").using("btree", table.organizationId.asc().nullsLast()).where(sql`(organization_id IS NOT NULL)`),
	index("library_lessons_owner_id_idx").using("btree", table.ownerId.asc().nullsLast()),
	index("library_lessons_search_idx").using("gin", sql`library_search_vector((language)::text, ARRAY[title, normalized_title, description, can_do])`),
]);

export const libraryStepOptionPictures = pgTable("library_step_option_pictures", {
	stepId: uuid("step_id").notNull(),
	optionId: text("option_id").notNull(),
	mediaAssetId: uuid("media_asset_id").notNull(),
	createdAt: timestamp("created_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
}, (table) => [
	primaryKey({ columns: [table.stepId, table.optionId], name: "library_step_option_pictures_pkey"}),
	foreignKey({
		columns: [table.mediaAssetId],
		foreignColumns: [mediaAssets.id],
		name: "library_step_option_pictures_media_asset_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	foreignKey({
		columns: [table.stepId],
		foreignColumns: [librarySteps.id],
		name: "library_step_option_pictures_step_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	index("library_step_option_pictures_media_asset_id_idx").using("btree", table.mediaAssetId.asc().nullsLast()),
]);

export const libraryStepSources = pgTable("library_step_sources", {
	stepId: uuid("step_id").notNull(),
	sourceId: uuid("source_id").notNull(),
	contentHash: text("content_hash"),
}, (table) => [
	primaryKey({ columns: [table.stepId, table.sourceId], name: "library_step_sources_pkey"}),
	foreignKey({
		columns: [table.sourceId],
		foreignColumns: [sources.id],
		name: "library_step_sources_source_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	foreignKey({
		columns: [table.stepId],
		foreignColumns: [librarySteps.id],
		name: "library_step_sources_step_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	index("library_step_sources_source_id_idx").using("btree", table.sourceId.asc().nullsLast()),
]);

export const librarySteps = pgTable("library_steps", {
	id: uuid().default(sql`uuidv7()`).primaryKey(),
	lessonId: uuid("lesson_id").notNull(),
	position: integer().notNull(),
	version: smallint().default(1).notNull(),
	retiredAt: timestamp("retired_at", { precision: 3 }),
	kind: libraryStepKind().notNull(),
	contractVersion: smallint("contract_version").default(1).notNull(),
	content: jsonb().notNull(),
	skillId: uuid("skill_id"),
	itemId: uuid("item_id"),
	wordId: uuid("word_id"),
	sentenceId: uuid("sentence_id"),
	mediaAssetId: uuid("media_asset_id"),
	sourceId: uuid("source_id"),
	sourcePage: smallint("source_page"),
	model: text().notNull(),
	promptVersion: text("prompt_version").notNull(),
	runId: text("run_id").notNull(),
	generatedAt: timestamp("generated_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	createdAt: timestamp("created_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	updatedAt: timestamp("updated_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	pictureAvailableAt: timestamp("picture_available_at", { precision: 3 }),
	marks: jsonb(),
	staged: boolean().default(false).notNull(),
	stagedItem: jsonb("staged_item"),
	pictureRemovedAt: timestamp("picture_removed_at", { precision: 3 }),
	clipFailures: smallint("clip_failures").default(0).notNull(),
	clipsOwedAt: timestamp("clips_owed_at", { precision: 3 }),
	pictureRedraws: smallint("picture_redraws").default(0).notNull(),
	originId: uuid("origin_id"),
}, (table) => [
	foreignKey({
		columns: [table.itemId],
		foreignColumns: [items.id],
		name: "library_steps_item_id_fkey"
	}).onUpdate("cascade").onDelete("set null"),
	foreignKey({
		columns: [table.lessonId],
		foreignColumns: [libraryLessons.id],
		name: "library_steps_lesson_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	foreignKey({
		columns: [table.mediaAssetId],
		foreignColumns: [mediaAssets.id],
		name: "library_steps_media_asset_id_fkey"
	}).onUpdate("cascade").onDelete("set null"),
	foreignKey({
		columns: [table.sentenceId],
		foreignColumns: [sentences.id],
		name: "library_steps_sentence_id_fkey"
	}).onUpdate("cascade").onDelete("set null"),
	foreignKey({
		columns: [table.skillId],
		foreignColumns: [skills.id],
		name: "library_steps_skill_id_fkey"
	}).onUpdate("cascade").onDelete("set null"),
	foreignKey({
		columns: [table.sourceId],
		foreignColumns: [sources.id],
		name: "library_steps_source_id_fkey"
	}).onUpdate("cascade").onDelete("set null"),
	foreignKey({
		columns: [table.wordId],
		foreignColumns: [words.id],
		name: "library_steps_word_id_fkey"
	}).onUpdate("cascade").onDelete("set null"),
	index("library_steps_clips_owed_at_idx").using("btree", table.clipsOwedAt.asc().nullsLast()),
	index("library_steps_item_id_idx").using("btree", table.itemId.asc().nullsLast()),
	uniqueIndex("library_steps_lesson_id_version_position_key").using("btree", table.lessonId.asc().nullsLast(), table.version.asc().nullsLast(), table.position.asc().nullsLast()),
	index("library_steps_media_asset_id_idx").using("btree", table.mediaAssetId.asc().nullsLast()),
	index("library_steps_picture_removed_at_idx").using("btree", table.pictureRemovedAt.asc().nullsLast()),
	index("library_steps_retired_at_idx").using("btree", table.retiredAt.asc().nullsLast()),
	index("library_steps_sentence_id_idx").using("btree", table.sentenceId.asc().nullsLast()),
	index("library_steps_skill_id_idx").using("btree", table.skillId.asc().nullsLast()),
	index("library_steps_source_id_idx").using("btree", table.sourceId.asc().nullsLast()),
	index("library_steps_word_id_idx").using("btree", table.wordId.asc().nullsLast()),
]);

export const liveCallConnections = pgTable("live_call_connections", {
	id: uuid().default(sql`uuidv7()`).primaryKey(),
	userId: uuid("user_id"),
	conversationId: uuid("conversation_id").notNull(),
	state: liveCallState().default("reserved").notNull(),
	deadlineAt: timestamp("deadline_at", { precision: 3 }).notNull(),
	providerSessionId: text("provider_session_id"),
	heldSeconds: integer("held_seconds").notNull(),
	endReason: liveCallEndReason("end_reason"),
	createdAt: timestamp("created_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	costMicros: integer("cost_micros").notNull(),
	endedAt: timestamp("ended_at", { precision: 3 }),
	startedAt: timestamp("started_at", { precision: 3 }),
	lastActiveAt: timestamp("last_active_at", { precision: 3 }),
	continuesCall: boolean("continues_call").default(false).notNull(),
	liveModel: text("live_model"),
}, (table) => [
	foreignKey({
		columns: [table.userId],
		foreignColumns: [users.id],
		name: "live_call_connections_user_id_fkey"
	}).onUpdate("cascade").onDelete("set null"),
	index("live_call_connections_conversation_id_created_at_idx").using("btree", table.conversationId.asc().nullsLast(), table.createdAt.asc().nullsLast()),
	uniqueIndex("live_call_connections_provider_session_id_key").using("btree", table.providerSessionId.asc().nullsLast()),
	index("live_call_connections_state_deadline_at_idx").using("btree", table.state.asc().nullsLast(), table.deadlineAt.asc().nullsLast()),
	index("live_call_connections_user_id_created_at_idx").using("btree", table.userId.asc().nullsLast(), table.createdAt.asc().nullsLast()),
	index("live_call_connections_user_id_state_idx").using("btree", table.userId.asc().nullsLast(), table.state.asc().nullsLast()),
]);

export const localizedExamSkillGraphs = pgTable("localized_exam_skill_graphs", {
	id: uuid().default(sql`uuidv7()`).primaryKey(),
	examBlueprintId: uuid("exam_blueprint_id").notNull(),
	graph: jsonb().notNull(),
	primaryCourseId: uuid("primary_course_id"),
	model: text().notNull(),
	promptVersion: text("prompt_version").notNull(),
	runId: text("run_id").notNull(),
	generatedAt: timestamp("generated_at", { precision: 3 }).notNull(),
	createdAt: timestamp("created_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	updatedAt: timestamp("updated_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	language: varchar({ length: 10 }).notNull(),
}, (table) => [
	foreignKey({
		columns: [table.examBlueprintId],
		foreignColumns: [examBlueprints.id],
		name: "localized_exam_skill_graphs_exam_blueprint_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	foreignKey({
		columns: [table.primaryCourseId],
		foreignColumns: [courses.id],
		name: "localized_exam_skill_graphs_primary_course_id_fkey"
	}).onUpdate("cascade").onDelete("set null"),
	uniqueIndex("localized_exam_skill_graphs_exam_blueprint_id_language_key").using("btree", table.examBlueprintId.asc().nullsLast(), table.language.asc().nullsLast()),
	index("localized_exam_skill_graphs_primary_course_id_idx").using("btree", table.primaryCourseId.asc().nullsLast()),
]);

export const mediaAssets = pgTable("media_assets", {
	id: uuid().default(sql`uuidv7()`).primaryKey(),
	kind: mediaKind().notNull(),
	url: text().notNull(),
	mimeType: text("mime_type"),
	reuseKey: text("reuse_key").notNull(),
	language: varchar({ length: 10 }),
	prompt: text(),
	scene: jsonb(),
	palette: text(),
	styleVersion: integer("style_version"),
	width: integer(),
	height: integer(),
	durationMs: integer("duration_ms"),
	visibility: libraryVisibility().default("public").notNull(),
	ownerId: uuid("owner_id"),
	model: text().notNull(),
	promptVersion: text("prompt_version").notNull(),
	runId: text("run_id").notNull(),
	generatedAt: timestamp("generated_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	createdAt: timestamp("created_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	alt: text(),
	checkFailures: integer("check_failures").default(0).notNull(),
	checkOwedAt: timestamp("check_owed_at", { precision: 3 }),
	organizationId: uuid("organization_id"),
}, (table) => [
	foreignKey({
		columns: [table.organizationId],
		foreignColumns: [organizations.id],
		name: "media_assets_organization_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	foreignKey({
		columns: [table.ownerId],
		foreignColumns: [users.id],
		name: "media_assets_owner_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	index("media_assets_check_owed_at_idx").using("btree", table.checkOwedAt.asc().nullsLast()),
	index("media_assets_organization_id_idx").using("btree", table.organizationId.asc().nullsLast()).where(sql`(organization_id IS NOT NULL)`),
	index("media_assets_owner_id_idx").using("btree", table.ownerId.asc().nullsLast()),
	uniqueIndex("media_assets_reuse_key_key").using("btree", table.reuseKey.asc().nullsLast()),
]);

export const members = pgTable("members", {
	role: text().default("member").notNull(),
	createdAt: timestamp("created_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	id: uuid().default(sql`uuidv7()`).primaryKey(),
	organizationId: uuid("organization_id").notNull(),
	userId: uuid("user_id").notNull(),
}, (table) => [
	foreignKey({
		columns: [table.organizationId],
		foreignColumns: [organizations.id],
		name: "members_organization_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	foreignKey({
		columns: [table.userId],
		foreignColumns: [users.id],
		name: "members_user_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	uniqueIndex("members_organization_id_user_id_key").using("btree", table.organizationId.asc().nullsLast(), table.userId.asc().nullsLast()),
	index("members_user_id_idx").using("btree", table.userId.asc().nullsLast()),
]);

export const memoryFacts = pgTable("memory_facts", {
	id: uuid().default(sql`uuidv7()`).primaryKey(),
	userId: uuid("user_id").notNull(),
	category: memoryCategory().notNull(),
	statement: text().notNull(),
	origin: memoryOrigin().notNull(),
	status: memoryFactStatus().default("active").notNull(),
	supersededById: uuid("superseded_by_id"),
	confidence: doublePrecision(),
	sensitive: boolean().default(false).notNull(),
	sourceRef: jsonb("source_ref"),
	expiresAt: timestamp("expires_at", { precision: 3 }),
	lastUsedAt: timestamp("last_used_at", { precision: 3 }),
	deletedAt: timestamp("deleted_at", { precision: 3 }),
	model: text(),
	promptVersion: text("prompt_version"),
	runId: text("run_id"),
	generatedAt: timestamp("generated_at", { precision: 3 }),
	createdAt: timestamp("created_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	updatedAt: timestamp("updated_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	profileAnswer: jsonb("profile_answer"),
}, (table) => [
	foreignKey({
		columns: [table.supersededById],
		foreignColumns: [table.id],
		name: "memory_facts_superseded_by_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	foreignKey({
		columns: [table.userId],
		foreignColumns: [users.id],
		name: "memory_facts_user_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	index("memory_facts_deleted_at_idx").using("btree", table.deletedAt.asc().nullsLast()),
	index("memory_facts_superseded_by_id_idx").using("btree", table.supersededById.asc().nullsLast()),
	index("memory_facts_user_id_category_status_idx").using("btree", table.userId.asc().nullsLast(), table.category.asc().nullsLast(), table.status.asc().nullsLast()),
]);

export const milestones = pgTable("milestones", {
	id: uuid().default(sql`uuidv7()`).primaryKey(),
	userId: uuid("user_id").notNull(),
	kind: milestoneKind().notNull(),
	key: text().notNull(),
	earnedAt: timestamp("earned_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	shownAt: timestamp("shown_at", { precision: 3 }),
}, (table) => [
	foreignKey({
		columns: [table.userId],
		foreignColumns: [users.id],
		name: "milestones_user_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	uniqueIndex("milestones_user_id_kind_key_key").using("btree", table.userId.asc().nullsLast(), table.kind.asc().nullsLast(), table.key.asc().nullsLast()),
]);

export const mindMaps = pgTable("mind_maps", {
	id: uuid().default(sql`uuidv7()`).primaryKey(),
	language: varchar({ length: 10 }).notNull(),
	identityKey: text("identity_key").notNull(),
	title: text().notNull(),
	normalizedTitle: text("normalized_title").notNull(),
	scope: text().notNull(),
	visibility: libraryVisibility().notNull(),
	ownerId: uuid("owner_id"),
	slug: text(),
	listable: boolean().default(false).notNull(),
	listedAt: timestamp("listed_at", { precision: 3 }),
	shareCode: text("share_code"),
	chapterId: uuid("chapter_id"),
	status: generationStatus().default("pending").notNull(),
	runId: text("run_id"),
	structure: jsonb(),
	imageUrl: text("image_url"),
	imageWidth: integer("image_width"),
	imageHeight: integer("image_height"),
	thumbnailUrl: text("thumbnail_url"),
	imageCheckedAt: timestamp("image_checked_at", { precision: 3 }),
	model: text(),
	imageModel: text("image_model"),
	promptVersion: text("prompt_version"),
	generatedAt: timestamp("generated_at", { precision: 3 }),
	createdAt: timestamp("created_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	updatedAt: timestamp("updated_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	redrawAttempts: smallint("redraw_attempts").default(0).notNull(),
	redrawOwedAt: timestamp("redraw_owed_at", { precision: 3 }),
}, (table) => [
	foreignKey({
		columns: [table.ownerId],
		foreignColumns: [users.id],
		name: "mind_maps_owner_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	uniqueIndex("mind_maps_chapter_id_key").using("btree", table.chapterId.asc().nullsLast()),
	uniqueIndex("mind_maps_identity_key_language_key").using("btree", table.identityKey.asc().nullsLast(), table.language.asc().nullsLast()),
	index("mind_maps_owner_id_idx").using("btree", table.ownerId.asc().nullsLast()),
	index("mind_maps_search_idx").using("gin", sql`library_search_vector((language)::text, ARRAY[title, normalized_title, scope])`).where(sql`(visibility = 'public'::"LibraryVisibility")`),
	uniqueIndex("mind_maps_share_code_key").using("btree", table.shareCode.asc().nullsLast()),
	uniqueIndex("mind_maps_slug_key").using("btree", table.slug.asc().nullsLast()),
]);

export const mistakePatterns = pgTable("mistake_patterns", {
	id: uuid().default(sql`uuidv7()`).primaryKey(),
	userId: uuid("user_id").notNull(),
	language: varchar({ length: 10 }).notNull(),
	kind: mistakePatternKind().notNull(),
	title: text().notNull(),
	content: jsonb().notNull(),
	mistakeIds: text("mistake_ids").array().default(sql`ARRAY[]`),
	model: text().notNull(),
	promptVersion: text("prompt_version").notNull(),
	runId: text("run_id").notNull(),
	generatedAt: timestamp("generated_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	createdAt: timestamp("created_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
}, (table) => [
	foreignKey({
		columns: [table.userId],
		foreignColumns: [users.id],
		name: "mistake_patterns_user_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	index("mistake_patterns_user_id_language_created_at_idx").using("btree", table.userId.asc().nullsLast(), table.language.asc().nullsLast(), table.createdAt.asc().nullsLast()),
]);

export const mistakePracticeRounds = pgTable("mistake_practice_rounds", {
	id: uuid().notNull(),
	userId: uuid("user_id").notNull(),
	scope: text().notNull(),
	localDate: date("local_date").notNull(),
	mistakeIds: uuid("mistake_ids").array(),
	seenLessonIds: uuid("seen_lesson_ids").array().default(sql`ARRAY[]`),
	steps: jsonb().default([]).notNull(),
	createdAt: timestamp("created_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	endedAt: timestamp("ended_at", { precision: 3 }),
}, (table) => [
	primaryKey({ columns: [table.userId, table.id], name: "mistake_practice_rounds_pkey"}),
	foreignKey({
		columns: [table.userId],
		foreignColumns: [users.id],
		name: "mistake_practice_rounds_user_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	uniqueIndex("mistake_practice_one_open").using("btree", table.userId.asc().nullsLast(), table.scope.asc().nullsLast()).where(sql`(ended_at IS NULL)`),
]);

export const mistakes = pgTable("mistakes", {
	id: uuid().default(sql`uuidv7()`).primaryKey(),
	userId: uuid("user_id").notNull(),
	skillId: uuid("skill_id"),
	itemId: uuid("item_id"),
	stepId: uuid("step_id"),
	attemptId: uuid("attempt_id"),
	cause: mistakeCause(),
	status: mistakeStatus().default("open").notNull(),
	fixedAt: timestamp("fixed_at", { precision: 3 }),
	snapshot: jsonb().notNull(),
	createdAt: timestamp("created_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	updatedAt: timestamp("updated_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	missedAt: timestamp("missed_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
}, (table) => [
	foreignKey({
		columns: [table.attemptId],
		foreignColumns: [attempts.id],
		name: "mistakes_attempt_id_fkey"
	}).onUpdate("cascade").onDelete("set null"),
	foreignKey({
		columns: [table.itemId],
		foreignColumns: [items.id],
		name: "mistakes_item_id_fkey"
	}).onUpdate("cascade").onDelete("set null"),
	foreignKey({
		columns: [table.skillId],
		foreignColumns: [skills.id],
		name: "mistakes_skill_id_fkey"
	}).onUpdate("cascade").onDelete("set null"),
	foreignKey({
		columns: [table.stepId],
		foreignColumns: [librarySteps.id],
		name: "mistakes_step_id_fkey"
	}).onUpdate("cascade").onDelete("set null"),
	foreignKey({
		columns: [table.userId],
		foreignColumns: [users.id],
		name: "mistakes_user_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	index("mistakes_attempt_id_idx").using("btree", table.attemptId.asc().nullsLast()),
	index("mistakes_item_id_idx").using("btree", table.itemId.asc().nullsLast()),
	index("mistakes_skill_id_idx").using("btree", table.skillId.asc().nullsLast()),
	index("mistakes_step_id_idx").using("btree", table.stepId.asc().nullsLast()),
	index("mistakes_user_id_status_created_at_idx").using("btree", table.userId.asc().nullsLast(), table.status.asc().nullsLast(), table.createdAt.asc().nullsLast()),
]);

export const mockExamAnswers = pgTable("mock_exam_answers", {
	id: uuid().default(sql`uuidv7()`).primaryKey(),
	mockExamId: uuid("mock_exam_id").notNull(),
	itemId: uuid("item_id").notNull(),
	answer: jsonb(),
	flagged: boolean().default(false).notNull(),
	durationMs: integer("duration_ms").default(0).notNull(),
	createdAt: timestamp("created_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	updatedAt: timestamp("updated_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	changes: smallint().default(0).notNull(),
	editOrder: integer("edit_order"),
	editWriter: uuid("edit_writer"),
	revision: uuid(),
}, (table) => [
	foreignKey({
		columns: [table.mockExamId],
		foreignColumns: [mockExams.id],
		name: "mock_exam_answers_mock_exam_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	uniqueIndex("mock_exam_answers_mock_exam_id_item_id_key").using("btree", table.mockExamId.asc().nullsLast(), table.itemId.asc().nullsLast()),
]);

export const mockExams = pgTable("mock_exams", {
	id: uuid().default(sql`uuidv7()`).primaryKey(),
	userId: uuid("user_id").notNull(),
	goalId: uuid("goal_id"),
	blockId: uuid("block_id"),
	examBlueprintId: uuid("exam_blueprint_id"),
	status: mockExamStatus().default("active").notNull(),
	conditions: jsonb().notNull(),
	sectionIndex: smallint("section_index").default(0).notNull(),
	sectionStartedAt: timestamp("section_started_at", { precision: 3 }).notNull(),
	startedAt: timestamp("started_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	finishedAt: timestamp("finished_at", { precision: 3 }),
	result: jsonb(),
	createdAt: timestamp("created_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	updatedAt: timestamp("updated_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	listeningPlays: jsonb("listening_plays").default({}).notNull(),
	verdicts: jsonb(),
}, (table) => [
	foreignKey({
		columns: [table.blockId],
		foreignColumns: [studySessionBlocks.id],
		name: "mock_exams_block_id_fkey"
	}).onUpdate("cascade").onDelete("set null"),
	foreignKey({
		columns: [table.examBlueprintId],
		foreignColumns: [examBlueprints.id],
		name: "mock_exams_exam_blueprint_id_fkey"
	}).onUpdate("cascade").onDelete("set null"),
	foreignKey({
		columns: [table.goalId],
		foreignColumns: [goals.id],
		name: "mock_exams_goal_id_fkey"
	}).onUpdate("cascade").onDelete("set null"),
	foreignKey({
		columns: [table.userId],
		foreignColumns: [users.id],
		name: "mock_exams_user_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	uniqueIndex("mock_exams_block_id_key").using("btree", table.blockId.asc().nullsLast()),
	index("mock_exams_exam_blueprint_id_idx").using("btree", table.examBlueprintId.asc().nullsLast()),
	index("mock_exams_goal_id_idx").using("btree", table.goalId.asc().nullsLast()),
	index("mock_exams_user_id_goal_id_finished_at_idx").using("btree", table.userId.asc().nullsLast(), table.goalId.asc().nullsLast(), table.finishedAt.asc().nullsLast()),
]);

export const mockItemUses = pgTable("mock_item_uses", {
	id: uuid().default(sql`uuidv7()`).primaryKey(),
	userId: uuid("user_id").notNull(),
	itemId: uuid("item_id"),
	mockExamId: uuid("mock_exam_id").notNull(),
	section: smallint().notNull(),
	spentAt: timestamp("spent_at", { precision: 3 }),
}, (table) => [
	foreignKey({
		columns: [table.itemId],
		foreignColumns: [items.id],
		name: "mock_item_uses_item_id_fkey"
	}).onUpdate("cascade").onDelete("set null"),
	foreignKey({
		columns: [table.mockExamId],
		foreignColumns: [mockExams.id],
		name: "mock_item_uses_mock_exam_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	foreignKey({
		columns: [table.userId],
		foreignColumns: [users.id],
		name: "mock_item_uses_user_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	index("mock_item_uses_item_id_idx").using("btree", table.itemId.asc().nullsLast()),
	index("mock_item_uses_mock_exam_id_section_idx").using("btree", table.mockExamId.asc().nullsLast(), table.section.asc().nullsLast()),
	uniqueIndex("mock_item_uses_user_id_item_id_key").using("btree", table.userId.asc().nullsLast(), table.itemId.asc().nullsLast()),
]);

export const modelGrades = pgTable("model_grades", {
	id: uuid().default(sql`uuidv7()`).primaryKey(),
	userId: uuid("user_id").notNull(),
	questionId: uuid("question_id").notNull(),
	createdAt: timestamp("created_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	result: jsonb(),
}, (table) => [
	foreignKey({
		columns: [table.userId],
		foreignColumns: [users.id],
		name: "model_grades_user_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	index("model_grades_user_id_question_id_created_at_idx").using("btree", table.userId.asc().nullsLast(), table.questionId.asc().nullsLast(), table.createdAt.asc().nullsLast()),
]);

export const newsletterSubscribers = pgTable("newsletter_subscribers", {
	id: uuid().default(sql`uuidv7()`).primaryKey(),
	email: text().notNull(),
	userId: uuid("user_id"),
	locale: varchar({ length: 10 }).notNull(),
	source: newsletterSource().notNull(),
	subscribedAt: timestamp("subscribed_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	unsubscribedAt: timestamp("unsubscribed_at", { precision: 3 }),
}, (table) => [
	foreignKey({
		columns: [table.userId],
		foreignColumns: [users.id],
		name: "newsletter_subscribers_user_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	index("newsletter_subscribers_active_idx").using("btree", table.subscribedAt.asc().nullsLast()).where(sql`(unsubscribed_at IS NULL)`),
	uniqueIndex("newsletter_subscribers_email_key").using("btree", table.email.asc().nullsLast()),
	uniqueIndex("newsletter_subscribers_user_id_key").using("btree", table.userId.asc().nullsLast()),
]);

export const oauthAccessTokens = pgTable("oauth_access_tokens", {
	id: uuid().default(sql`uuidv7()`).primaryKey(),
	token: text().notNull(),
	clientId: text("client_id").notNull(),
	sessionId: uuid("session_id"),
	userId: uuid("user_id"),
	referenceId: text("reference_id"),
	authorizationCodeId: text("authorization_code_id"),
	resources: text().array(),
	requestedUserInfoClaims: text("requested_user_info_claims").array(),
	refreshId: uuid("refresh_id"),
	expiresAt: timestamp("expires_at", { precision: 3 }).notNull(),
	createdAt: timestamp("created_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	revoked: timestamp({ precision: 3 }),
	confirmation: text(),
	scopes: text().array(),
}, (table) => [
	foreignKey({
		columns: [table.clientId],
		foreignColumns: [oauthClients.clientId],
		name: "oauth_access_tokens_client_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	foreignKey({
		columns: [table.refreshId],
		foreignColumns: [oauthRefreshTokens.id],
		name: "oauth_access_tokens_refresh_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	foreignKey({
		columns: [table.sessionId],
		foreignColumns: [sessions.id],
		name: "oauth_access_tokens_session_id_fkey"
	}).onUpdate("cascade").onDelete("set null"),
	foreignKey({
		columns: [table.userId],
		foreignColumns: [users.id],
		name: "oauth_access_tokens_user_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	index("oauth_access_tokens_authorization_code_id_idx").using("btree", table.authorizationCodeId.asc().nullsLast()),
	index("oauth_access_tokens_client_id_idx").using("btree", table.clientId.asc().nullsLast()),
	index("oauth_access_tokens_refresh_id_idx").using("btree", table.refreshId.asc().nullsLast()),
	index("oauth_access_tokens_session_id_idx").using("btree", table.sessionId.asc().nullsLast()),
	uniqueIndex("oauth_access_tokens_token_key").using("btree", table.token.asc().nullsLast()),
	index("oauth_access_tokens_user_id_idx").using("btree", table.userId.asc().nullsLast()),
]);

export const oauthClientAssertions = pgTable("oauth_client_assertions", {
	id: text().primaryKey(),
	expiresAt: timestamp("expires_at", { precision: 3 }).notNull(),
});

export const oauthClientResources = pgTable("oauth_client_resources", {
	id: uuid().default(sql`uuidv7()`).primaryKey(),
	clientId: text("client_id").notNull(),
	resourceId: text("resource_id").notNull(),
	metadata: text(),
	createdAt: timestamp("created_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
}, (table) => [
	foreignKey({
		columns: [table.clientId],
		foreignColumns: [oauthClients.clientId],
		name: "oauth_client_resources_client_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	foreignKey({
		columns: [table.resourceId],
		foreignColumns: [oauthResources.identifier],
		name: "oauth_client_resources_resource_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	uniqueIndex("oauth_client_resources_client_id_resource_id_key").using("btree", table.clientId.asc().nullsLast(), table.resourceId.asc().nullsLast()),
	index("oauth_client_resources_resource_id_idx").using("btree", table.resourceId.asc().nullsLast()),
]);

export const oauthClients = pgTable("oauth_clients", {
	id: uuid().default(sql`uuidv7()`).primaryKey(),
	clientId: text("client_id").notNull(),
	clientSecret: text("client_secret"),
	clientDiscoveryId: text("client_discovery_id"),
	disabled: boolean().default(false),
	skipConsent: boolean("skip_consent"),
	enableEndSession: boolean("enable_end_session"),
	subjectType: text("subject_type"),
	scopes: text().array(),
	clientCredentialsScopes: text("client_credentials_scopes").array().default(sql`ARRAY[]`),
	userId: uuid("user_id"),
	createdAt: timestamp("created_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	updatedAt: timestamp("updated_at", { precision: 3 }).notNull(),
	name: text(),
	uri: text(),
	icon: text(),
	contacts: text().array(),
	tos: text(),
	policy: text(),
	softwareId: text("software_id"),
	softwareVersion: text("software_version"),
	softwareStatement: text("software_statement"),
	redirectUris: text("redirect_uris").array(),
	postLogoutRedirectUris: text("post_logout_redirect_uris").array(),
	backchannelLogoutUri: text("backchannel_logout_uri"),
	backchannelLogoutSessionRequired: boolean("backchannel_logout_session_required"),
	tokenEndpointAuthMethod: text("token_endpoint_auth_method"),
	applicationType: text("application_type"),
	jwks: text(),
	jwksUri: text("jwks_uri"),
	grantTypes: text("grant_types").array(),
	responseTypes: text("response_types").array(),
	requirePkce: boolean("require_pkce"),
	dpopBoundAccessTokens: boolean("dpop_bound_access_tokens").default(false),
	referenceId: text("reference_id"),
	metadata: text(),
}, (table) => [
	foreignKey({
		columns: [table.userId],
		foreignColumns: [users.id],
		name: "oauth_clients_user_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	uniqueIndex("oauth_clients_client_id_key").using("btree", table.clientId.asc().nullsLast()),
	index("oauth_clients_user_id_idx").using("btree", table.userId.asc().nullsLast()),
]);

export const oauthConsents = pgTable("oauth_consents", {
	id: uuid().default(sql`uuidv7()`).primaryKey(),
	clientId: text("client_id").notNull(),
	userId: uuid("user_id"),
	referenceId: text("reference_id"),
	resources: text().array(),
	requestedUserInfoClaims: text("requested_user_info_claims").array(),
	scopes: text().array(),
	createdAt: timestamp("created_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	updatedAt: timestamp("updated_at", { precision: 3 }).notNull(),
}, (table) => [
	foreignKey({
		columns: [table.clientId],
		foreignColumns: [oauthClients.clientId],
		name: "oauth_consents_client_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	foreignKey({
		columns: [table.userId],
		foreignColumns: [users.id],
		name: "oauth_consents_user_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	index("oauth_consents_client_id_idx").using("btree", table.clientId.asc().nullsLast()),
	index("oauth_consents_user_id_idx").using("btree", table.userId.asc().nullsLast()),
]);

export const oauthRefreshTokens = pgTable("oauth_refresh_tokens", {
	id: uuid().default(sql`uuidv7()`).primaryKey(),
	token: text().notNull(),
	clientId: text("client_id").notNull(),
	sessionId: uuid("session_id"),
	userId: uuid("user_id").notNull(),
	referenceId: text("reference_id"),
	authorizationCodeId: text("authorization_code_id"),
	resources: text().array(),
	requestedUserInfoClaims: text("requested_user_info_claims").array(),
	expiresAt: timestamp("expires_at", { precision: 3 }).notNull(),
	createdAt: timestamp("created_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	revoked: timestamp({ precision: 3 }),
	rotatedAt: timestamp("rotated_at", { precision: 3 }),
	rotationReplayResponse: text("rotation_replay_response"),
	rotationReplayExpiresAt: timestamp("rotation_replay_expires_at", { precision: 3 }),
	authTime: timestamp("auth_time", { precision: 3 }),
	confirmation: text(),
	scopes: text().array(),
}, (table) => [
	foreignKey({
		columns: [table.clientId],
		foreignColumns: [oauthClients.clientId],
		name: "oauth_refresh_tokens_client_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	foreignKey({
		columns: [table.sessionId],
		foreignColumns: [sessions.id],
		name: "oauth_refresh_tokens_session_id_fkey"
	}).onUpdate("cascade").onDelete("set null"),
	foreignKey({
		columns: [table.userId],
		foreignColumns: [users.id],
		name: "oauth_refresh_tokens_user_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	index("oauth_refresh_tokens_authorization_code_id_idx").using("btree", table.authorizationCodeId.asc().nullsLast()),
	index("oauth_refresh_tokens_client_id_idx").using("btree", table.clientId.asc().nullsLast()),
	index("oauth_refresh_tokens_session_id_idx").using("btree", table.sessionId.asc().nullsLast()),
	uniqueIndex("oauth_refresh_tokens_token_key").using("btree", table.token.asc().nullsLast()),
	index("oauth_refresh_tokens_user_id_idx").using("btree", table.userId.asc().nullsLast()),
]);

export const oauthResources = pgTable("oauth_resources", {
	id: uuid().default(sql`uuidv7()`).primaryKey(),
	identifier: text().notNull(),
	name: text().notNull(),
	accessTokenTtl: integer("access_token_ttl"),
	refreshTokenTtl: integer("refresh_token_ttl"),
	signingAlgorithm: text("signing_algorithm"),
	signingKeyId: text("signing_key_id"),
	allowedScopes: text("allowed_scopes").array(),
	customClaims: text("custom_claims"),
	dpopBoundAccessTokensRequired: boolean("dpop_bound_access_tokens_required").default(false),
	disabled: boolean().default(false),
	createdAt: timestamp("created_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	updatedAt: timestamp("updated_at", { precision: 3 }).notNull(),
	policyVersion: integer("policy_version").default(1),
	metadata: text(),
}, (table) => [
	uniqueIndex("oauth_resources_identifier_key").using("btree", table.identifier.asc().nullsLast()),
]);

export const onboardingDrafts = pgTable("onboarding_drafts", {
	id: uuid().default(sql`uuidv7()`).primaryKey(),
	userId: uuid("user_id").notNull(),
	prompt: text().notNull(),
	language: varchar({ length: 10 }).notNull(),
	timeZone: text("time_zone").notNull(),
	status: onboardingDraftStatus().default("understanding").notNull(),
	understanding: jsonb(),
	runId: text("run_id"),
	createdAt: timestamp("created_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	updatedAt: timestamp("updated_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	materialIntent: materialIntent("material_intent"),
	sourceIds: uuid("source_ids").array().default(sql`ARRAY[]`),
	clarifications: jsonb().default([]).notNull(),
	brandHoldId: uuid("brand_hold_id"),
	brandProblemId: uuid("brand_problem_id"),
	organizationId: uuid("organization_id"),
	readerLanguage: varchar("reader_language", { length: 10 }),
}, (table) => [
	foreignKey({
		columns: [table.brandHoldId],
		foreignColumns: [brandHolds.id],
		name: "onboarding_drafts_brand_hold_id_fkey"
	}).onUpdate("cascade").onDelete("set null"),
	foreignKey({
		columns: [table.brandProblemId],
		foreignColumns: [brandProblems.id],
		name: "onboarding_drafts_brand_problem_id_fkey"
	}).onUpdate("cascade").onDelete("set null"),
	foreignKey({
		columns: [table.organizationId],
		foreignColumns: [organizations.id],
		name: "onboarding_drafts_organization_id_fkey"
	}).onUpdate("cascade").onDelete("set null"),
	foreignKey({
		columns: [table.userId],
		foreignColumns: [users.id],
		name: "onboarding_drafts_user_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	index("onboarding_drafts_brand_problem_id_idx").using("btree", table.brandProblemId.asc().nullsLast()).where(sql`(brand_problem_id IS NOT NULL)`),
	index("onboarding_drafts_organization_id_created_at_idx").using("btree", table.organizationId.asc().nullsLast(), table.createdAt.asc().nullsLast()).where(sql`(organization_id IS NOT NULL)`),
	index("onboarding_drafts_user_id_updated_at_idx").using("btree", table.userId.asc().nullsLast(), table.updatedAt.asc().nullsLast()),
]);

export const onboardingMissions = pgTable("onboarding_missions", {
	userId: uuid("user_id").primaryKey(),
	done: text().array().default(sql`ARRAY[]`),
	skipped: text().array().default(sql`ARRAY[]`),
	createdAt: timestamp("created_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	resolvedAt: timestamp("resolved_at", { precision: 3 }),
}, (table) => [
	foreignKey({
		columns: [table.userId],
		foreignColumns: [users.id],
		name: "onboarding_missions_user_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
]);

export const organizations = pgTable("organizations", {
	name: text().notNull(),
	slug: text().notNull(),
	logo: text(),
	createdAt: timestamp("created_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	metadata: text(),
	kind: text().default("brand").notNull(),
	stripeCustomerId: text("stripe_customer_id"),
	id: uuid().default(sql`uuidv7()`).primaryKey(),
	description: text(),
	domain: text(),
	website: text(),
	logoOwedAt: timestamp("logo_owed_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`),
}, (table) => [
	uniqueIndex("organizations_domain_key").using("btree", table.domain.asc().nullsLast()),
	uniqueIndex("organizations_slug_key").using("btree", table.slug.asc().nullsLast()),
]);

export const passkeys = pgTable("passkeys", {
	id: uuid().default(sql`uuidv7()`).primaryKey(),
	name: text(),
	publicKey: text("public_key").notNull(),
	userId: uuid("user_id").notNull(),
	credentialId: text("credential_id").notNull(),
	counter: integer().notNull(),
	deviceType: text("device_type").notNull(),
	backedUp: boolean("backed_up").notNull(),
	transports: text(),
	createdAt: timestamp("created_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`),
	aaguid: text(),
}, (table) => [
	foreignKey({
		columns: [table.userId],
		foreignColumns: [users.id],
		name: "passkeys_user_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	uniqueIndex("passkeys_credential_id_key").using("btree", table.credentialId.asc().nullsLast()),
	index("passkeys_user_id_idx").using("btree", table.userId.asc().nullsLast()),
]);

export const planChangeSnapshots = pgTable("plan_change_snapshots", {
	id: uuid().default(sql`uuidv7()`).primaryKey(),
	changeId: uuid("change_id").notNull(),
	plan: jsonb().notNull(),
	createdAt: timestamp("created_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
}, (table) => [
	foreignKey({
		columns: [table.changeId],
		foreignColumns: [planChanges.id],
		name: "plan_change_snapshots_change_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	uniqueIndex("plan_change_snapshots_change_id_key").using("btree", table.changeId.asc().nullsLast()),
]);

export const planChanges = pgTable("plan_changes", {
	id: uuid().default(sql`uuidv7()`).primaryKey(),
	planId: uuid("plan_id").notNull(),
	kind: text().notNull(),
	status: planChangeStatus().default("applied").notNull(),
	reason: text().notNull(),
	payload: jsonb().default({}).notNull(),
	model: text(),
	promptVersion: text("prompt_version"),
	runId: text("run_id"),
	generatedAt: timestamp("generated_at", { precision: 3 }),
	createdAt: timestamp("created_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
}, (table) => [
	foreignKey({
		columns: [table.planId],
		foreignColumns: [plans.id],
		name: "plan_changes_plan_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	index("plan_changes_plan_id_created_at_idx").using("btree", table.planId.asc().nullsLast(), table.createdAt.asc().nullsLast()),
]);

export const planItems = pgTable("plan_items", {
	id: uuid().default(sql`uuidv7()`).primaryKey(),
	planId: uuid("plan_id").notNull(),
	position: integer().notNull(),
	kind: planItemKind().notNull(),
	status: planItemStatus().default("todo").notNull(),
	lessonId: uuid("lesson_id"),
	chapterId: uuid("chapter_id"),
	skillId: uuid("skill_id"),
	titleSnapshot: text("title_snapshot").notNull(),
	completedAt: timestamp("completed_at", { precision: 3 }),
	createdAt: timestamp("created_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	updatedAt: timestamp("updated_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	lessons: smallint(),
	facts: jsonb(),
	minutes: doublePrecision(),
	stage: smallint(),
}, (table) => [
	foreignKey({
		columns: [table.chapterId],
		foreignColumns: [libraryChapters.id],
		name: "plan_items_chapter_id_fkey"
	}).onUpdate("cascade").onDelete("set null"),
	foreignKey({
		columns: [table.lessonId],
		foreignColumns: [libraryLessons.id],
		name: "plan_items_lesson_id_fkey"
	}).onUpdate("cascade").onDelete("set null"),
	foreignKey({
		columns: [table.planId],
		foreignColumns: [plans.id],
		name: "plan_items_plan_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	foreignKey({
		columns: [table.skillId],
		foreignColumns: [skills.id],
		name: "plan_items_skill_id_fkey"
	}).onUpdate("cascade").onDelete("set null"),
	index("plan_items_chapter_id_idx").using("btree", table.chapterId.asc().nullsLast()),
	index("plan_items_lesson_id_idx").using("btree", table.lessonId.asc().nullsLast()),
	uniqueIndex("plan_items_plan_id_position_key").using("btree", table.planId.asc().nullsLast(), table.position.asc().nullsLast()),
	index("plan_items_skill_id_idx").using("btree", table.skillId.asc().nullsLast()),
]);

export const plans = pgTable("plans", {
	id: uuid().default(sql`uuidv7()`).primaryKey(),
	goalId: uuid("goal_id").notNull(),
	graph: jsonb().default({}).notNull(),
	settings: jsonb().default({}).notNull(),
	version: integer().default(1).notNull(),
	model: text(),
	promptVersion: text("prompt_version"),
	runId: text("run_id"),
	generatedAt: timestamp("generated_at", { precision: 3 }),
	buildFailedAt: timestamp("build_failed_at", { precision: 3 }),
	placementPreparedAt: timestamp("placement_prepared_at", { precision: 3 }),
	noticeWaitUntil: timestamp("notice_wait_until", { precision: 3 }),
	noticeWaitEndedAt: timestamp("notice_wait_ended_at", { precision: 3 }),
	setupTasks: planSetupTask("setup_tasks").array().default(sql`ARRAY[]`),
	createdAt: timestamp("created_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	updatedAt: timestamp("updated_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	inputsKey: text("inputs_key"),
	inputVersion: integer("input_version").default(0).notNull(),
	sourceSkillIds: uuid("source_skill_ids").array().default(sql`ARRAY[]`),
	lessonsAskedAt: timestamp("lessons_asked_at", { precision: 3 }),
	connectionsCheckedAt: timestamp("connections_checked_at", { precision: 3 }),
	lastStage: smallint("last_stage").default(0).notNull(),
}, (table) => [
	foreignKey({
		columns: [table.goalId],
		foreignColumns: [goals.id],
		name: "plans_goal_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	uniqueIndex("plans_goal_id_key").using("btree", table.goalId.asc().nullsLast()),
	index("plans_source_skill_ids_idx").using("gin", table.sourceSkillIds.asc().nullsLast()),
]);

export const productReleases = pgTable("product_releases", {
	id: uuid().default(sql`uuidv7()`).primaryKey(),
	productId: uuid("product_id").notNull(),
	slug: text().notNull(),
	name: text().notNull(),
	normalizedName: text("normalized_name").notNull(),
	version: text(),
	releasedAt: date("released_at"),
	releasedMonthOnly: boolean("released_month_only").default(false).notNull(),
	pageSearchedAt: timestamp("page_searched_at", { precision: 3 }),
	supportEndsAt: date("support_ends_at"),
	sourceId: uuid("source_id"),
	model: text().notNull(),
	promptVersion: text("prompt_version").notNull(),
	runId: text("run_id").notNull(),
	generatedAt: timestamp("generated_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	createdAt: timestamp("created_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	updatedAt: timestamp("updated_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
}, (table) => [
	foreignKey({
		columns: [table.productId],
		foreignColumns: [products.id],
		name: "product_releases_product_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	foreignKey({
		columns: [table.sourceId],
		foreignColumns: [sources.id],
		name: "product_releases_source_id_fkey"
	}).onUpdate("cascade").onDelete("set null"),
	uniqueIndex("product_releases_product_id_normalized_name_key").using("btree", table.productId.asc().nullsLast(), table.normalizedName.asc().nullsLast()),
	uniqueIndex("product_releases_product_id_slug_key").using("btree", table.productId.asc().nullsLast(), table.slug.asc().nullsLast()),
	index("product_releases_source_id_idx").using("btree", table.sourceId.asc().nullsLast()),
]);

export const products = pgTable("products", {
	id: uuid().default(sql`uuidv7()`).primaryKey(),
	organizationId: uuid("organization_id").notNull(),
	slug: text().notNull(),
	name: text().notNull(),
	normalizedName: text("normalized_name").notNull(),
	aliases: text().array().default(sql`ARRAY[]`),
	website: text().notNull(),
	websiteSourceId: uuid("website_source_id"),
	docsSourceId: uuid("docs_source_id"),
	description: text().notNull(),
	imageUrl: text("image_url"),
	releasesSourceId: uuid("releases_source_id"),
	releasesHash: text("releases_hash"),
	unreadableReleasesHash: text("unreadable_releases_hash"),
	model: text().notNull(),
	promptVersion: text("prompt_version").notNull(),
	runId: text("run_id").notNull(),
	generatedAt: timestamp("generated_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	createdAt: timestamp("created_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	updatedAt: timestamp("updated_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	archivedAt: timestamp("archived_at", { precision: 3 }),
	customersKnow: text("customers_know"),
}, (table) => [
	foreignKey({
		columns: [table.docsSourceId],
		foreignColumns: [sources.id],
		name: "products_docs_source_id_fkey"
	}).onUpdate("cascade").onDelete("set null"),
	foreignKey({
		columns: [table.organizationId],
		foreignColumns: [organizations.id],
		name: "products_organization_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	foreignKey({
		columns: [table.releasesSourceId],
		foreignColumns: [sources.id],
		name: "products_releases_source_id_fkey"
	}).onUpdate("cascade").onDelete("set null"),
	foreignKey({
		columns: [table.websiteSourceId],
		foreignColumns: [sources.id],
		name: "products_website_source_id_fkey"
	}).onUpdate("cascade").onDelete("set null"),
	index("products_aliases_idx").using("gin", table.aliases.asc().nullsLast()),
	index("products_docs_source_id_idx").using("btree", table.docsSourceId.asc().nullsLast()),
	index("products_normalized_name_idx").using("btree", table.normalizedName.asc().nullsLast()),
	uniqueIndex("products_organization_id_normalized_name_key").using("btree", table.organizationId.asc().nullsLast(), table.normalizedName.asc().nullsLast()),
	uniqueIndex("products_organization_id_slug_key").using("btree", table.organizationId.asc().nullsLast(), table.slug.asc().nullsLast()),
	index("products_releases_source_id_idx").using("btree", table.releasesSourceId.asc().nullsLast()),
	index("products_website_source_id_idx").using("btree", table.websiteSourceId.asc().nullsLast()),
]);

export const profileAnswers = pgTable("profile_answers", {
	id: uuid().default(sql`uuidv7()`).primaryKey(),
	userId: uuid("user_id").notNull(),
	question: profileQuestion().notNull(),
	version: integer().notNull(),
	outcome: profileAnswerOutcome().notNull(),
	answeredAt: timestamp("answered_at", { precision: 3 }).notNull(),
	origin: memoryOrigin().default("said").notNull(),
}, (table) => [
	foreignKey({
		columns: [table.userId],
		foreignColumns: [users.id],
		name: "profile_answers_user_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	uniqueIndex("profile_answers_user_id_question_key").using("btree", table.userId.asc().nullsLast(), table.question.asc().nullsLast()),
]);

export const pronunciationReviews = pgTable("pronunciation_reviews", {
	id: uuid().default(sql`uuidv7()`).primaryKey(),
	userId: uuid("user_id").notNull(),
	wordId: uuid("word_id").notNull(),
	language: varchar({ length: 10 }).notNull(),
	userLanguage: varchar("user_language", { length: 10 }).notNull(),
	stage: smallint().default(0).notNull(),
	dueAt: timestamp("due_at", { precision: 3 }),
	lastReviewedAt: timestamp("last_reviewed_at", { precision: 3 }),
	createdAt: timestamp("created_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	updatedAt: timestamp("updated_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	sentenceId: uuid("sentence_id"),
}, (table) => [
	foreignKey({
		columns: [table.sentenceId],
		foreignColumns: [sentences.id],
		name: "pronunciation_reviews_sentence_id_fkey"
	}).onUpdate("cascade").onDelete("set null"),
	foreignKey({
		columns: [table.userId],
		foreignColumns: [users.id],
		name: "pronunciation_reviews_user_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	foreignKey({
		columns: [table.wordId],
		foreignColumns: [words.id],
		name: "pronunciation_reviews_word_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	index("pronunciation_reviews_sentence_id_idx").using("btree", table.sentenceId.asc().nullsLast()),
	index("pronunciation_reviews_user_id_language_due_at_idx").using("btree", table.userId.asc().nullsLast(), table.language.asc().nullsLast(), table.dueAt.asc().nullsLast()),
	uniqueIndex("pronunciation_reviews_user_id_word_id_key").using("btree", table.userId.asc().nullsLast(), table.wordId.asc().nullsLast()),
	index("pronunciation_reviews_word_id_idx").using("btree", table.wordId.asc().nullsLast()),
]);

export const rateLimits = pgTable("rate_limits", {
	key: text().notNull(),
	count: integer().notNull(),
	lastRequest: bigint("last_request", { mode: 'number' }).notNull(),
	id: uuid().default(sql`uuidv7()`).primaryKey(),
}, (table) => [
	uniqueIndex("rate_limits_key_key").using("btree", table.key.asc().nullsLast()),
]);

export const restoreKeys = pgTable("restore_keys", {
	id: text().primaryKey(),
	publicKey: customType({ dataType: () => 'bytea' })("public_key").notNull(),
	sessionId: uuid("session_id").notNull(),
	createdAt: timestamp("created_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
}, (table) => [
	foreignKey({
		columns: [table.sessionId],
		foreignColumns: [sessions.id],
		name: "restore_keys_session_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	uniqueIndex("restore_keys_session_id_key").using("btree", table.sessionId.asc().nullsLast()),
]);

export const savedLessons = pgTable("saved_lessons", {
	id: uuid().default(sql`uuidv7()`).primaryKey(),
	userId: uuid("user_id").notNull(),
	lessonId: uuid("lesson_id").notNull(),
	title: text().notNull(),
	goalId: uuid("goal_id").notNull(),
	createdAt: timestamp("created_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
}, (table) => [
	foreignKey({
		columns: [table.userId],
		foreignColumns: [users.id],
		name: "saved_lessons_user_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	uniqueIndex("saved_lessons_user_id_lesson_id_key").using("btree", table.userId.asc().nullsLast(), table.lessonId.asc().nullsLast()),
]);

export const savedMindMaps = pgTable("saved_mind_maps", {
	id: uuid().default(sql`uuidv7()`).primaryKey(),
	userId: uuid("user_id").notNull(),
	kind: savedMindMapKind().notNull(),
	targetId: uuid("target_id").notNull(),
	title: text().notNull(),
	goalId: uuid("goal_id").notNull(),
	createdAt: timestamp("created_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
}, (table) => [
	foreignKey({
		columns: [table.userId],
		foreignColumns: [users.id],
		name: "saved_mind_maps_user_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	uniqueIndex("saved_mind_maps_user_id_kind_target_id_key").using("btree", table.userId.asc().nullsLast(), table.kind.asc().nullsLast(), table.targetId.asc().nullsLast()),
]);

export const sentences = pgTable("sentences", {
	targetLanguage: varchar("target_language", { length: 10 }).notNull(),
	sentence: text().notNull(),
	romanization: text(),
	createdAt: timestamp("created_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	updatedAt: timestamp("updated_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	audioUrl: text("audio_url"),
	id: uuid().default(sql`uuidv7()`).primaryKey(),
	organizationId: uuid("organization_id").notNull(),
	audioGeneratedAt: timestamp("audio_generated_at", { precision: 3 }),
	audioModel: text("audio_model"),
	audioPromptVersion: text("audio_prompt_version"),
	audioRunId: text("audio_run_id"),
	generatedAt: timestamp("generated_at", { precision: 3 }),
	model: text(),
	promptVersion: text("prompt_version"),
	runId: text("run_id"),
	audioFailures: integer("audio_failures").default(0).notNull(),
}, (table) => [
	foreignKey({
		columns: [table.organizationId],
		foreignColumns: [organizations.id],
		name: "sentences_organization_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	uniqueIndex("sentences_organization_id_target_language_sentence_key").using("btree", table.organizationId.asc().nullsLast(), table.targetLanguage.asc().nullsLast(), table.sentence.asc().nullsLast()),
]);

export const sessions = pgTable("sessions", {
	expiresAt: timestamp("expires_at", { precision: 3 }).notNull(),
	token: text().notNull(),
	createdAt: timestamp("created_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	updatedAt: timestamp("updated_at", { precision: 3 }).notNull(),
	ipAddress: text("ip_address"),
	userAgent: text("user_agent"),
	id: uuid().default(sql`uuidv7()`).primaryKey(),
	userId: uuid("user_id").notNull(),
	impersonatedBy: uuid("impersonated_by"),
	activeOrganizationId: uuid("active_organization_id"),
}, (table) => [
	foreignKey({
		columns: [table.userId],
		foreignColumns: [users.id],
		name: "sessions_user_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	uniqueIndex("sessions_token_key").using("btree", table.token.asc().nullsLast()),
	index("sessions_user_id_idx").using("btree", table.userId.asc().nullsLast()),
]);

export const skillOutlineAsks = pgTable("skill_outline_asks", {
	goalId: uuid("goal_id").notNull(),
	skillId: uuid("skill_id").notNull(),
	askedAt: timestamp("asked_at", { precision: 3 }).notNull(),
}, (table) => [
	primaryKey({ columns: [table.goalId, table.skillId], name: "skill_outline_asks_pkey"}),
	foreignKey({
		columns: [table.goalId],
		foreignColumns: [goals.id],
		name: "skill_outline_asks_goal_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
]);

export const skillPrerequisites = pgTable("skill_prerequisites", {
	skillId: uuid("skill_id").notNull(),
	prerequisiteId: uuid("prerequisite_id").notNull(),
	createdAt: timestamp("created_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
}, (table) => [
	primaryKey({ columns: [table.skillId, table.prerequisiteId], name: "skill_prerequisites_pkey"}),
	foreignKey({
		columns: [table.prerequisiteId],
		foreignColumns: [skills.id],
		name: "skill_prerequisites_prerequisite_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	foreignKey({
		columns: [table.skillId],
		foreignColumns: [skills.id],
		name: "skill_prerequisites_skill_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	index("skill_prerequisites_prerequisite_id_idx").using("btree", table.prerequisiteId.asc().nullsLast()),
]);

export const skills = pgTable("skills", {
	id: uuid().default(sql`uuidv7()`).primaryKey(),
	language: varchar({ length: 10 }).notNull(),
	targetLanguage: varchar("target_language", { length: 10 }),
	identityKey: text("identity_key").notNull(),
	name: text().notNull(),
	normalizedName: text("normalized_name").notNull(),
	description: text().notNull(),
	example: text(),
	level: courseLevel(),
	mergedIntoId: uuid("merged_into_id"),
	visibility: libraryVisibility().default("public").notNull(),
	ownerId: uuid("owner_id"),
	model: text().notNull(),
	promptVersion: text("prompt_version").notNull(),
	runId: text("run_id").notNull(),
	generatedAt: timestamp("generated_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	createdAt: timestamp("created_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	updatedAt: timestamp("updated_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	isQuantitative: boolean("is_quantitative"),
	cefrLevel: cefrLevel("cefr_level"),
	cefrAttempts: smallint("cefr_attempts").default(0).notNull(),
	cefrClaimedAt: timestamp("cefr_claimed_at", { precision: 3 }),
	cefrRunId: text("cefr_run_id"),
	country: varchar({ length: 2 }),
	mainMode: skillMainMode("main_mode"),
	audience: contentAudience(),
	organizationId: uuid("organization_id"),
}, (table) => [
	foreignKey({
		columns: [table.mergedIntoId],
		foreignColumns: [table.id],
		name: "skills_merged_into_id_fkey"
	}).onUpdate("cascade").onDelete("set null"),
	foreignKey({
		columns: [table.organizationId],
		foreignColumns: [organizations.id],
		name: "skills_organization_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	foreignKey({
		columns: [table.ownerId],
		foreignColumns: [users.id],
		name: "skills_owner_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	uniqueIndex("skills_language_identity_key_key").using("btree", table.language.asc().nullsLast(), table.identityKey.asc().nullsLast()),
	index("skills_language_normalized_name_idx").using("btree", table.language.asc().nullsLast(), table.normalizedName.asc().nullsLast()),
	index("skills_merged_into_id_idx").using("btree", table.mergedIntoId.asc().nullsLast()),
	index("skills_organization_id_idx").using("btree", table.organizationId.asc().nullsLast()).where(sql`(organization_id IS NOT NULL)`),
	index("skills_owner_id_idx").using("btree", table.ownerId.asc().nullsLast()),
	index("skills_search_idx").using("gin", sql`library_search_vector((language)::text, ARRAY[name, normalized_name, description])`),
]);

export const sourceChangeNotices = pgTable("source_change_notices", {
	id: uuid().default(sql`uuidv7()`).primaryKey(),
	sourceId: uuid("source_id").notNull(),
	examBlueprintId: uuid("exam_blueprint_id"),
	language: varchar({ length: 10 }).notNull(),
	message: text().notNull(),
	fields: text().array(),
	previousHash: text("previous_hash").notNull(),
	contentHash: text("content_hash").notNull(),
	model: text().notNull(),
	promptVersion: text("prompt_version").notNull(),
	runId: text("run_id").notNull(),
	generatedAt: timestamp("generated_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	createdAt: timestamp("created_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
}, (table) => [
	foreignKey({
		columns: [table.examBlueprintId],
		foreignColumns: [examBlueprints.id],
		name: "source_change_notices_exam_blueprint_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	foreignKey({
		columns: [table.sourceId],
		foreignColumns: [sources.id],
		name: "source_change_notices_source_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	index("source_change_notices_exam_blueprint_id_created_at_idx").using("btree", table.examBlueprintId.asc().nullsLast(), table.createdAt.asc().nullsLast()),
	index("source_change_notices_source_id_created_at_idx").using("btree", table.sourceId.asc().nullsLast(), table.createdAt.asc().nullsLast()),
]);

export const sourceLookups = pgTable("source_lookups", {
	id: uuid().default(sql`uuidv7()`).primaryKey(),
	kind: sourceLookupKind().notNull(),
	issuer: text().notNull(),
	language: varchar({ length: 10 }).notNull(),
	name: text().notNull(),
	sourceId: uuid("source_id"),
	searchPlan: jsonb("search_plan"),
	checkedAt: timestamp("checked_at", { precision: 3 }).notNull(),
	createdAt: timestamp("created_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	updatedAt: timestamp("updated_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
}, (table) => [
	foreignKey({
		columns: [table.sourceId],
		foreignColumns: [sources.id],
		name: "source_lookups_source_id_fkey"
	}).onUpdate("cascade").onDelete("set null"),
	uniqueIndex("source_lookups_kind_issuer_language_name_key").using("btree", table.kind.asc().nullsLast(), table.issuer.asc().nullsLast(), table.language.asc().nullsLast(), table.name.asc().nullsLast()),
	index("source_lookups_source_id_idx").using("btree", table.sourceId.asc().nullsLast()),
]);

export const sourceRedirects = pgTable("source_redirects", {
	fromId: uuid("from_id").primaryKey(),
	toId: uuid("to_id").notNull(),
	userId: uuid("user_id").notNull(),
	createdAt: timestamp("created_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
}, (table) => [
	foreignKey({
		columns: [table.toId],
		foreignColumns: [sources.id],
		name: "source_redirects_to_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	foreignKey({
		columns: [table.userId],
		foreignColumns: [users.id],
		name: "source_redirects_user_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	index("source_redirects_to_id_idx").using("btree", table.toId.asc().nullsLast()),
	index("source_redirects_user_id_idx").using("btree", table.userId.asc().nullsLast()),
]);

export const sourceUploads = pgTable("source_uploads", {
	id: uuid().primaryKey(),
	userId: uuid("user_id").notNull(),
	sourceId: uuid("source_id").notNull(),
	createdAt: timestamp("created_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
}, (table) => [
	foreignKey({
		columns: [table.sourceId],
		foreignColumns: [sources.id],
		name: "source_uploads_source_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	foreignKey({
		columns: [table.userId],
		foreignColumns: [users.id],
		name: "source_uploads_user_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	index("source_uploads_source_id_idx").using("btree", table.sourceId.asc().nullsLast()),
	index("source_uploads_user_id_idx").using("btree", table.userId.asc().nullsLast()),
]);

export const sources = pgTable("sources", {
	id: uuid().default(sql`uuidv7()`).primaryKey(),
	language: varchar({ length: 10 }).notNull(),
	identityKey: text("identity_key").notNull(),
	kind: sourceKind().notNull(),
	visibility: libraryVisibility().default("public").notNull(),
	ownerId: uuid("owner_id"),
	url: text(),
	title: text().notNull(),
	publisher: text(),
	mimeType: text("mime_type"),
	blobUrl: text("blob_url"),
	contentHash: text("content_hash").notNull(),
	fetchedAt: timestamp("fetched_at", { precision: 3 }).notNull(),
	validUntil: timestamp("valid_until", { precision: 3 }),
	nextCheckAt: timestamp("next_check_at", { precision: 3 }),
	extractedText: text("extracted_text"),
	structure: jsonb(),
	reusePolicy: jsonb("reuse_policy"),
	createdAt: timestamp("created_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	updatedAt: timestamp("updated_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	noticeFailures: integer("notice_failures").default(0).notNull(),
	unnoticedChangedAt: timestamp("unnoticed_changed_at", { precision: 3 }),
	unnoticedChanges: text("unnoticed_changes"),
	unnoticedFromHash: text("unnoticed_from_hash"),
	unnoticedRevision: integer("unnoticed_revision").default(0).notNull(),
	readVersion: integer("read_version").default(0).notNull(),
	readState: sourceReadState("read_state"),
	hasReadableText: boolean("has_readable_text").notNull().generatedAlwaysAs(sql`COALESCE((regexp_replace((extracted_text COLLATE pg_unicode_fast), '\\[illegible\\]'::text, ''::text, 'gi'::text) ~ '[[:alnum:]]'::text), false)`),
	replacedById: uuid("replaced_by_id"),
	organizationId: uuid("organization_id"),
}, (table) => [
	foreignKey({
		columns: [table.organizationId],
		foreignColumns: [organizations.id],
		name: "sources_organization_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	foreignKey({
		columns: [table.ownerId],
		foreignColumns: [users.id],
		name: "sources_owner_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	foreignKey({
		columns: [table.replacedById],
		foreignColumns: [table.id],
		name: "sources_replaced_by_id_fkey"
	}).onUpdate("cascade").onDelete("set null"),
	index("sources_content_hash_idx").using("btree", table.contentHash.asc().nullsLast()),
	uniqueIndex("sources_language_identity_key_key").using("btree", table.language.asc().nullsLast(), table.identityKey.asc().nullsLast()),
	index("sources_next_check_at_idx").using("btree", table.nextCheckAt.asc().nullsLast()),
	index("sources_organization_id_idx").using("btree", table.organizationId.asc().nullsLast()).where(sql`(organization_id IS NOT NULL)`),
	index("sources_owner_id_idx").using("btree", table.ownerId.asc().nullsLast()),
	index("sources_replaced_by_id_idx").using("btree", table.replacedById.asc().nullsLast()),
	index("sources_search_idx").using("gin", sql`library_search_vector((language)::text, ARRAY[title, publisher, url])`),
	index("sources_unnoticed_changed_at_idx").using("btree", table.unnoticedChangedAt.asc().nullsLast()),
]);

export const spokenTakes = pgTable("spoken_takes", {
	id: uuid().primaryKey(),
	userId: uuid("user_id").notNull(),
	surface: spokenTakeSurface().notNull(),
	questionId: uuid("question_id").notNull(),
	lessonId: uuid("lesson_id"),
	practiceBlockId: uuid("practice_block_id"),
	roundId: uuid("round_id"),
	context: jsonb().notNull(),
	audioSha256: char("audio_sha256", { length: 64 }).notNull(),
	mediaType: varchar("media_type", { length: 64 }).notNull(),
	language: varchar({ length: 10 }).notNull(),
	userLanguage: varchar("user_language", { length: 10 }).notNull(),
	targetText: text("target_text").notNull(),
	focusWord: text("focus_word"),
	transcript: text().notNull(),
	words: jsonb().notNull(),
	disputedAt: timestamp("disputed_at", { precision: 3 }),
	sharedAt: timestamp("shared_at", { precision: 3 }),
	recordingUrl: text("recording_url"),
	label: spokenTakeLabel(),
	flaggedWords: text("flagged_words").array().default(sql`ARRAY[]`),
	unscoredWords: text("unscored_words").array().default(sql`ARRAY[]`),
	labeledAt: timestamp("labeled_at", { precision: 3 }),
	labeledById: uuid("labeled_by_id"),
	createdAt: timestamp("created_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	recordingPath: text("recording_path"),
}, (table) => [
	foreignKey({
		columns: [table.labeledById],
		foreignColumns: [users.id],
		name: "spoken_takes_labeled_by_id_fkey"
	}).onUpdate("cascade").onDelete("set null"),
	foreignKey({
		columns: [table.userId],
		foreignColumns: [users.id],
		name: "spoken_takes_user_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	index("spoken_takes_disputed_at_created_at_idx").using("btree", table.disputedAt.asc().nullsLast(), table.createdAt.asc().nullsLast()),
	index("spoken_takes_labeled_by_id_idx").using("btree", table.labeledById.asc().nullsLast()),
	index("spoken_takes_user_id_surface_idx").using("btree", table.userId.asc().nullsLast(), table.surface.asc().nullsLast()),
]);

export const staffJobItems = pgTable("staff_job_items", {
	jobId: uuid("job_id").notNull(),
	targetId: uuid("target_id").notNull(),
	position: integer().notNull(),
	status: staffJobItemStatus().default("queued").notNull(),
	lane: integer(),
	reason: text(),
	source: text(),
	costUsd: doublePrecision("cost_usd"),
}, (table) => [
	primaryKey({ columns: [table.jobId, table.targetId], name: "staff_job_items_pkey"}),
	foreignKey({
		columns: [table.jobId],
		foreignColumns: [staffJobs.id],
		name: "staff_job_items_job_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	index("staff_job_items_job_id_status_position_idx").using("btree", table.jobId.asc().nullsLast(), table.status.asc().nullsLast(), table.position.asc().nullsLast()),
]);

export const staffJobs = pgTable("staff_jobs", {
	id: uuid().default(sql`uuidv7()`).primaryKey(),
	proposerId: uuid("proposer_id").notNull(),
	key: text().notNull(),
	endedAt: timestamp("ended_at", { precision: 3 }),
	createdAt: timestamp("created_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
});

export const stepExampleLines = pgTable("step_example_lines", {
	id: uuid().default(sql`uuidv7()`).primaryKey(),
	userId: uuid("user_id").notNull(),
	stepId: uuid("step_id").notNull(),
	text: text(),
	contextKey: text("context_key").notNull(),
	model: text().notNull(),
	promptVersion: text("prompt_version").notNull(),
	runId: text("run_id").notNull(),
	generatedAt: timestamp("generated_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	createdAt: timestamp("created_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	updatedAt: timestamp("updated_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
}, (table) => [
	foreignKey({
		columns: [table.stepId],
		foreignColumns: [librarySteps.id],
		name: "step_example_lines_step_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	foreignKey({
		columns: [table.userId],
		foreignColumns: [users.id],
		name: "step_example_lines_user_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	index("step_example_lines_step_id_idx").using("btree", table.stepId.asc().nullsLast()),
	uniqueIndex("step_example_lines_user_id_step_id_key").using("btree", table.userId.asc().nullsLast(), table.stepId.asc().nullsLast()),
]);

export const studyReminders = pgTable("study_reminders", {
	id: uuid().default(sql`uuidv7()`).primaryKey(),
	userId: uuid("user_id").notNull(),
	time: varchar({ length: 5 }).notNull(),
	locale: varchar({ length: 10 }).notNull(),
	emailOn: boolean("email_on").default(false).notNull(),
	pushOn: boolean("push_on").default(false).notNull(),
	pushToken: text("push_token"),
	pushPlatform: pushPlatform("push_platform"),
	pushLabel: text("push_label"),
	offeredAt: timestamp("offered_at", { precision: 3 }),
	enabledAt: timestamp("enabled_at", { precision: 3 }),
	processedOn: date("processed_on"),
	createdAt: timestamp("created_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	updatedAt: timestamp("updated_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	pushSessionId: uuid("push_session_id"),
}, (table) => [
	foreignKey({
		columns: [table.pushSessionId],
		foreignColumns: [sessions.id],
		name: "study_reminders_push_session_id_fkey"
	}).onUpdate("cascade").onDelete("set null"),
	foreignKey({
		columns: [table.userId],
		foreignColumns: [users.id],
		name: "study_reminders_user_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	index("study_reminders_push_session_id_idx").using("btree", table.pushSessionId.asc().nullsLast()),
	uniqueIndex("study_reminders_push_token_key").using("btree", table.pushToken.asc().nullsLast()),
	uniqueIndex("study_reminders_user_id_key").using("btree", table.userId.asc().nullsLast()),
]);

export const studySessionBlocks = pgTable("study_session_blocks", {
	id: uuid().default(sql`uuidv7()`).primaryKey(),
	sessionId: uuid("session_id").notNull(),
	position: smallint().notNull(),
	kind: studyBlockKind().notNull(),
	status: studyBlockStatus().default("active").notNull(),
	lessonId: uuid("lesson_id"),
	payload: jsonb().default({}).notNull(),
	canDo: text("can_do"),
	estimatedMinutes: smallint("estimated_minutes"),
	brainPower: integer("brain_power").default(0).notNull(),
	startedAt: timestamp("started_at", { precision: 3 }),
	completedAt: timestamp("completed_at", { precision: 3 }),
	createdAt: timestamp("created_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	updatedAt: timestamp("updated_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	finishedOn: date("finished_on"),
	mistakesPlanId: uuid("mistakes_plan_id"),
	mistakesStage: smallint("mistakes_stage"),
}, (table) => [
	foreignKey({
		columns: [table.lessonId],
		foreignColumns: [libraryLessons.id],
		name: "study_session_blocks_lesson_id_fkey"
	}).onUpdate("cascade").onDelete("set null"),
	foreignKey({
		columns: [table.sessionId],
		foreignColumns: [studySessions.id],
		name: "study_session_blocks_session_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	index("study_session_blocks_lesson_id_idx").using("btree", table.lessonId.asc().nullsLast()),
	uniqueIndex("study_session_blocks_mistakes_plan_id_mistakes_stage_key").using("btree", table.mistakesPlanId.asc().nullsLast(), table.mistakesStage.asc().nullsLast()),
	uniqueIndex("study_session_blocks_session_id_position_key").using("btree", table.sessionId.asc().nullsLast(), table.position.asc().nullsLast()),
]);

export const studySessions = pgTable("study_sessions", {
	id: uuid().default(sql`uuidv7()`).primaryKey(),
	userId: uuid("user_id").notNull(),
	goalId: uuid("goal_id"),
	localDate: date("local_date").notNull(),
	createdAt: timestamp("created_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	updatedAt: timestamp("updated_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	missions: jsonb().default({}).notNull(),
	reviewClaimedAt: timestamp("review_claimed_at", { precision: 3 }),
}, (table) => [
	foreignKey({
		columns: [table.goalId],
		foreignColumns: [goals.id],
		name: "study_sessions_goal_id_fkey"
	}).onUpdate("cascade").onDelete("set null"),
	foreignKey({
		columns: [table.userId],
		foreignColumns: [users.id],
		name: "study_sessions_user_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	index("study_sessions_goal_id_idx").using("btree", table.goalId.asc().nullsLast()),
	uniqueIndex("study_sessions_user_id_goal_id_local_date_key").using("btree", table.userId.asc().nullsLast(), table.goalId.asc().nullsLast(), table.localDate.asc().nullsLast()),
	index("study_sessions_user_id_local_date_idx").using("btree", table.userId.asc().nullsLast(), table.localDate.asc().nullsLast()),
]);

export const subscriptions = pgTable("subscriptions", {
	plan: text().notNull(),
	stripeCustomerId: text("stripe_customer_id"),
	stripeSubscriptionId: text("stripe_subscription_id"),
	status: text().default("incomplete"),
	periodStart: timestamp("period_start", { precision: 3 }),
	periodEnd: timestamp("period_end", { precision: 3 }),
	trialStart: timestamp("trial_start", { precision: 3 }),
	trialEnd: timestamp("trial_end", { precision: 3 }),
	cancelAtPeriodEnd: boolean("cancel_at_period_end").default(false),
	seats: integer(),
	cancelAt: timestamp("cancel_at", { precision: 3 }),
	canceledAt: timestamp("canceled_at", { precision: 3 }),
	endedAt: timestamp("ended_at", { precision: 3 }),
	billingInterval: text("billing_interval"),
	stripeScheduleId: text("stripe_schedule_id"),
	id: uuid().default(sql`uuidv7()`).primaryKey(),
	referenceId: uuid("reference_id").notNull(),
	provider: subscriptionProvider().default("stripe").notNull(),
	providerEnvironment: text("provider_environment"),
	providerEventId: text("provider_event_id"),
	providerProductId: text("provider_product_id"),
	providerSignedAt: timestamp("provider_signed_at", { precision: 3 }),
	providerSubscriptionId: text("provider_subscription_id"),
	providerTransactionId: text("provider_transaction_id"),
	userId: uuid("user_id"),
	providerAcknowledged: boolean("provider_acknowledged"),
}, (table) => [
	foreignKey({
		columns: [table.userId],
		foreignColumns: [users.id],
		name: "subscriptions_user_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	uniqueIndex("subscriptions_provider_provider_subscription_id_key").using("btree", table.provider.asc().nullsLast(), table.providerSubscriptionId.asc().nullsLast()),
	index("subscriptions_reference_id_idx").using("btree", table.referenceId.asc().nullsLast()),
	index("subscriptions_status_idx").using("btree", table.status.asc().nullsLast()),
	index("subscriptions_user_id_idx").using("btree", table.userId.asc().nullsLast()),
check("subscriptions_apple_provider_subscription_id_check", sql`((provider <> 'apple'::"SubscriptionProvider") OR (provider_subscription_id IS NOT NULL))) NOT VALI`),check("subscriptions_apple_user_id_check", sql`((provider <> 'apple'::"SubscriptionProvider") OR (user_id IS NOT NULL))`),check("subscriptions_google_provider_subscription_id_check", sql`((provider <> 'google'::"SubscriptionProvider") OR (provider_subscription_id IS NOT NULL))`),check("subscriptions_google_user_id_check", sql`((provider <> 'google'::"SubscriptionProvider") OR (user_id IS NOT NULL))`),check("subscriptions_user_reference_matches_check", sql`((user_id IS NULL) OR (user_id = reference_id))`),]);

export const targetCutoffs = pgTable("target_cutoffs", {
	id: uuid().default(sql`uuidv7()`).primaryKey(),
	examBlueprintId: uuid("exam_blueprint_id").notNull(),
	targetKey: text("target_key").notNull(),
	year: smallint().notNull(),
	status: targetCutoffStatus().notNull(),
	score: doublePrecision(),
	edition: text(),
	quota: text(),
	sourceUrl: text("source_url"),
	sourceTitle: text("source_title"),
	model: text().notNull(),
	promptVersion: text("prompt_version").notNull(),
	runId: text("run_id").notNull(),
	createdAt: timestamp("created_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	updatedAt: timestamp("updated_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	maxScore: doublePrecision("max_score"),
}, (table) => [
	foreignKey({
		columns: [table.examBlueprintId],
		foreignColumns: [examBlueprints.id],
		name: "target_cutoffs_exam_blueprint_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	uniqueIndex("target_cutoffs_exam_blueprint_id_target_key_year_key").using("btree", table.examBlueprintId.asc().nullsLast(), table.targetKey.asc().nullsLast(), table.year.asc().nullsLast()),
]);

export const teachingChanges = pgTable("teaching_changes", {
	id: uuid().default(sql`uuidv7()`).primaryKey(),
	questionId: uuid("question_id").notNull(),
	userId: uuid("user_id").notNull(),
	goalId: uuid("goal_id").notNull(),
	text: text().notNull(),
	form: text().notNull(),
	figureId: uuid("figure_id"),
	status: teachingChangeStatus().default("proposed").notNull(),
	sayingId: uuid("saying_id"),
	decidedAt: timestamp("decided_at", { precision: 3 }),
	createdAt: timestamp("created_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
}, (table) => [
	foreignKey({
		columns: [table.figureId],
		foreignColumns: [tutorFigures.id],
		name: "teaching_changes_figure_id_fkey"
	}).onUpdate("cascade").onDelete("set null"),
	foreignKey({
		columns: [table.goalId],
		foreignColumns: [goals.id],
		name: "teaching_changes_goal_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	foreignKey({
		columns: [table.questionId],
		foreignColumns: [lessonQuestions.id],
		name: "teaching_changes_question_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	foreignKey({
		columns: [table.sayingId],
		foreignColumns: [learnerSayings.id],
		name: "teaching_changes_saying_id_fkey"
	}).onUpdate("cascade").onDelete("set null"),
	foreignKey({
		columns: [table.userId],
		foreignColumns: [users.id],
		name: "teaching_changes_user_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	index("teaching_changes_figure_id_idx").using("btree", table.figureId.asc().nullsLast()),
	index("teaching_changes_goal_id_idx").using("btree", table.goalId.asc().nullsLast()),
	uniqueIndex("teaching_changes_question_id_key").using("btree", table.questionId.asc().nullsLast()),
	index("teaching_changes_saying_id_idx").using("btree", table.sayingId.asc().nullsLast()),
	index("teaching_changes_user_id_idx").using("btree", table.userId.asc().nullsLast()),
]);

export const testOutClaims = pgTable("test_out_claims", {
	key: text().primaryKey(),
	userId: uuid("user_id").notNull(),
	createdAt: timestamp("created_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
}, (table) => [
	foreignKey({
		columns: [table.userId],
		foreignColumns: [users.id],
		name: "test_out_claims_user_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	index("test_out_claims_user_id_idx").using("btree", table.userId.asc().nullsLast()),
]);

export const testOuts = pgTable("test_outs", {
	id: uuid().default(sql`uuidv7()`).primaryKey(),
	userId: uuid("user_id").notNull(),
	goalId: uuid("goal_id").notNull(),
	chapterId: uuid("chapter_id"),
	level: cefrLevel(),
	questions: jsonb().default([]).notNull(),
	createdAt: timestamp("created_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	finishedAt: timestamp("finished_at", { precision: 3 }),
}, (table) => [
	foreignKey({
		columns: [table.goalId],
		foreignColumns: [goals.id],
		name: "test_outs_goal_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	foreignKey({
		columns: [table.userId],
		foreignColumns: [users.id],
		name: "test_outs_user_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	index("test_outs_goal_id_finished_at_idx").using("btree", table.goalId.asc().nullsLast(), table.finishedAt.asc().nullsLast()),
	index("test_outs_user_id_idx").using("btree", table.userId.asc().nullsLast()),
]);

export const tutorFigures = pgTable("tutor_figures", {
	id: uuid().default(sql`uuidv7()`).primaryKey(),
	stepId: uuid("step_id").notNull(),
	form: text().notNull(),
	status: tutorFigureStatus().default("drawing").notNull(),
	content: jsonb(),
	model: text(),
	promptVersion: text("prompt_version"),
	runId: text("run_id"),
	generatedAt: timestamp("generated_at", { precision: 3 }),
	createdAt: timestamp("created_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	updatedAt: timestamp("updated_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
}, (table) => [
	foreignKey({
		columns: [table.stepId],
		foreignColumns: [librarySteps.id],
		name: "tutor_figures_step_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	uniqueIndex("tutor_figures_step_id_form_key").using("btree", table.stepId.asc().nullsLast(), table.form.asc().nullsLast()),
]);

export const tutorQuestionActivity = pgTable("tutor_question_activity", {
	questionId: uuid("question_id").primaryKey(),
	userId: uuid("user_id").notNull(),
	goalId: uuid("goal_id"),
	conversationId: uuid("conversation_id"),
	askedAt: timestamp("asked_at", { precision: 3 }).notNull(),
}, (table) => [
	foreignKey({
		columns: [table.goalId],
		foreignColumns: [goals.id],
		name: "tutor_question_activity_goal_id_fkey"
	}).onUpdate("cascade").onDelete("set null"),
	foreignKey({
		columns: [table.userId],
		foreignColumns: [users.id],
		name: "tutor_question_activity_user_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	index("tutor_question_activity_conversation_id_idx").using("btree", table.conversationId.asc().nullsLast()),
	index("tutor_question_activity_goal_id_asked_at_idx").using("btree", table.goalId.asc().nullsLast(), table.askedAt.asc().nullsLast()),
	index("tutor_question_activity_user_id_asked_at_idx").using("btree", table.userId.asc().nullsLast(), table.askedAt.asc().nullsLast()),
]);

export const tutorSharedAnswers = pgTable("tutor_shared_answers", {
	id: uuid().default(sql`uuidv7()`).primaryKey(),
	stepId: uuid("step_id").notNull(),
	question: text().notNull(),
	answer: text().notNull(),
	model: text().notNull(),
	promptVersion: text("prompt_version").notNull(),
	runId: text("run_id").notNull(),
	generatedAt: timestamp("generated_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	createdAt: timestamp("created_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	suggestion: lessonScreenSuggestion().notNull(),
}, (table) => [
	foreignKey({
		columns: [table.stepId],
		foreignColumns: [librarySteps.id],
		name: "tutor_shared_answers_step_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	uniqueIndex("tutor_shared_answers_step_id_suggestion_key").using("btree", table.stepId.asc().nullsLast(), table.suggestion.asc().nullsLast()),
]);

export const usageRecords = pgTable("usage_records", {
	id: uuid().default(sql`uuidv7()`).primaryKey(),
	userId: uuid("user_id").notNull(),
	kind: usageKind().notNull(),
	targetId: uuid("target_id").notNull(),
	generated: boolean().default(false).notNull(),
	costMicros: integer("cost_micros").default(0).notNull(),
	seconds: integer().default(0).notNull(),
	createdAt: timestamp("created_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	countedAt: timestamp("counted_at", { precision: 3 }),
	guestSpendMicros: integer("guest_spend_micros"),
	expiresAt: timestamp("expires_at", { precision: 3 }),
	releasedAt: timestamp("released_at", { precision: 3 }),
	tutorRevision: integer("tutor_revision"),
	signings: integer(),
	sponsorOrganizationId: uuid("sponsor_organization_id"),
}, (table) => [
	foreignKey({
		columns: [table.userId],
		foreignColumns: [users.id],
		name: "usage_records_user_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	index("usage_records_target_id_kind_idx").using("btree", table.targetId.asc().nullsLast(), table.kind.asc().nullsLast()),
	index("usage_records_user_id_created_at_idx").using("btree", table.userId.asc().nullsLast(), table.createdAt.asc().nullsLast()),
	index("usage_records_user_id_kind_counted_at_idx").using("btree", table.userId.asc().nullsLast(), table.kind.asc().nullsLast(), table.countedAt.asc().nullsLast()),
	uniqueIndex("usage_records_user_id_kind_target_id_key").using("btree", table.userId.asc().nullsLast(), table.kind.asc().nullsLast(), table.targetId.asc().nullsLast()),
]);

export const userLearningProfiles = pgTable("user_learning_profiles", {
	createdAt: timestamp("created_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	updatedAt: timestamp("updated_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	id: uuid().default(sql`uuidv7()`).primaryKey(),
	userId: uuid("user_id").notNull(),
	activeGoalId: uuid("active_goal_id"),
	buddyGlasses: buddyGlasses("buddy_glasses").default("round").notNull(),
	buddyKind: buddyKind("buddy_kind"),
	buddyName: text("buddy_name"),
	memoryEnabled: boolean("memory_enabled").default(true).notNull(),
	soundsEnabled: boolean("sounds_enabled").default(true).notNull(),
	shareUsageData: boolean("share_usage_data"),
	homeCountry: varchar("home_country", { length: 2 }),
	addressForm: addressForm("address_form"),
	suggestedTools: text("suggested_tools").array().default(sql`ARRAY[]`),
	startRevision: uuid("start_revision"),
	startSourceIds: uuid("start_source_ids").array().default(sql`ARRAY[]`),
	leftHanded: boolean("left_handed").default(false).notNull(),
}, (table) => [
	foreignKey({
		columns: [table.activeGoalId],
		foreignColumns: [goals.id],
		name: "user_learning_profiles_active_goal_id_fkey"
	}).onUpdate("cascade").onDelete("set null"),
	foreignKey({
		columns: [table.userId],
		foreignColumns: [users.id],
		name: "user_learning_profiles_user_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	uniqueIndex("user_learning_profiles_active_goal_id_key").using("btree", table.activeGoalId.asc().nullsLast()),
	uniqueIndex("user_learning_profiles_user_id_key").using("btree", table.userId.asc().nullsLast()),
]);

export const userProgress = pgTable("user_progress", {
	currentEnergy: doublePrecision("current_energy").default(0).notNull(),
	totalBrainPower: bigint("total_brain_power", { mode: 'number' }).default(0).notNull(),
	lastActiveAt: timestamp("last_active_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	id: uuid().default(sql`uuidv7()`).primaryKey(),
	userId: uuid("user_id").notNull(),
}, (table) => [
	foreignKey({
		columns: [table.userId],
		foreignColumns: [users.id],
		name: "user_progress_user_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	uniqueIndex("user_progress_user_id_key").using("btree", table.userId.asc().nullsLast()),
]);

export const users = pgTable("users", {
	name: text().notNull(),
	email: text().notNull(),
	emailVerified: boolean("email_verified").default(false).notNull(),
	image: text(),
	createdAt: timestamp("created_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	updatedAt: timestamp("updated_at", { precision: 3 }).notNull(),
	role: text(),
	banned: boolean().default(false),
	banReason: text("ban_reason"),
	banExpires: timestamp("ban_expires", { precision: 3 }),
	stripeCustomerId: text("stripe_customer_id"),
	username: text(),
	id: uuid().default(sql`uuidv7()`).primaryKey(),
	analyticsDisabled: boolean("analytics_disabled").default(false).notNull(),
	isAnonymous: boolean("is_anonymous").default(false).notNull(),
}, (table) => [
	uniqueIndex("users_email_key").using("btree", table.email.asc().nullsLast()),
	index("users_is_anonymous_created_at_idx").using("btree", table.isAnonymous.asc().nullsLast(), table.createdAt.asc().nullsLast()),
	uniqueIndex("users_username_key").using("btree", table.username.asc().nullsLast()),
]);

export const verifications = pgTable("verifications", {
	identifier: text().notNull(),
	value: text().notNull(),
	expiresAt: timestamp("expires_at", { precision: 3 }).notNull(),
	createdAt: timestamp("created_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	updatedAt: timestamp("updated_at", { precision: 3 }).notNull(),
	id: uuid().default(sql`uuidv7()`).primaryKey(),
}, (table) => [
	index("verifications_identifier_idx").using("btree", table.identifier.asc().nullsLast()),
]);

export const wordMeaningReviews = pgTable("word_meaning_reviews", {
	userId: uuid("user_id").notNull(),
	wordId: uuid("word_id").notNull(),
	userLanguage: varchar("user_language", { length: 10 }).notNull(),
	meaning: text().notNull(),
	stage: smallint().notNull(),
	dueOn: date("due_on").notNull(),
	lastReviewedAt: timestamp("last_reviewed_at", { precision: 3 }).notNull(),
}, (table) => [
	primaryKey({ columns: [table.userId, table.wordId, table.userLanguage, table.meaning], name: "word_meaning_reviews_pkey"}),
	foreignKey({
		columns: [table.userId],
		foreignColumns: [users.id],
		name: "word_meaning_reviews_user_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	index("word_meaning_reviews_word_id_idx").using("btree", table.wordId.asc().nullsLast()),
]);

export const wordPronunciations = pgTable("word_pronunciations", {
	userLanguage: varchar("user_language", { length: 10 }).notNull(),
	pronunciation: text().notNull(),
	createdAt: timestamp("created_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	id: uuid().default(sql`uuidv7()`).primaryKey(),
	wordId: uuid("word_id").notNull(),
	generatedAt: timestamp("generated_at", { precision: 3 }),
	model: text(),
	promptVersion: text("prompt_version"),
	runId: text("run_id"),
	tip: text(),
}, (table) => [
	foreignKey({
		columns: [table.wordId],
		foreignColumns: [words.id],
		name: "word_pronunciations_word_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	uniqueIndex("word_pronunciations_word_id_user_language_key").using("btree", table.wordId.asc().nullsLast(), table.userLanguage.asc().nullsLast()),
]);

export const words = pgTable("words", {
	targetLanguage: varchar("target_language", { length: 10 }).notNull(),
	word: text().notNull(),
	romanization: text(),
	createdAt: timestamp("created_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	updatedAt: timestamp("updated_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	audioUrl: text("audio_url"),
	id: uuid().default(sql`uuidv7()`).primaryKey(),
	organizationId: uuid("organization_id").notNull(),
	audioGeneratedAt: timestamp("audio_generated_at", { precision: 3 }),
	audioModel: text("audio_model"),
	audioPromptVersion: text("audio_prompt_version"),
	audioRunId: text("audio_run_id"),
	generatedAt: timestamp("generated_at", { precision: 3 }),
	model: text(),
	promptVersion: text("prompt_version"),
	runId: text("run_id"),
	audioFailures: integer("audio_failures").default(0).notNull(),
	meaning: text(),
	readingKey: text("reading_key").default("").notNull(),
	readingLanguage: varchar("reading_language", { length: 10 }),
}, (table) => [
	foreignKey({
		columns: [table.organizationId],
		foreignColumns: [organizations.id],
		name: "words_organization_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	uniqueIndex("words_organization_id_target_language_word_reading_key_key").using("btree", table.organizationId.asc().nullsLast(), table.targetLanguage.asc().nullsLast(), table.word.asc().nullsLast(), table.readingKey.asc().nullsLast()),
]);

export const writingAdmissions = pgTable("writing_admissions", {
	id: uuid().primaryKey(),
	userId: uuid("user_id").notNull(),
	localDate: date("local_date").notNull(),
	extra: boolean().notNull(),
	itemIds: uuid("item_ids").array(),
	createdAt: timestamp("created_at", { precision: 3 }).default(sql`CURRENT_TIMESTAMP`).notNull(),
}, (table) => [
	foreignKey({
		columns: [table.userId],
		foreignColumns: [users.id],
		name: "writing_admissions_user_id_fkey"
	}).onUpdate("cascade").onDelete("cascade"),
	index("writing_admissions_user_id_local_date_extra_idx").using("btree", table.userId.asc().nullsLast(), table.localDate.asc().nullsLast(), table.extra.asc().nullsLast()),
]);

export const writingPromptSpend = pgTable("writing_prompt_spend", {
	runId: text("run_id").primaryKey(),
	count: integer().notNull(),
});
