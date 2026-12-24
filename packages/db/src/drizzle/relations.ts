// @ts-nocheck
import { defineRelations } from "drizzle-orm";
import * as schema from "./schema";

export const relations = defineRelations(schema, (r) => ({
	accounts: {
		user: r.one.users({
			from: r.accounts.userId,
			to: r.users.id
		}),
	},
	users: {
		accounts: r.many.accounts(),
		goalsViaAiCalls: r.many.goals({
			alias: "goals_id_users_id_via_aiCalls"
		}),
		aiCalls: r.many.aiCalls(),
		attempts: r.many.attempts(),
		brandClaimDisputesSettledById: r.many.brandClaimDisputes({
			alias: "brandClaimDisputes_settledById_users_id"
		}),
		brandClaimDisputesUserId: r.many.brandClaimDisputes({
			alias: "brandClaimDisputes_userId_users_id"
		}),
		brandHandoversViaBrandHandoverAgreements: r.many.brandHandovers({
			alias: "brandHandovers_id_users_id_via_brandHandoverAgreements"
		}),
		brandHandoverAgreements: r.many.brandHandoverAgreements(),
		brandHandoversViaBrandHandoverPeople: r.many.brandHandovers({
			alias: "brandHandovers_id_users_id_via_brandHandoverPeople"
		}),
		brandHandoverPeople: r.many.brandHandoverPeople(),
		brandPeople: r.many.brandPeople(),
		certificates: r.many.certificates(),
		codeRuns: r.many.codeRuns(),
		contentFixesDeciderId: r.many.contentFixes({
			alias: "contentFixes_deciderId_users_id"
		}),
		contentFixesProposerId: r.many.contentFixes({
			alias: "contentFixes_proposerId_users_id"
		}),
		courses: r.many.courses(),
		dailyProgresses: r.many.dailyProgress(),
		goalsViaEvaluationRuns: r.many.goals({
			alias: "goals_id_users_id_via_evaluationRuns"
		}),
		evaluationRuns: r.many.evaluationRuns(),
		sourcesViaExamBlueprints: r.many.sources({
			from: r.users.id.through(r.examBlueprints.ownerId),
			to: r.sources.id.through(r.examBlueprints.sourceId),
			alias: "users_id_sources_id_via_examBlueprints"
		}),
		examBlueprints: r.many.examBlueprints(),
		examResults: r.many.examResults(),
		feedbacks: r.many.feedback(),
		followUps: r.many.followUps(),
		goalUnderstandings: r.many.goalUnderstandings(),
		goalsUserId: r.many.goals({
			alias: "goals_userId_users_id"
		}),
		instrumentWaitlistEntries: r.many.instrumentWaitlistEntries(),
		organizationsViaInvitations: r.many.organizations({
			from: r.users.id.through(r.invitations.inviterId),
			to: r.organizations.id.through(r.invitations.organizationId),
			alias: "users_id_organizations_id_via_invitations"
		}),
		invitations: r.many.invitations(),
		languageConversations: r.many.languageConversations(),
		languageSkillLevels: r.many.languageSkillLevels(),
		goalsViaLearnerCallScenarios: r.many.goals({
			alias: "goals_id_users_id_via_learnerCallScenarios"
		}),
		learnerCallScenarios: r.many.learnerCallScenarios(),
		learnerConditions: r.many.learnerConditions(),
		learnerLanguages: r.many.learnerLanguages(),
		mindMapsViaLearnerMindMaps: r.many.mindMaps({
			alias: "mindMaps_id_users_id_via_learnerMindMaps"
		}),
		learnerMindMaps: r.many.learnerMindMaps(),
		goalsViaLearnerSayings: r.many.goals({
			alias: "goals_id_users_id_via_learnerSayings"
		}),
		learnerSayings: r.many.learnerSayings(),
		skillsViaLearnerSkills: r.many.skills({
			alias: "skills_id_users_id_via_learnerSkills"
		}),
		learnerSkills: r.many.learnerSkills(),
		sourcesViaLearnerSources: r.many.sources({
			alias: "sources_id_users_id_via_learnerSources"
		}),
		learnerSources: r.many.learnerSources(),
		learnerWords: r.many.learnerWords(),
		learningEvents: r.many.learningEvents(),
		lessonQuestionThreads: r.many.lessonQuestionThreads(),
		libraryChapters: r.many.libraryChapters(),
		libraryLessons: r.many.libraryLessons(),
		liveCallConnections: r.many.liveCallConnections(),
		organizationsViaMediaAssets: r.many.organizations({
			alias: "organizations_id_users_id_via_mediaAssets"
		}),
		mediaAssets: r.many.mediaAssets(),
		organizationsViaMembers: r.many.organizations({
			alias: "organizations_id_users_id_via_members"
		}),
		members: r.many.members(),
		memoryFacts: r.many.memoryFacts(),
		milestones: r.many.milestones(),
		mindMapsOwnerId: r.many.mindMaps({
			alias: "mindMaps_ownerId_users_id"
		}),
		mistakePatterns: r.many.mistakePatterns(),
		mistakePracticeRounds: r.many.mistakePracticeRounds(),
		mistakes: r.many.mistakes(),
		mockExams: r.many.mockExams(),
		mockItemUses: r.many.mockItemUses(),
		modelGrades: r.many.modelGrades(),
		newsletterSubscribers: r.one.newsletterSubscribers(),
		oauthAccessTokens: r.many.oauthAccessTokens(),
		oauthClientsUserId: r.many.oauthClients({
			alias: "oauthClients_userId_users_id"
		}),
		oauthClientsViaOauthConsents: r.many.oauthClients({
			alias: "oauthClients_clientId_users_id_via_oauthConsents"
		}),
		oauthConsents: r.many.oauthConsents(),
		oauthRefreshTokens: r.many.oauthRefreshTokens(),
		onboardingDrafts: r.many.onboardingDrafts(),
		onboardingMissions: r.many.onboardingMissions(),
		passkeys: r.many.passkeys(),
		profileAnswers: r.many.profileAnswers(),
		pronunciationReviews: r.many.pronunciationReviews(),
		savedLessons: r.many.savedLessons(),
		savedMindMaps: r.many.savedMindMaps(),
		sessionsUserId: r.many.sessions({
			alias: "sessions_userId_users_id"
		}),
		skillsOwnerId: r.many.skills({
			alias: "skills_ownerId_users_id"
		}),
		sourcesViaSourceRedirects: r.many.sources({
			alias: "sources_id_users_id_via_sourceRedirects"
		}),
		sourceRedirects: r.many.sourceRedirects(),
		sourcesViaSourceUploads: r.many.sources({
			alias: "sources_id_users_id_via_sourceUploads"
		}),
		sourceUploads: r.many.sourceUploads(),
		sourcesOwnerId: r.many.sources({
			alias: "sources_ownerId_users_id"
		}),
		spokenTakesLabeledById: r.many.spokenTakes({
			alias: "spokenTakes_labeledById_users_id"
		}),
		spokenTakesUserId: r.many.spokenTakes({
			alias: "spokenTakes_userId_users_id"
		}),
		librarySteps: r.many.librarySteps(),
		stepExampleLines: r.many.stepExampleLines(),
		sessionsViaStudyReminders: r.many.sessions({
			alias: "sessions_id_users_id_via_studyReminders"
		}),
		studyReminders: r.one.studyReminders(),
		goalsViaStudySessions: r.many.goals({
			alias: "goals_id_users_id_via_studySessions"
		}),
		studySessions: r.many.studySessions(),
		subscriptions: r.many.subscriptions(),
		teachingChanges: r.many.teachingChanges(),
		testOutClaims: r.many.testOutClaims(),
		goalsViaTestOuts: r.many.goals({
			alias: "goals_id_users_id_via_testOuts"
		}),
		testOuts: r.many.testOuts(),
		goalsViaTutorQuestionActivity: r.many.goals({
			alias: "goals_id_users_id_via_tutorQuestionActivity"
		}),
		tutorQuestionActivities: r.many.tutorQuestionActivity(),
		usageRecords: r.many.usageRecords(),
		goalsViaUserLearningProfiles: r.many.goals({
			alias: "goals_id_users_id_via_userLearningProfiles"
		}),
		userLearningProfiles: r.one.userLearningProfiles(),
		userProgresses: r.one.userProgress(),
		wordMeaningReviews: r.many.wordMeaningReviews(),
		writingAdmissions: r.many.writingAdmissions(),
	},
	goals: {
		usersViaAiCalls: r.many.users({
			from: r.goals.id.through(r.aiCalls.goalId),
			to: r.users.id.through(r.aiCalls.userId),
			alias: "goals_id_users_id_via_aiCalls"
		}),
		aiCalls: r.many.aiCalls(),
		brandPeople: r.many.brandPeople(),
		certificates: r.many.certificates(),
		usersViaEvaluationRuns: r.many.users({
			from: r.goals.id.through(r.evaluationRuns.goalId),
			to: r.users.id.through(r.evaluationRuns.userId),
			alias: "goals_id_users_id_via_evaluationRuns"
		}),
		evaluationRuns: r.many.evaluationRuns(),
		examResults: r.one.examResults(),
		sources: r.many.sources({
			from: r.goals.id.through(r.goalSources.goalId),
			to: r.sources.id.through(r.goalSources.sourceId)
		}),
		goalSources: r.many.goalSources(),
		brandOpening: r.one.brandOpenings({
			from: r.goals.brandOpeningId,
			to: r.brandOpenings.id
		}),
		brandProblem: r.one.brandProblems({
			from: r.goals.brandProblemId,
			to: r.brandProblems.id
		}),
		examBlueprint: r.one.examBlueprints({
			from: r.goals.examBlueprintId,
			to: r.examBlueprints.id
		}),
		onboardingDraft: r.one.onboardingDrafts({
			from: r.goals.onboardingDraftId,
			to: r.onboardingDrafts.id
		}),
		libraryLesson: r.one.libraryLessons({
			from: r.goals.openingLessonId,
			to: r.libraryLessons.id
		}),
		organization: r.one.organizations({
			from: r.goals.organizationId,
			to: r.organizations.id
		}),
		coursePrimaryCourseId: r.one.courses({
			from: r.goals.primaryCourseId,
			to: r.courses.id,
			alias: "goals_primaryCourseId_courses_id"
		}),
		product: r.one.products({
			from: r.goals.productId,
			to: r.products.id
		}),
		productRelease: r.one.productReleases({
			from: r.goals.productReleaseId,
			to: r.productReleases.id
		}),
		goal: r.one.goals({
			from: r.goals.replacesGoalId,
			to: r.goals.id,
			alias: "goals_replacesGoalId_goals_id"
		}),
		goals: r.one.goals({
			alias: "goals_replacesGoalId_goals_id"
		}),
		courseSourceCourseId: r.one.courses({
			from: r.goals.sourceCourseId,
			to: r.courses.id,
			alias: "goals_sourceCourseId_courses_id"
		}),
		user: r.one.users({
			from: r.goals.userId,
			to: r.users.id,
			alias: "goals_userId_users_id"
		}),
		languageConversations: r.many.languageConversations(),
		usersViaLearnerCallScenarios: r.many.users({
			from: r.goals.id.through(r.learnerCallScenarios.goalId),
			to: r.users.id.through(r.learnerCallScenarios.userId),
			alias: "goals_id_users_id_via_learnerCallScenarios"
		}),
		learnerCallScenarios: r.many.learnerCallScenarios(),
		usersViaLearnerSayings: r.many.users({
			from: r.goals.id.through(r.learnerSayings.goalId),
			to: r.users.id.through(r.learnerSayings.userId),
			alias: "goals_id_users_id_via_learnerSayings"
		}),
		learnerSayings: r.many.learnerSayings(),
		lessonQuestionThreadsGoalId: r.many.lessonQuestionThreads({
			alias: "lessonQuestionThreads_goalId_goals_id"
		}),
		lessonQuestionThreadsSubjectGoalId: r.many.lessonQuestionThreads({
			alias: "lessonQuestionThreads_subjectGoalId_goals_id"
		}),
		lessonQuestions: r.many.lessonQuestions(),
		mockExams: r.many.mockExams(),
		plans: r.one.plans(),
		skillOutlineAsks: r.many.skillOutlineAsks(),
		usersViaStudySessions: r.many.users({
			from: r.goals.id.through(r.studySessions.goalId),
			to: r.users.id.through(r.studySessions.userId),
			alias: "goals_id_users_id_via_studySessions"
		}),
		studySessions: r.many.studySessions(),
		teachingChanges: r.many.teachingChanges(),
		usersViaTestOuts: r.many.users({
			from: r.goals.id.through(r.testOuts.goalId),
			to: r.users.id.through(r.testOuts.userId),
			alias: "goals_id_users_id_via_testOuts"
		}),
		testOuts: r.many.testOuts(),
		usersViaTutorQuestionActivity: r.many.users({
			from: r.goals.id.through(r.tutorQuestionActivity.goalId),
			to: r.users.id.through(r.tutorQuestionActivity.userId),
			alias: "goals_id_users_id_via_tutorQuestionActivity"
		}),
		tutorQuestionActivities: r.many.tutorQuestionActivity(),
		usersViaUserLearningProfiles: r.many.users({
			from: r.goals.id.through(r.userLearningProfiles.activeGoalId),
			to: r.users.id.through(r.userLearningProfiles.userId),
			alias: "goals_id_users_id_via_userLearningProfiles"
		}),
		userLearningProfiles: r.one.userLearningProfiles(),
	},
	aiCalls: {
		goal: r.one.goals({
			from: r.aiCalls.goalId,
			to: r.goals.id
		}),
		user: r.one.users({
			from: r.aiCalls.userId,
			to: r.users.id
		}),
	},
	anonymousExamResults: {
		examBlueprint: r.one.examBlueprints({
			from: r.anonymousExamResults.examBlueprintId,
			to: r.examBlueprints.id
		}),
	},
	examBlueprints: {
		anonymousExamResults: r.many.anonymousExamResults(),
		anonymousMockAnswers: r.many.anonymousMockAnswers(),
		examBlueprintWords: r.many.examBlueprintWords(),
		user: r.one.users({
			from: r.examBlueprints.ownerId,
			to: r.users.id
		}),
		source: r.one.sources({
			from: r.examBlueprints.sourceId,
			to: r.sources.id,
			alias: "examBlueprints_sourceId_sources_id"
		}),
		examCourseWeights: r.many.examCourseWeights(),
		examResults: r.many.examResults(),
		goals: r.many.goals(),
		mediaAssets: r.many.mediaAssets({
			from: r.examBlueprints.id.through(r.itemSets.examBlueprintId),
			to: r.mediaAssets.id.through(r.itemSets.mediaAssetId)
		}),
		itemSets: r.many.itemSets(),
		items: r.many.items(),
		courses: r.many.courses({
			from: r.examBlueprints.id.through(r.localizedExamSkillGraphs.examBlueprintId),
			to: r.courses.id.through(r.localizedExamSkillGraphs.primaryCourseId)
		}),
		localizedExamSkillGraphs: r.many.localizedExamSkillGraphs(),
		mockExams: r.many.mockExams(),
		sources: r.many.sources({
			from: r.examBlueprints.id.through(r.sourceChangeNotices.examBlueprintId),
			to: r.sources.id.through(r.sourceChangeNotices.sourceId),
			alias: "examBlueprints_id_sources_id_via_sourceChangeNotices"
		}),
		sourceChangeNotices: r.many.sourceChangeNotices(),
		targetCutoffs: r.many.targetCutoffs(),
	},
	anonymousFirstAnswers: {
		item: r.one.items({
			from: r.anonymousFirstAnswers.itemId,
			to: r.items.id
		}),
	},
	items: {
		anonymousFirstAnswers: r.many.anonymousFirstAnswers(),
		libraryStepsViaAnswerExplanations: r.many.librarySteps({
			from: r.items.id.through(r.answerExplanations.itemId),
			to: r.librarySteps.id.through(r.answerExplanations.stepId),
			alias: "items_id_librarySteps_id_via_answerExplanations"
		}),
		answerExplanations: r.many.answerExplanations(),
		attempts: r.many.attempts(),
		contentReviewFlags: r.many.contentReviewFlags(),
		examBlueprint: r.one.examBlueprints({
			from: r.items.examBlueprintId,
			to: r.examBlueprints.id
		}),
		mediaAsset: r.one.mediaAssets({
			from: r.items.mediaAssetId,
			to: r.mediaAssets.id
		}),
		organization: r.one.organizations({
			from: r.items.organizationId,
			to: r.organizations.id
		}),
		itemSet: r.one.itemSets({
			from: r.items.setId,
			to: r.itemSets.id
		}),
		skill: r.one.skills({
			from: r.items.skillId,
			to: r.skills.id
		}),
		source: r.one.sources({
			from: r.items.sourceId,
			to: r.sources.id
		}),
		lessonQuestionThreads: r.many.lessonQuestionThreads(),
		libraryStepsItemId: r.many.librarySteps({
			alias: "librarySteps_itemId_items_id"
		}),
		mistakes: r.many.mistakes(),
		mockItemUses: r.many.mockItemUses(),
	},
	anonymousMockAnswers: {
		examBlueprint: r.one.examBlueprints({
			from: r.anonymousMockAnswers.examBlueprintId,
			to: r.examBlueprints.id
		}),
	},
	librarySteps: {
		items: r.many.items({
			alias: "items_id_librarySteps_id_via_answerExplanations"
		}),
		answerExplanations: r.many.answerExplanations(),
		attempts: r.many.attempts(),
		lessonQuestions: r.many.lessonQuestions(),
		mediaAssets: r.many.mediaAssets({
			alias: "mediaAssets_id_librarySteps_id_via_libraryStepOptionPictures"
		}),
		libraryStepOptionPictures: r.many.libraryStepOptionPictures(),
		sources: r.many.sources({
			alias: "sources_id_librarySteps_id_via_libraryStepSources"
		}),
		libraryStepSources: r.many.libraryStepSources(),
		item: r.one.items({
			from: r.librarySteps.itemId,
			to: r.items.id,
			alias: "librarySteps_itemId_items_id"
		}),
		libraryLesson: r.one.libraryLessons({
			from: r.librarySteps.lessonId,
			to: r.libraryLessons.id
		}),
		mediaAsset: r.one.mediaAssets({
			from: r.librarySteps.mediaAssetId,
			to: r.mediaAssets.id,
			alias: "librarySteps_mediaAssetId_mediaAssets_id"
		}),
		sentence: r.one.sentences({
			from: r.librarySteps.sentenceId,
			to: r.sentences.id
		}),
		skill: r.one.skills({
			from: r.librarySteps.skillId,
			to: r.skills.id
		}),
		source: r.one.sources({
			from: r.librarySteps.sourceId,
			to: r.sources.id,
			alias: "librarySteps_sourceId_sources_id"
		}),
		word: r.one.words({
			from: r.librarySteps.wordId,
			to: r.words.id
		}),
		mistakes: r.many.mistakes(),
		users: r.many.users({
			from: r.librarySteps.id.through(r.stepExampleLines.stepId),
			to: r.users.id.through(r.stepExampleLines.userId)
		}),
		stepExampleLines: r.many.stepExampleLines(),
		tutorFigures: r.many.tutorFigures(),
		tutorSharedAnswers: r.many.tutorSharedAnswers(),
	},
	answerExplanations: {
		item: r.one.items({
			from: r.answerExplanations.itemId,
			to: r.items.id
		}),
		libraryStep: r.one.librarySteps({
			from: r.answerExplanations.stepId,
			to: r.librarySteps.id
		}),
	},
	attempts: {
		item: r.one.items({
			from: r.attempts.itemId,
			to: r.items.id
		}),
		mockExam: r.one.mockExams({
			from: r.attempts.mockExamId,
			to: r.mockExams.id
		}),
		skill: r.one.skills({
			from: r.attempts.skillId,
			to: r.skills.id
		}),
		libraryStep: r.one.librarySteps({
			from: r.attempts.stepId,
			to: r.librarySteps.id
		}),
		studySession: r.one.studySessions({
			from: r.attempts.studySessionId,
			to: r.studySessions.id
		}),
		user: r.one.users({
			from: r.attempts.userId,
			to: r.users.id
		}),
		mistakes: r.many.mistakes(),
	},
	mockExams: {
		attempts: r.many.attempts(),
		lessonQuestionThreads: r.many.lessonQuestionThreads(),
		mockExamAnswers: r.many.mockExamAnswers(),
		studySessionBlock: r.one.studySessionBlocks({
			from: r.mockExams.blockId,
			to: r.studySessionBlocks.id
		}),
		examBlueprint: r.one.examBlueprints({
			from: r.mockExams.examBlueprintId,
			to: r.examBlueprints.id
		}),
		goal: r.one.goals({
			from: r.mockExams.goalId,
			to: r.goals.id
		}),
		user: r.one.users({
			from: r.mockExams.userId,
			to: r.users.id
		}),
		mockItemUses: r.many.mockItemUses(),
	},
	skills: {
		attempts: r.many.attempts(),
		libraryChapters: r.many.libraryChapters(),
		chapterSkills: r.many.chapterSkills(),
		items: r.many.items(),
		users: r.many.users({
			from: r.skills.id.through(r.learnerSkills.skillId),
			to: r.users.id.through(r.learnerSkills.userId),
			alias: "skills_id_users_id_via_learnerSkills"
		}),
		learnerSkills: r.many.learnerSkills(),
		libraryLessons: r.many.libraryLessons(),
		lessonSkills: r.many.lessonSkills(),
		librarySteps: r.many.librarySteps(),
		mistakes: r.many.mistakes(),
		planItems: r.many.planItems(),
		skillPrerequisitesPrerequisiteId: r.many.skillPrerequisites({
			alias: "skillPrerequisites_prerequisiteId_skills_id"
		}),
		skillPrerequisitesSkillId: r.many.skillPrerequisites({
			alias: "skillPrerequisites_skillId_skills_id"
		}),
		skill: r.one.skills({
			from: r.skills.mergedIntoId,
			to: r.skills.id,
			alias: "skills_mergedIntoId_skills_id"
		}),
		skills: r.many.skills({
			alias: "skills_mergedIntoId_skills_id"
		}),
		organization: r.one.organizations({
			from: r.skills.organizationId,
			to: r.organizations.id
		}),
		user: r.one.users({
			from: r.skills.ownerId,
			to: r.users.id,
			alias: "skills_ownerId_users_id"
		}),
	},
	studySessions: {
		attempts: r.many.attempts(),
		libraryLessons: r.many.libraryLessons(),
		studySessionBlocks: r.many.studySessionBlocks(),
		goal: r.one.goals({
			from: r.studySessions.goalId,
			to: r.goals.id
		}),
		user: r.one.users({
			from: r.studySessions.userId,
			to: r.users.id
		}),
	},
	brandBillNotices: {
		brandPeriod: r.one.brandPeriods({
			from: r.brandBillNotices.periodId,
			to: r.brandPeriods.id
		}),
	},
	brandPeriods: {
		brandBillNotices: r.many.brandBillNotices(),
		brandCharges: r.many.brandCharges(),
		brandHolds: r.many.brandHolds(),
		organization: r.one.organizations({
			from: r.brandPeriods.organizationId,
			to: r.organizations.id
		}),
		subscription: r.one.subscriptions({
			from: r.brandPeriods.subscriptionId,
			to: r.subscriptions.id
		}),
	},
	brandCharges: {
		brandPeriod: r.one.brandPeriods({
			from: r.brandCharges.periodId,
			to: r.brandPeriods.id
		}),
	},
	brandClaimDisputes: {
		organization: r.one.organizations({
			from: r.brandClaimDisputes.organizationId,
			to: r.organizations.id
		}),
		userSettledById: r.one.users({
			from: r.brandClaimDisputes.settledById,
			to: r.users.id,
			alias: "brandClaimDisputes_settledById_users_id"
		}),
		userUserId: r.one.users({
			from: r.brandClaimDisputes.userId,
			to: r.users.id,
			alias: "brandClaimDisputes_userId_users_id"
		}),
	},
	organizations: {
		brandClaimDisputes: r.many.brandClaimDisputes(),
		brandDocuments: r.many.brandDocuments(),
		brandDomains: r.one.brandDomains(),
		brandGuestSpendDays: r.many.brandGuestSpendDays(),
		brandHandoversHiddenId: r.one.brandHandovers({
			alias: "brandHandovers_hiddenId_organizations_id"
		}),
		brandHandoversOrganizationId: r.many.brandHandovers({
			alias: "brandHandovers_organizationId_organizations_id"
		}),
		brandOpenings: r.many.brandOpenings(),
		brandPages: r.many.brandPages(),
		brandPeople: r.many.brandPeople(),
		subscriptions: r.many.subscriptions({
			from: r.organizations.id.through(r.brandPeriods.organizationId),
			to: r.subscriptions.id.through(r.brandPeriods.subscriptionId)
		}),
		brandPeriods: r.many.brandPeriods(),
		brandProblems: r.many.brandProblems(),
		brandSites: r.one.brandSites(),
		courses: r.many.courses(),
		goals: r.many.goals(),
		usersViaInvitations: r.many.users({
			alias: "users_id_organizations_id_via_invitations"
		}),
		invitations: r.many.invitations(),
		items: r.many.items(),
		libraryChapters: r.many.libraryChapters(),
		libraryLessons: r.many.libraryLessons(),
		usersViaMediaAssets: r.many.users({
			from: r.organizations.id.through(r.mediaAssets.organizationId),
			to: r.users.id.through(r.mediaAssets.ownerId),
			alias: "organizations_id_users_id_via_mediaAssets"
		}),
		mediaAssets: r.many.mediaAssets(),
		usersViaMembers: r.many.users({
			from: r.organizations.id.through(r.members.organizationId),
			to: r.users.id.through(r.members.userId),
			alias: "organizations_id_users_id_via_members"
		}),
		members: r.many.members(),
		onboardingDrafts: r.many.onboardingDrafts(),
		products: r.many.products(),
		sentences: r.many.sentences(),
		skills: r.many.skills(),
		sources: r.many.sources(),
		words: r.many.words(),
	},
	brandDocuments: {
		sources: r.many.sources({
			from: r.brandDocuments.id.through(r.brandDocumentSources.documentId),
			to: r.sources.id.through(r.brandDocumentSources.sourceId)
		}),
		brandDocumentSources: r.many.brandDocumentSources(),
		organization: r.one.organizations({
			from: r.brandDocuments.organizationId,
			to: r.organizations.id
		}),
	},
	sources: {
		brandDocuments: r.many.brandDocuments(),
		brandDocumentSources: r.many.brandDocumentSources(),
		brandOpenings: r.many.brandOpenings(),
		libraryChapters: r.many.libraryChapters(),
		chapterSources: r.many.chapterSources(),
		dataTables: r.many.dataTables(),
		usersViaExamBlueprints: r.many.users({
			alias: "users_id_sources_id_via_examBlueprints"
		}),
		examBlueprintsSourceId: r.many.examBlueprints({
			alias: "examBlueprints_sourceId_sources_id"
		}),
		goals: r.many.goals(),
		goalSources: r.many.goalSources(),
		items: r.many.items(),
		usersViaLearnerSources: r.many.users({
			from: r.sources.id.through(r.learnerSources.sourceId),
			to: r.users.id.through(r.learnerSources.userId),
			alias: "sources_id_users_id_via_learnerSources"
		}),
		learnerSources: r.many.learnerSources(),
		libraryLessons: r.many.libraryLessons(),
		libraryLessonSources: r.many.libraryLessonSources(),
		libraryStepsViaLibraryStepSources: r.many.librarySteps({
			from: r.sources.id.through(r.libraryStepSources.sourceId),
			to: r.librarySteps.id.through(r.libraryStepSources.stepId),
			alias: "sources_id_librarySteps_id_via_libraryStepSources"
		}),
		libraryStepSources: r.many.libraryStepSources(),
		libraryStepsSourceId: r.many.librarySteps({
			alias: "librarySteps_sourceId_sources_id"
		}),
		productsViaProductReleases: r.many.products({
			alias: "products_id_sources_id_via_productReleases"
		}),
		productReleases: r.many.productReleases(),
		productsDocsSourceId: r.many.products({
			alias: "products_docsSourceId_sources_id"
		}),
		productsReleasesSourceId: r.many.products({
			alias: "products_releasesSourceId_sources_id"
		}),
		productsWebsiteSourceId: r.many.products({
			alias: "products_websiteSourceId_sources_id"
		}),
		examBlueprintsViaSourceChangeNotices: r.many.examBlueprints({
			alias: "examBlueprints_id_sources_id_via_sourceChangeNotices"
		}),
		sourceChangeNotices: r.many.sourceChangeNotices(),
		sourceLookups: r.many.sourceLookups(),
		usersViaSourceRedirects: r.many.users({
			from: r.sources.id.through(r.sourceRedirects.toId),
			to: r.users.id.through(r.sourceRedirects.userId),
			alias: "sources_id_users_id_via_sourceRedirects"
		}),
		sourceRedirects: r.many.sourceRedirects(),
		usersViaSourceUploads: r.many.users({
			from: r.sources.id.through(r.sourceUploads.sourceId),
			to: r.users.id.through(r.sourceUploads.userId),
			alias: "sources_id_users_id_via_sourceUploads"
		}),
		sourceUploads: r.many.sourceUploads(),
		organization: r.one.organizations({
			from: r.sources.organizationId,
			to: r.organizations.id
		}),
		user: r.one.users({
			from: r.sources.ownerId,
			to: r.users.id,
			alias: "sources_ownerId_users_id"
		}),
		source: r.one.sources({
			from: r.sources.replacedById,
			to: r.sources.id,
			alias: "sources_replacedById_sources_id"
		}),
		sources: r.many.sources({
			alias: "sources_replacedById_sources_id"
		}),
	},
	brandDocumentSources: {
		brandDocument: r.one.brandDocuments({
			from: r.brandDocumentSources.documentId,
			to: r.brandDocuments.id
		}),
		source: r.one.sources({
			from: r.brandDocumentSources.sourceId,
			to: r.sources.id
		}),
	},
	brandDomains: {
		organization: r.one.organizations({
			from: r.brandDomains.organizationId,
			to: r.organizations.id
		}),
	},
	brandGuestSpendDays: {
		organization: r.one.organizations({
			from: r.brandGuestSpendDays.organizationId,
			to: r.organizations.id
		}),
	},
	brandHandovers: {
		usersViaBrandHandoverAgreements: r.many.users({
			from: r.brandHandovers.id.through(r.brandHandoverAgreements.handoverId),
			to: r.users.id.through(r.brandHandoverAgreements.userId),
			alias: "brandHandovers_id_users_id_via_brandHandoverAgreements"
		}),
		brandHandoverAgreements: r.many.brandHandoverAgreements(),
		usersViaBrandHandoverPeople: r.many.users({
			from: r.brandHandovers.id.through(r.brandHandoverPeople.handoverId),
			to: r.users.id.through(r.brandHandoverPeople.userId),
			alias: "brandHandovers_id_users_id_via_brandHandoverPeople"
		}),
		brandHandoverPeople: r.many.brandHandoverPeople(),
		organizationHiddenId: r.one.organizations({
			from: r.brandHandovers.hiddenId,
			to: r.organizations.id,
			alias: "brandHandovers_hiddenId_organizations_id"
		}),
		organizationOrganizationId: r.one.organizations({
			from: r.brandHandovers.organizationId,
			to: r.organizations.id,
			alias: "brandHandovers_organizationId_organizations_id"
		}),
	},
	brandHandoverAgreements: {
		brandHandover: r.one.brandHandovers({
			from: r.brandHandoverAgreements.handoverId,
			to: r.brandHandovers.id
		}),
		user: r.one.users({
			from: r.brandHandoverAgreements.userId,
			to: r.users.id
		}),
	},
	brandHandoverPeople: {
		brandHandover: r.one.brandHandovers({
			from: r.brandHandoverPeople.handoverId,
			to: r.brandHandovers.id
		}),
		user: r.one.users({
			from: r.brandHandoverPeople.userId,
			to: r.users.id
		}),
	},
	brandHolds: {
		brandPeriod: r.one.brandPeriods({
			from: r.brandHolds.periodId,
			to: r.brandPeriods.id
		}),
		onboardingDrafts: r.many.onboardingDrafts(),
	},
	brandOpenings: {
		course: r.one.courses({
			from: r.brandOpenings.courseId,
			to: r.courses.id
		}),
		organization: r.one.organizations({
			from: r.brandOpenings.organizationId,
			to: r.organizations.id
		}),
		source: r.one.sources({
			from: r.brandOpenings.sourceId,
			to: r.sources.id
		}),
		goals: r.many.goals(),
	},
	courses: {
		brandOpenings: r.many.brandOpenings(),
		brandProblems: r.many.brandProblems(),
		certificates: r.many.certificates(),
		courseCategories: r.many.courseCategories(),
		libraryChaptersViaCourseChapters: r.many.libraryChapters({
			alias: "libraryChapters_id_courses_id_via_courseChapters"
		}),
		courseChapters: r.many.courseChapters(),
		courseFamily: r.one.courseFamilies({
			from: r.courses.familyId,
			to: r.courseFamilies.id
		}),
		organization: r.one.organizations({
			from: r.courses.organizationId,
			to: r.organizations.id
		}),
		product: r.one.products({
			from: r.courses.productId,
			to: r.products.id
		}),
		productRelease: r.one.productReleases({
			from: r.courses.productReleaseId,
			to: r.productReleases.id
		}),
		user: r.one.users({
			from: r.courses.userId,
			to: r.users.id
		}),
		goalsPrimaryCourseId: r.many.goals({
			alias: "goals_primaryCourseId_courses_id"
		}),
		goalsSourceCourseId: r.many.goals({
			alias: "goals_sourceCourseId_courses_id"
		}),
		languageSkillGraphs: r.many.languageSkillGraphs(),
		libraryChaptersHomeCourseId: r.many.libraryChapters({
			alias: "libraryChapters_homeCourseId_courses_id"
		}),
		libraryLessons: r.many.libraryLessons(),
		examBlueprints: r.many.examBlueprints(),
		localizedExamSkillGraphs: r.many.localizedExamSkillGraphs(),
	},
	brandPages: {
		organization: r.one.organizations({
			from: r.brandPages.organizationId,
			to: r.organizations.id
		}),
	},
	brandPeople: {
		goal: r.one.goals({
			from: r.brandPeople.currentGoalId,
			to: r.goals.id
		}),
		organization: r.one.organizations({
			from: r.brandPeople.organizationId,
			to: r.organizations.id
		}),
		user: r.one.users({
			from: r.brandPeople.userId,
			to: r.users.id
		}),
	},
	subscriptions: {
		organizations: r.many.organizations(),
		brandPeriods: r.many.brandPeriods(),
		user: r.one.users({
			from: r.subscriptions.userId,
			to: r.users.id
		}),
	},
	brandProblems: {
		products: r.many.products({
			from: r.brandProblems.id.through(r.brandProblemProducts.problemId),
			to: r.products.id.through(r.brandProblemProducts.productId)
		}),
		brandProblemProducts: r.many.brandProblemProducts(),
		course: r.one.courses({
			from: r.brandProblems.courseId,
			to: r.courses.id
		}),
		brandProblem: r.one.brandProblems({
			from: r.brandProblems.mergedIntoId,
			to: r.brandProblems.id,
			alias: "brandProblems_mergedIntoId_brandProblems_id"
		}),
		brandProblems: r.many.brandProblems({
			alias: "brandProblems_mergedIntoId_brandProblems_id"
		}),
		organization: r.one.organizations({
			from: r.brandProblems.organizationId,
			to: r.organizations.id
		}),
		goals: r.many.goals(),
		onboardingDrafts: r.many.onboardingDrafts(),
	},
	products: {
		brandProblems: r.many.brandProblems(),
		brandProblemProducts: r.many.brandProblemProducts(),
		courses: r.many.courses(),
		goals: r.many.goals(),
		sources: r.many.sources({
			from: r.products.id.through(r.productReleases.productId),
			to: r.sources.id.through(r.productReleases.sourceId),
			alias: "products_id_sources_id_via_productReleases"
		}),
		productReleases: r.many.productReleases(),
		sourceDocsSourceId: r.one.sources({
			from: r.products.docsSourceId,
			to: r.sources.id,
			alias: "products_docsSourceId_sources_id"
		}),
		organization: r.one.organizations({
			from: r.products.organizationId,
			to: r.organizations.id
		}),
		sourceReleasesSourceId: r.one.sources({
			from: r.products.releasesSourceId,
			to: r.sources.id,
			alias: "products_releasesSourceId_sources_id"
		}),
		sourceWebsiteSourceId: r.one.sources({
			from: r.products.websiteSourceId,
			to: r.sources.id,
			alias: "products_websiteSourceId_sources_id"
		}),
	},
	brandProblemProducts: {
		brandProblem: r.one.brandProblems({
			from: r.brandProblemProducts.problemId,
			to: r.brandProblems.id
		}),
		product: r.one.products({
			from: r.brandProblemProducts.productId,
			to: r.products.id
		}),
	},
	brandSites: {
		organization: r.one.organizations({
			from: r.brandSites.organizationId,
			to: r.organizations.id
		}),
	},
	certificates: {
		course: r.one.courses({
			from: r.certificates.courseId,
			to: r.courses.id
		}),
		goal: r.one.goals({
			from: r.certificates.goalId,
			to: r.goals.id
		}),
		user: r.one.users({
			from: r.certificates.userId,
			to: r.users.id
		}),
	},
	libraryChapters: {
		libraryLessonsViaChapterLessons: r.many.libraryLessons({
			from: r.libraryChapters.id.through(r.chapterLessons.chapterId),
			to: r.libraryLessons.id.through(r.chapterLessons.lessonId),
			alias: "libraryChapters_id_libraryLessons_id_via_chapterLessons"
		}),
		chapterLessons: r.many.chapterLessons(),
		chapterMindMaps: r.one.chapterMindMaps(),
		skills: r.many.skills({
			from: r.libraryChapters.id.through(r.chapterSkills.chapterId),
			to: r.skills.id.through(r.chapterSkills.skillId)
		}),
		chapterSkills: r.many.chapterSkills(),
		sources: r.many.sources({
			from: r.libraryChapters.id.through(r.chapterSources.chapterId),
			to: r.sources.id.through(r.chapterSources.sourceId)
		}),
		chapterSources: r.many.chapterSources(),
		conversationScenarios: r.many.conversationScenarios(),
		courses: r.many.courses({
			from: r.libraryChapters.id.through(r.courseChapters.chapterId),
			to: r.courses.id.through(r.courseChapters.courseId),
			alias: "libraryChapters_id_courses_id_via_courseChapters"
		}),
		courseChapters: r.many.courseChapters(),
		languageConversations: r.many.languageConversations(),
		lessonQuestionThreads: r.many.lessonQuestionThreads(),
		course: r.one.courses({
			from: r.libraryChapters.homeCourseId,
			to: r.courses.id,
			alias: "libraryChapters_homeCourseId_courses_id"
		}),
		organization: r.one.organizations({
			from: r.libraryChapters.organizationId,
			to: r.organizations.id
		}),
		user: r.one.users({
			from: r.libraryChapters.ownerId,
			to: r.users.id
		}),
		libraryLessonsHomeChapterId: r.many.libraryLessons({
			alias: "libraryLessons_homeChapterId_libraryChapters_id"
		}),
		planItems: r.many.planItems(),
	},
	libraryLessons: {
		libraryChapters: r.many.libraryChapters({
			alias: "libraryChapters_id_libraryLessons_id_via_chapterLessons"
		}),
		chapterLessons: r.many.chapterLessons(),
		contentReviewFlags: r.many.contentReviewFlags(),
		goals: r.many.goals(),
		lessonQualityDecisions: r.many.lessonQualityDecisions(),
		lessonQuestionThreads: r.many.lessonQuestionThreads(),
		sentences: r.many.sentences({
			from: r.libraryLessons.id.through(r.lessonSentences.lessonId),
			to: r.sentences.id.through(r.lessonSentences.sentenceId)
		}),
		lessonSentences: r.many.lessonSentences(),
		skills: r.many.skills({
			from: r.libraryLessons.id.through(r.lessonSkills.lessonId),
			to: r.skills.id.through(r.lessonSkills.skillId)
		}),
		lessonSkills: r.many.lessonSkills(),
		words: r.many.words({
			from: r.libraryLessons.id.through(r.lessonWords.lessonId),
			to: r.words.id.through(r.lessonWords.wordId)
		}),
		lessonWords: r.many.lessonWords(),
		dataTables: r.many.dataTables(),
		libraryLessonDataTables: r.many.libraryLessonDataTables(),
		sources: r.many.sources({
			from: r.libraryLessons.id.through(r.libraryLessonSources.lessonId),
			to: r.sources.id.through(r.libraryLessonSources.sourceId)
		}),
		libraryLessonSources: r.many.libraryLessonSources(),
		course: r.one.courses({
			from: r.libraryLessons.goFurtherCourseId,
			to: r.courses.id
		}),
		libraryChapter: r.one.libraryChapters({
			from: r.libraryLessons.homeChapterId,
			to: r.libraryChapters.id,
			alias: "libraryLessons_homeChapterId_libraryChapters_id"
		}),
		organization: r.one.organizations({
			from: r.libraryLessons.organizationId,
			to: r.organizations.id
		}),
		user: r.one.users({
			from: r.libraryLessons.ownerId,
			to: r.users.id
		}),
		librarySteps: r.many.librarySteps(),
		planItems: r.many.planItems(),
		studySessions: r.many.studySessions({
			from: r.libraryLessons.id.through(r.studySessionBlocks.lessonId),
			to: r.studySessions.id.through(r.studySessionBlocks.sessionId)
		}),
		studySessionBlocks: r.many.studySessionBlocks(),
	},
	chapterLessons: {
		libraryChapter: r.one.libraryChapters({
			from: r.chapterLessons.chapterId,
			to: r.libraryChapters.id
		}),
		libraryLesson: r.one.libraryLessons({
			from: r.chapterLessons.lessonId,
			to: r.libraryLessons.id
		}),
	},
	chapterMindMaps: {
		libraryChapter: r.one.libraryChapters({
			from: r.chapterMindMaps.chapterId,
			to: r.libraryChapters.id
		}),
	},
	chapterSkills: {
		libraryChapter: r.one.libraryChapters({
			from: r.chapterSkills.chapterId,
			to: r.libraryChapters.id
		}),
		skill: r.one.skills({
			from: r.chapterSkills.skillId,
			to: r.skills.id
		}),
	},
	chapterSources: {
		libraryChapter: r.one.libraryChapters({
			from: r.chapterSources.chapterId,
			to: r.libraryChapters.id
		}),
		source: r.one.sources({
			from: r.chapterSources.sourceId,
			to: r.sources.id
		}),
	},
	codeRuns: {
		user: r.one.users({
			from: r.codeRuns.userId,
			to: r.users.id
		}),
	},
	contentFixes: {
		userDeciderId: r.one.users({
			from: r.contentFixes.deciderId,
			to: r.users.id,
			alias: "contentFixes_deciderId_users_id"
		}),
		feedback: r.one.feedback({
			from: r.contentFixes.feedbackId,
			to: r.feedback.id
		}),
		userProposerId: r.one.users({
			from: r.contentFixes.proposerId,
			to: r.users.id,
			alias: "contentFixes_proposerId_users_id"
		}),
		contentFix: r.one.contentFixes({
			from: r.contentFixes.revertsId,
			to: r.contentFixes.id,
			alias: "contentFixes_revertsId_contentFixes_id"
		}),
		contentFixes: r.many.contentFixes({
			alias: "contentFixes_revertsId_contentFixes_id"
		}),
	},
	feedback: {
		contentFixes: r.many.contentFixes(),
		user: r.one.users({
			from: r.feedback.userId,
			to: r.users.id
		}),
	},
	contentReviewFlags: {
		item: r.one.items({
			from: r.contentReviewFlags.itemId,
			to: r.items.id
		}),
		libraryLesson: r.one.libraryLessons({
			from: r.contentReviewFlags.lessonId,
			to: r.libraryLessons.id
		}),
		sourceChangeNotice: r.one.sourceChangeNotices({
			from: r.contentReviewFlags.noticeId,
			to: r.sourceChangeNotices.id
		}),
	},
	sourceChangeNotices: {
		contentReviewFlags: r.many.contentReviewFlags(),
		examBlueprint: r.one.examBlueprints({
			from: r.sourceChangeNotices.examBlueprintId,
			to: r.examBlueprints.id
		}),
		source: r.one.sources({
			from: r.sourceChangeNotices.sourceId,
			to: r.sources.id
		}),
	},
	conversationScenarios: {
		libraryChapter: r.one.libraryChapters({
			from: r.conversationScenarios.chapterId,
			to: r.libraryChapters.id
		}),
	},
	courseCategories: {
		course: r.one.courses({
			from: r.courseCategories.courseId,
			to: r.courses.id
		}),
	},
	courseChapters: {
		libraryChapter: r.one.libraryChapters({
			from: r.courseChapters.chapterId,
			to: r.libraryChapters.id
		}),
		course: r.one.courses({
			from: r.courseChapters.courseId,
			to: r.courses.id
		}),
	},
	courseFamilies: {
		courses: r.many.courses(),
	},
	productReleases: {
		courses: r.many.courses(),
		goals: r.many.goals(),
		product: r.one.products({
			from: r.productReleases.productId,
			to: r.products.id
		}),
		source: r.one.sources({
			from: r.productReleases.sourceId,
			to: r.sources.id
		}),
	},
	dailyProgress: {
		user: r.one.users({
			from: r.dailyProgress.userId,
			to: r.users.id
		}),
	},
	dataTables: {
		source: r.one.sources({
			from: r.dataTables.sourceId,
			to: r.sources.id
		}),
		libraryLessons: r.many.libraryLessons({
			from: r.dataTables.id.through(r.libraryLessonDataTables.dataTableId),
			to: r.libraryLessons.id.through(r.libraryLessonDataTables.lessonId)
		}),
		libraryLessonDataTables: r.many.libraryLessonDataTables(),
	},
	evaluationRuns: {
		goal: r.one.goals({
			from: r.evaluationRuns.goalId,
			to: r.goals.id
		}),
		user: r.one.users({
			from: r.evaluationRuns.userId,
			to: r.users.id
		}),
	},
	examBlueprintWords: {
		examBlueprint: r.one.examBlueprints({
			from: r.examBlueprintWords.examBlueprintId,
			to: r.examBlueprints.id
		}),
	},
	examCourseWeights: {
		examBlueprint: r.one.examBlueprints({
			from: r.examCourseWeights.examBlueprintId,
			to: r.examBlueprints.id
		}),
	},
	examResults: {
		examBlueprint: r.one.examBlueprints({
			from: r.examResults.examBlueprintId,
			to: r.examBlueprints.id
		}),
		goal: r.one.goals({
			from: r.examResults.goalId,
			to: r.goals.id
		}),
		user: r.one.users({
			from: r.examResults.userId,
			to: r.users.id
		}),
	},
	followUps: {
		user: r.one.users({
			from: r.followUps.userId,
			to: r.users.id
		}),
	},
	goalSources: {
		goal: r.one.goals({
			from: r.goalSources.goalId,
			to: r.goals.id
		}),
		source: r.one.sources({
			from: r.goalSources.sourceId,
			to: r.sources.id
		}),
	},
	goalUnderstandings: {
		user: r.one.users({
			from: r.goalUnderstandings.userId,
			to: r.users.id
		}),
	},
	onboardingDrafts: {
		goals: r.many.goals(),
		brandHold: r.one.brandHolds({
			from: r.onboardingDrafts.brandHoldId,
			to: r.brandHolds.id
		}),
		brandProblem: r.one.brandProblems({
			from: r.onboardingDrafts.brandProblemId,
			to: r.brandProblems.id
		}),
		organization: r.one.organizations({
			from: r.onboardingDrafts.organizationId,
			to: r.organizations.id
		}),
		user: r.one.users({
			from: r.onboardingDrafts.userId,
			to: r.users.id
		}),
	},
	instrumentWaitlistEntries: {
		user: r.one.users({
			from: r.instrumentWaitlistEntries.userId,
			to: r.users.id
		}),
	},
	invitations: {
		user: r.one.users({
			from: r.invitations.inviterId,
			to: r.users.id
		}),
		organization: r.one.organizations({
			from: r.invitations.organizationId,
			to: r.organizations.id
		}),
	},
	mediaAssets: {
		examBlueprints: r.many.examBlueprints(),
		itemSets: r.many.itemSets(),
		items: r.many.items(),
		libraryStepsViaLibraryStepOptionPictures: r.many.librarySteps({
			from: r.mediaAssets.id.through(r.libraryStepOptionPictures.mediaAssetId),
			to: r.librarySteps.id.through(r.libraryStepOptionPictures.stepId),
			alias: "mediaAssets_id_librarySteps_id_via_libraryStepOptionPictures"
		}),
		libraryStepOptionPictures: r.many.libraryStepOptionPictures(),
		libraryStepsMediaAssetId: r.many.librarySteps({
			alias: "librarySteps_mediaAssetId_mediaAssets_id"
		}),
		organization: r.one.organizations({
			from: r.mediaAssets.organizationId,
			to: r.organizations.id
		}),
		user: r.one.users({
			from: r.mediaAssets.ownerId,
			to: r.users.id
		}),
	},
	itemSets: {
		examBlueprint: r.one.examBlueprints({
			from: r.itemSets.examBlueprintId,
			to: r.examBlueprints.id
		}),
		mediaAsset: r.one.mediaAssets({
			from: r.itemSets.mediaAssetId,
			to: r.mediaAssets.id
		}),
		items: r.many.items(),
	},
	languageConversations: {
		libraryChapter: r.one.libraryChapters({
			from: r.languageConversations.chapterId,
			to: r.libraryChapters.id
		}),
		goal: r.one.goals({
			from: r.languageConversations.goalId,
			to: r.goals.id
		}),
		memoryFact: r.one.memoryFacts({
			from: r.languageConversations.memoryFactId,
			to: r.memoryFacts.id
		}),
		studySessionBlock: r.one.studySessionBlocks({
			from: r.languageConversations.studyBlockId,
			to: r.studySessionBlocks.id
		}),
		user: r.one.users({
			from: r.languageConversations.userId,
			to: r.users.id
		}),
		lessonQuestionThreads: r.many.lessonQuestionThreads(),
	},
	memoryFacts: {
		languageConversations: r.many.languageConversations(),
		memoryFact: r.one.memoryFacts({
			from: r.memoryFacts.supersededById,
			to: r.memoryFacts.id,
			alias: "memoryFacts_supersededById_memoryFacts_id"
		}),
		memoryFacts: r.many.memoryFacts({
			alias: "memoryFacts_supersededById_memoryFacts_id"
		}),
		user: r.one.users({
			from: r.memoryFacts.userId,
			to: r.users.id
		}),
	},
	studySessionBlocks: {
		languageConversations: r.one.languageConversations(),
		mockExams: r.one.mockExams(),
		libraryLesson: r.one.libraryLessons({
			from: r.studySessionBlocks.lessonId,
			to: r.libraryLessons.id
		}),
		studySession: r.one.studySessions({
			from: r.studySessionBlocks.sessionId,
			to: r.studySessions.id
		}),
	},
	languageSkillGraphs: {
		course: r.one.courses({
			from: r.languageSkillGraphs.primaryCourseId,
			to: r.courses.id
		}),
	},
	languageSkillLevels: {
		user: r.one.users({
			from: r.languageSkillLevels.userId,
			to: r.users.id
		}),
	},
	learnerCallScenarios: {
		goal: r.one.goals({
			from: r.learnerCallScenarios.goalId,
			to: r.goals.id
		}),
		user: r.one.users({
			from: r.learnerCallScenarios.userId,
			to: r.users.id
		}),
	},
	learnerConditions: {
		user: r.one.users({
			from: r.learnerConditions.userId,
			to: r.users.id
		}),
	},
	learnerLanguages: {
		user: r.one.users({
			from: r.learnerLanguages.userId,
			to: r.users.id
		}),
	},
	mindMaps: {
		users: r.many.users({
			from: r.mindMaps.id.through(r.learnerMindMaps.mindMapId),
			to: r.users.id.through(r.learnerMindMaps.userId),
			alias: "mindMaps_id_users_id_via_learnerMindMaps"
		}),
		learnerMindMaps: r.many.learnerMindMaps(),
		user: r.one.users({
			from: r.mindMaps.ownerId,
			to: r.users.id,
			alias: "mindMaps_ownerId_users_id"
		}),
	},
	learnerMindMaps: {
		mindMap: r.one.mindMaps({
			from: r.learnerMindMaps.mindMapId,
			to: r.mindMaps.id
		}),
		user: r.one.users({
			from: r.learnerMindMaps.userId,
			to: r.users.id
		}),
	},
	learnerSayings: {
		goal: r.one.goals({
			from: r.learnerSayings.goalId,
			to: r.goals.id
		}),
		user: r.one.users({
			from: r.learnerSayings.userId,
			to: r.users.id
		}),
		teachingChanges: r.many.teachingChanges(),
	},
	learnerSkills: {
		skill: r.one.skills({
			from: r.learnerSkills.skillId,
			to: r.skills.id
		}),
		user: r.one.users({
			from: r.learnerSkills.userId,
			to: r.users.id
		}),
	},
	learnerSources: {
		source: r.one.sources({
			from: r.learnerSources.sourceId,
			to: r.sources.id
		}),
		user: r.one.users({
			from: r.learnerSources.userId,
			to: r.users.id
		}),
	},
	learnerWords: {
		user: r.one.users({
			from: r.learnerWords.userId,
			to: r.users.id
		}),
	},
	learningEvents: {
		user: r.one.users({
			from: r.learningEvents.userId,
			to: r.users.id
		}),
	},
	lessonQualityDecisions: {
		libraryLesson: r.one.libraryLessons({
			from: r.lessonQualityDecisions.lessonId,
			to: r.libraryLessons.id
		}),
	},
	lessonQuestionThreads: {
		libraryChapter: r.one.libraryChapters({
			from: r.lessonQuestionThreads.chapterId,
			to: r.libraryChapters.id
		}),
		goalGoalId: r.one.goals({
			from: r.lessonQuestionThreads.goalId,
			to: r.goals.id,
			alias: "lessonQuestionThreads_goalId_goals_id"
		}),
		item: r.one.items({
			from: r.lessonQuestionThreads.itemId,
			to: r.items.id
		}),
		languageConversation: r.one.languageConversations({
			from: r.lessonQuestionThreads.languageConversationId,
			to: r.languageConversations.id
		}),
		libraryLesson: r.one.libraryLessons({
			from: r.lessonQuestionThreads.libraryLessonId,
			to: r.libraryLessons.id
		}),
		mockExam: r.one.mockExams({
			from: r.lessonQuestionThreads.mockExamId,
			to: r.mockExams.id
		}),
		goalSubjectGoalId: r.one.goals({
			from: r.lessonQuestionThreads.subjectGoalId,
			to: r.goals.id,
			alias: "lessonQuestionThreads_subjectGoalId_goals_id"
		}),
		user: r.one.users({
			from: r.lessonQuestionThreads.userId,
			to: r.users.id
		}),
		lessonQuestions: r.many.lessonQuestions(),
	},
	lessonQuestions: {
		goal: r.one.goals({
			from: r.lessonQuestions.goalId,
			to: r.goals.id
		}),
		libraryStep: r.one.librarySteps({
			from: r.lessonQuestions.libraryStepId,
			to: r.librarySteps.id
		}),
		planChange: r.one.planChanges({
			from: r.lessonQuestions.planChangeId,
			to: r.planChanges.id
		}),
		tutorSharedAnswer: r.one.tutorSharedAnswers({
			from: r.lessonQuestions.sharedAnswerId,
			to: r.tutorSharedAnswers.id
		}),
		lessonQuestionThread: r.one.lessonQuestionThreads({
			from: r.lessonQuestions.threadId,
			to: r.lessonQuestionThreads.id
		}),
		teachingChanges: r.one.teachingChanges(),
	},
	planChanges: {
		lessonQuestions: r.many.lessonQuestions(),
		planChangeSnapshots: r.one.planChangeSnapshots(),
		plan: r.one.plans({
			from: r.planChanges.planId,
			to: r.plans.id
		}),
	},
	tutorSharedAnswers: {
		lessonQuestions: r.many.lessonQuestions(),
		libraryStep: r.one.librarySteps({
			from: r.tutorSharedAnswers.stepId,
			to: r.librarySteps.id
		}),
	},
	sentences: {
		libraryLessons: r.many.libraryLessons(),
		lessonSentences: r.many.lessonSentences(),
		librarySteps: r.many.librarySteps(),
		pronunciationReviews: r.many.pronunciationReviews(),
		organization: r.one.organizations({
			from: r.sentences.organizationId,
			to: r.organizations.id
		}),
	},
	lessonSentences: {
		libraryLesson: r.one.libraryLessons({
			from: r.lessonSentences.lessonId,
			to: r.libraryLessons.id
		}),
		sentence: r.one.sentences({
			from: r.lessonSentences.sentenceId,
			to: r.sentences.id
		}),
	},
	lessonSkills: {
		libraryLesson: r.one.libraryLessons({
			from: r.lessonSkills.lessonId,
			to: r.libraryLessons.id
		}),
		skill: r.one.skills({
			from: r.lessonSkills.skillId,
			to: r.skills.id
		}),
	},
	words: {
		libraryLessons: r.many.libraryLessons(),
		lessonWords: r.many.lessonWords(),
		librarySteps: r.many.librarySteps(),
		pronunciationReviews: r.many.pronunciationReviews(),
		wordPronunciations: r.many.wordPronunciations(),
		organization: r.one.organizations({
			from: r.words.organizationId,
			to: r.organizations.id
		}),
	},
	lessonWords: {
		libraryLesson: r.one.libraryLessons({
			from: r.lessonWords.lessonId,
			to: r.libraryLessons.id
		}),
		word: r.one.words({
			from: r.lessonWords.wordId,
			to: r.words.id
		}),
	},
	libraryLessonDataTables: {
		dataTable: r.one.dataTables({
			from: r.libraryLessonDataTables.dataTableId,
			to: r.dataTables.id
		}),
		libraryLesson: r.one.libraryLessons({
			from: r.libraryLessonDataTables.lessonId,
			to: r.libraryLessons.id
		}),
	},
	libraryLessonSources: {
		libraryLesson: r.one.libraryLessons({
			from: r.libraryLessonSources.lessonId,
			to: r.libraryLessons.id
		}),
		source: r.one.sources({
			from: r.libraryLessonSources.sourceId,
			to: r.sources.id
		}),
	},
	libraryStepOptionPictures: {
		mediaAsset: r.one.mediaAssets({
			from: r.libraryStepOptionPictures.mediaAssetId,
			to: r.mediaAssets.id
		}),
		libraryStep: r.one.librarySteps({
			from: r.libraryStepOptionPictures.stepId,
			to: r.librarySteps.id
		}),
	},
	libraryStepSources: {
		source: r.one.sources({
			from: r.libraryStepSources.sourceId,
			to: r.sources.id
		}),
		libraryStep: r.one.librarySteps({
			from: r.libraryStepSources.stepId,
			to: r.librarySteps.id
		}),
	},
	liveCallConnections: {
		user: r.one.users({
			from: r.liveCallConnections.userId,
			to: r.users.id
		}),
	},
	localizedExamSkillGraphs: {
		examBlueprint: r.one.examBlueprints({
			from: r.localizedExamSkillGraphs.examBlueprintId,
			to: r.examBlueprints.id
		}),
		course: r.one.courses({
			from: r.localizedExamSkillGraphs.primaryCourseId,
			to: r.courses.id
		}),
	},
	members: {
		organization: r.one.organizations({
			from: r.members.organizationId,
			to: r.organizations.id
		}),
		user: r.one.users({
			from: r.members.userId,
			to: r.users.id
		}),
	},
	milestones: {
		user: r.one.users({
			from: r.milestones.userId,
			to: r.users.id
		}),
	},
	mistakePatterns: {
		user: r.one.users({
			from: r.mistakePatterns.userId,
			to: r.users.id
		}),
	},
	mistakePracticeRounds: {
		user: r.one.users({
			from: r.mistakePracticeRounds.userId,
			to: r.users.id
		}),
	},
	mistakes: {
		attempt: r.one.attempts({
			from: r.mistakes.attemptId,
			to: r.attempts.id
		}),
		item: r.one.items({
			from: r.mistakes.itemId,
			to: r.items.id
		}),
		skill: r.one.skills({
			from: r.mistakes.skillId,
			to: r.skills.id
		}),
		libraryStep: r.one.librarySteps({
			from: r.mistakes.stepId,
			to: r.librarySteps.id
		}),
		user: r.one.users({
			from: r.mistakes.userId,
			to: r.users.id
		}),
	},
	mockExamAnswers: {
		mockExam: r.one.mockExams({
			from: r.mockExamAnswers.mockExamId,
			to: r.mockExams.id
		}),
	},
	mockItemUses: {
		item: r.one.items({
			from: r.mockItemUses.itemId,
			to: r.items.id
		}),
		mockExam: r.one.mockExams({
			from: r.mockItemUses.mockExamId,
			to: r.mockExams.id
		}),
		user: r.one.users({
			from: r.mockItemUses.userId,
			to: r.users.id
		}),
	},
	modelGrades: {
		user: r.one.users({
			from: r.modelGrades.userId,
			to: r.users.id
		}),
	},
	newsletterSubscribers: {
		user: r.one.users({
			from: r.newsletterSubscribers.userId,
			to: r.users.id
		}),
	},
	oauthAccessTokens: {
		oauthClient: r.one.oauthClients({
			from: r.oauthAccessTokens.clientId,
			to: r.oauthClients.clientId
		}),
		oauthRefreshToken: r.one.oauthRefreshTokens({
			from: r.oauthAccessTokens.refreshId,
			to: r.oauthRefreshTokens.id
		}),
		session: r.one.sessions({
			from: r.oauthAccessTokens.sessionId,
			to: r.sessions.id
		}),
		user: r.one.users({
			from: r.oauthAccessTokens.userId,
			to: r.users.id
		}),
	},
	oauthClients: {
		oauthAccessTokens: r.many.oauthAccessTokens(),
		oauthResources: r.many.oauthResources({
			from: r.oauthClients.clientId.through(r.oauthClientResources.clientId),
			to: r.oauthResources.identifier.through(r.oauthClientResources.resourceId)
		}),
		oauthClientResources: r.many.oauthClientResources(),
		user: r.one.users({
			from: r.oauthClients.userId,
			to: r.users.id,
			alias: "oauthClients_userId_users_id"
		}),
		users: r.many.users({
			from: r.oauthClients.clientId.through(r.oauthConsents.clientId),
			to: r.users.id.through(r.oauthConsents.userId),
			alias: "oauthClients_clientId_users_id_via_oauthConsents"
		}),
		oauthConsents: r.many.oauthConsents(),
		oauthRefreshTokens: r.many.oauthRefreshTokens(),
	},
	oauthRefreshTokens: {
		oauthAccessTokens: r.many.oauthAccessTokens(),
		oauthClient: r.one.oauthClients({
			from: r.oauthRefreshTokens.clientId,
			to: r.oauthClients.clientId
		}),
		session: r.one.sessions({
			from: r.oauthRefreshTokens.sessionId,
			to: r.sessions.id
		}),
		user: r.one.users({
			from: r.oauthRefreshTokens.userId,
			to: r.users.id
		}),
	},
	sessions: {
		oauthAccessTokens: r.many.oauthAccessTokens(),
		oauthRefreshTokens: r.many.oauthRefreshTokens(),
		restoreKeys: r.one.restoreKeys(),
		user: r.one.users({
			from: r.sessions.userId,
			to: r.users.id,
			alias: "sessions_userId_users_id"
		}),
		users: r.many.users({
			from: r.sessions.id.through(r.studyReminders.pushSessionId),
			to: r.users.id.through(r.studyReminders.userId),
			alias: "sessions_id_users_id_via_studyReminders"
		}),
		studyReminders: r.many.studyReminders(),
	},
	oauthResources: {
		oauthClients: r.many.oauthClients(),
		oauthClientResources: r.many.oauthClientResources(),
	},
	oauthClientResources: {
		oauthClient: r.one.oauthClients({
			from: r.oauthClientResources.clientId,
			to: r.oauthClients.clientId
		}),
		oauthResource: r.one.oauthResources({
			from: r.oauthClientResources.resourceId,
			to: r.oauthResources.identifier
		}),
	},
	oauthConsents: {
		oauthClient: r.one.oauthClients({
			from: r.oauthConsents.clientId,
			to: r.oauthClients.clientId
		}),
		user: r.one.users({
			from: r.oauthConsents.userId,
			to: r.users.id
		}),
	},
	onboardingMissions: {
		user: r.one.users({
			from: r.onboardingMissions.userId,
			to: r.users.id
		}),
	},
	passkeys: {
		user: r.one.users({
			from: r.passkeys.userId,
			to: r.users.id
		}),
	},
	planChangeSnapshots: {
		planChange: r.one.planChanges({
			from: r.planChangeSnapshots.changeId,
			to: r.planChanges.id
		}),
	},
	plans: {
		planChanges: r.many.planChanges(),
		planItems: r.many.planItems(),
		goal: r.one.goals({
			from: r.plans.goalId,
			to: r.goals.id
		}),
	},
	planItems: {
		libraryChapter: r.one.libraryChapters({
			from: r.planItems.chapterId,
			to: r.libraryChapters.id
		}),
		libraryLesson: r.one.libraryLessons({
			from: r.planItems.lessonId,
			to: r.libraryLessons.id
		}),
		plan: r.one.plans({
			from: r.planItems.planId,
			to: r.plans.id
		}),
		skill: r.one.skills({
			from: r.planItems.skillId,
			to: r.skills.id
		}),
	},
	profileAnswers: {
		user: r.one.users({
			from: r.profileAnswers.userId,
			to: r.users.id
		}),
	},
	pronunciationReviews: {
		sentence: r.one.sentences({
			from: r.pronunciationReviews.sentenceId,
			to: r.sentences.id
		}),
		user: r.one.users({
			from: r.pronunciationReviews.userId,
			to: r.users.id
		}),
		word: r.one.words({
			from: r.pronunciationReviews.wordId,
			to: r.words.id
		}),
	},
	restoreKeys: {
		session: r.one.sessions({
			from: r.restoreKeys.sessionId,
			to: r.sessions.id
		}),
	},
	savedLessons: {
		user: r.one.users({
			from: r.savedLessons.userId,
			to: r.users.id
		}),
	},
	savedMindMaps: {
		user: r.one.users({
			from: r.savedMindMaps.userId,
			to: r.users.id
		}),
	},
	skillOutlineAsks: {
		goal: r.one.goals({
			from: r.skillOutlineAsks.goalId,
			to: r.goals.id
		}),
	},
	skillPrerequisites: {
		skillPrerequisiteId: r.one.skills({
			from: r.skillPrerequisites.prerequisiteId,
			to: r.skills.id,
			alias: "skillPrerequisites_prerequisiteId_skills_id"
		}),
		skillSkillId: r.one.skills({
			from: r.skillPrerequisites.skillId,
			to: r.skills.id,
			alias: "skillPrerequisites_skillId_skills_id"
		}),
	},
	sourceLookups: {
		source: r.one.sources({
			from: r.sourceLookups.sourceId,
			to: r.sources.id
		}),
	},
	sourceRedirects: {
		source: r.one.sources({
			from: r.sourceRedirects.toId,
			to: r.sources.id
		}),
		user: r.one.users({
			from: r.sourceRedirects.userId,
			to: r.users.id
		}),
	},
	sourceUploads: {
		source: r.one.sources({
			from: r.sourceUploads.sourceId,
			to: r.sources.id
		}),
		user: r.one.users({
			from: r.sourceUploads.userId,
			to: r.users.id
		}),
	},
	spokenTakes: {
		userLabeledById: r.one.users({
			from: r.spokenTakes.labeledById,
			to: r.users.id,
			alias: "spokenTakes_labeledById_users_id"
		}),
		userUserId: r.one.users({
			from: r.spokenTakes.userId,
			to: r.users.id,
			alias: "spokenTakes_userId_users_id"
		}),
	},
	staffJobItems: {
		staffJob: r.one.staffJobs({
			from: r.staffJobItems.jobId,
			to: r.staffJobs.id
		}),
	},
	staffJobs: {
		staffJobItems: r.many.staffJobItems(),
	},
	stepExampleLines: {
		libraryStep: r.one.librarySteps({
			from: r.stepExampleLines.stepId,
			to: r.librarySteps.id
		}),
		user: r.one.users({
			from: r.stepExampleLines.userId,
			to: r.users.id
		}),
	},
	studyReminders: {
		session: r.one.sessions({
			from: r.studyReminders.pushSessionId,
			to: r.sessions.id
		}),
		user: r.one.users({
			from: r.studyReminders.userId,
			to: r.users.id
		}),
	},
	targetCutoffs: {
		examBlueprint: r.one.examBlueprints({
			from: r.targetCutoffs.examBlueprintId,
			to: r.examBlueprints.id
		}),
	},
	teachingChanges: {
		tutorFigure: r.one.tutorFigures({
			from: r.teachingChanges.figureId,
			to: r.tutorFigures.id
		}),
		goal: r.one.goals({
			from: r.teachingChanges.goalId,
			to: r.goals.id
		}),
		lessonQuestion: r.one.lessonQuestions({
			from: r.teachingChanges.questionId,
			to: r.lessonQuestions.id
		}),
		learnerSaying: r.one.learnerSayings({
			from: r.teachingChanges.sayingId,
			to: r.learnerSayings.id
		}),
		user: r.one.users({
			from: r.teachingChanges.userId,
			to: r.users.id
		}),
	},
	tutorFigures: {
		teachingChanges: r.many.teachingChanges(),
		libraryStep: r.one.librarySteps({
			from: r.tutorFigures.stepId,
			to: r.librarySteps.id
		}),
	},
	testOutClaims: {
		user: r.one.users({
			from: r.testOutClaims.userId,
			to: r.users.id
		}),
	},
	testOuts: {
		goal: r.one.goals({
			from: r.testOuts.goalId,
			to: r.goals.id
		}),
		user: r.one.users({
			from: r.testOuts.userId,
			to: r.users.id
		}),
	},
	tutorQuestionActivity: {
		goal: r.one.goals({
			from: r.tutorQuestionActivity.goalId,
			to: r.goals.id
		}),
		user: r.one.users({
			from: r.tutorQuestionActivity.userId,
			to: r.users.id
		}),
	},
	usageRecords: {
		user: r.one.users({
			from: r.usageRecords.userId,
			to: r.users.id
		}),
	},
	userLearningProfiles: {
		goal: r.one.goals({
			from: r.userLearningProfiles.activeGoalId,
			to: r.goals.id
		}),
		user: r.one.users({
			from: r.userLearningProfiles.userId,
			to: r.users.id
		}),
	},
	userProgress: {
		user: r.one.users({
			from: r.userProgress.userId,
			to: r.users.id
		}),
	},
	wordMeaningReviews: {
		user: r.one.users({
			from: r.wordMeaningReviews.userId,
			to: r.users.id
		}),
	},
	wordPronunciations: {
		word: r.one.words({
			from: r.wordPronunciations.wordId,
			to: r.words.id
		}),
	},
	writingAdmissions: {
		user: r.one.users({
			from: r.writingAdmissions.userId,
			to: r.users.id
		}),
	},
}))