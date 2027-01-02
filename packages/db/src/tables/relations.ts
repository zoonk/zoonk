import { defineRelations } from "drizzle-orm";
import * as tables from "./index";

export const relations = defineRelations(tables, (r) => ({
  absences: {
    messages: r.many.schoolMessages({
      from: [r.absences.schoolId, r.absences.id],
      to: [r.schoolMessages.schoolId, r.schoolMessages.absenceId],
    }),
    person: r.one.schoolPeople({
      from: [r.absences.schoolId, r.absences.personId],
      optional: false,
      to: [r.schoolPeople.schoolId, r.schoolPeople.id],
    }),
  },
  academyCourses: {
    course: r.one.courses({ from: r.academyCourses.courseId, optional: false, to: r.courses.id }),
    original: r.one.academyCourses({
      from: r.academyCourses.originalId,
      to: r.academyCourses.courseId,
    }),
    product: r.one.products({ from: r.academyCourses.productId, to: r.products.id }),
    translations: r.many.academyCourses({
      from: r.academyCourses.courseId,
      to: r.academyCourses.originalId,
    }),
  },
  accounts: { user: r.one.users({ from: r.accounts.userId, optional: false, to: r.users.id }) },
  aiCalls: {
    goal: r.one.goals({ from: r.aiCalls.goalId, to: r.goals.id }),
    user: r.one.users({ from: r.aiCalls.userId, to: r.users.id }),
  },
  anonymousExamResults: {
    examBlueprint: r.one.examBlueprints({
      from: r.anonymousExamResults.examBlueprintId,
      optional: false,
      to: r.examBlueprints.id,
    }),
  },
  anonymousFirstAnswers: {
    item: r.one.items({ from: r.anonymousFirstAnswers.itemId, optional: false, to: r.items.id }),
  },
  anonymousMockAnswers: {
    examBlueprint: r.one.examBlueprints({
      from: r.anonymousMockAnswers.examBlueprintId,
      optional: false,
      to: r.examBlueprints.id,
    }),
  },
  answerExplanations: {
    item: r.one.items({ from: r.answerExplanations.itemId, to: r.items.id }),
    step: r.one.steps({ from: r.answerExplanations.stepId, to: r.steps.id }),
  },
  assignments: {
    classSubject: r.one.classSubjects({
      from: [r.assignments.schoolId, r.assignments.classId, r.assignments.classSubjectId],
      optional: false,
      to: [r.classSubjects.schoolId, r.classSubjects.classId, r.classSubjects.id],
    }),
    columns: r.many.markColumns({
      from: [r.assignments.schoolId, r.assignments.id],
      to: [r.markColumns.schoolId, r.markColumns.assignmentId],
    }),
    works: r.many.works({
      from: [r.assignments.schoolId, r.assignments.classId, r.assignments.id],
      to: [r.works.schoolId, r.works.classId, r.works.assignmentId],
    }),
  },
  attempts: {
    item: r.one.items({ from: r.attempts.itemId, to: r.items.id }),
    mistakes: r.many.mistakes({ from: r.attempts.id, to: r.mistakes.attemptId }),
    mockExam: r.one.mockExams({ from: r.attempts.mockExamId, to: r.mockExams.id }),
    skill: r.one.skills({ from: r.attempts.skillId, to: r.skills.id }),
    step: r.one.steps({ from: r.attempts.stepId, to: r.steps.id }),
    studySession: r.one.studySessions({ from: r.attempts.studySessionId, to: r.studySessions.id }),
    user: r.one.users({ from: r.attempts.userId, optional: false, to: r.users.id }),
  },
  attendanceMarks: {
    enrollment: r.one.enrollments({
      from: [r.attendanceMarks.schoolId, r.attendanceMarks.classId, r.attendanceMarks.enrollmentId],
      optional: false,
      to: [r.enrollments.schoolId, r.enrollments.classId, r.enrollments.id],
    }),
    roll: r.one.attendanceRolls({
      from: [r.attendanceMarks.schoolId, r.attendanceMarks.classId, r.attendanceMarks.rollId],
      optional: false,
      to: [r.attendanceRolls.schoolId, r.attendanceRolls.classId, r.attendanceRolls.id],
    }),
  },
  attendanceRolls: {
    classSubject: r.one.classSubjects({
      from: [
        r.attendanceRolls.schoolId,
        r.attendanceRolls.classId,
        r.attendanceRolls.classSubjectId,
      ],
      to: [r.classSubjects.schoolId, r.classSubjects.classId, r.classSubjects.id],
    }),
    marks: r.many.attendanceMarks({
      from: [r.attendanceRolls.schoolId, r.attendanceRolls.classId, r.attendanceRolls.id],
      to: [r.attendanceMarks.schoolId, r.attendanceMarks.classId, r.attendanceMarks.rollId],
    }),
    schoolClass: r.one.schoolClasses({
      from: [r.attendanceRolls.schoolId, r.attendanceRolls.classId],
      optional: false,
      to: [r.schoolClasses.schoolId, r.schoolClasses.id],
    }),
  },
  blocks: {
    blocked: r.one.users({
      alias: "blocked",
      from: r.blocks.blockedId,
      optional: false,
      to: r.users.id,
    }),
    user: r.one.users({ alias: "blocker", from: r.blocks.userId, optional: false, to: r.users.id }),
  },
  brandAttachments: {
    organization: r.one.organizations({
      from: r.brandAttachments.organizationId,
      optional: false,
      to: r.organizations.id,
    }),
    uploadedBy: r.one.users({ from: r.brandAttachments.uploadedById, to: r.users.id }),
  },
  brandBillNotices: {
    period: r.one.brandPeriods({
      from: r.brandBillNotices.periodId,
      optional: false,
      to: r.brandPeriods.id,
    }),
  },
  brandLookups: {
    organization: r.one.organizations({
      from: r.brandLookups.organizationId,
      to: r.organizations.id,
    }),
  },
  brandCharges: {
    period: r.one.brandPeriods({
      from: r.brandCharges.periodId,
      optional: false,
      to: r.brandPeriods.id,
    }),
  },
  brandClaimDisputes: {
    organization: r.one.organizations({
      from: r.brandClaimDisputes.organizationId,
      optional: false,
      to: r.organizations.id,
    }),
    settledBy: r.one.users({ from: r.brandClaimDisputes.settledById, to: r.users.id }),
    user: r.one.users({ from: r.brandClaimDisputes.userId, optional: false, to: r.users.id }),
  },
  brandDocumentSources: {
    document: r.one.brandDocuments({
      from: r.brandDocumentSources.documentId,
      optional: false,
      to: r.brandDocuments.id,
    }),
    source: r.one.sources({
      from: r.brandDocumentSources.sourceId,
      optional: false,
      to: r.sources.id,
    }),
  },
  brandDocuments: {
    organization: r.one.organizations({
      from: r.brandDocuments.organizationId,
      optional: false,
      to: r.organizations.id,
    }),
    products: r.many.products({ from: r.brandDocuments.id, to: r.products.websiteDocumentId }),
    sources: r.many.brandDocumentSources({
      from: r.brandDocuments.id,
      to: r.brandDocumentSources.documentId,
    }),
  },
  brandFinishes: {
    organization: r.one.organizations({
      from: r.brandFinishes.organizationId,
      optional: false,
      to: r.organizations.id,
    }),
    user: r.one.users({ from: r.brandFinishes.userId, optional: false, to: r.users.id }),
  },
  brandFonts: {
    organization: r.one.organizations({
      from: r.brandFonts.organizationId,
      optional: false,
      to: r.organizations.id,
    }),
  },
  brandGuestSpendDays: {
    organization: r.one.organizations({
      from: r.brandGuestSpendDays.organizationId,
      optional: false,
      to: r.organizations.id,
    }),
  },
  brandHandoverAgreements: {
    handover: r.one.brandHandovers({
      from: r.brandHandoverAgreements.handoverId,
      optional: false,
      to: r.brandHandovers.id,
    }),
    user: r.one.users({ from: r.brandHandoverAgreements.userId, optional: false, to: r.users.id }),
  },
  brandHandoverPeople: {
    handover: r.one.brandHandovers({
      from: r.brandHandoverPeople.handoverId,
      optional: false,
      to: r.brandHandovers.id,
    }),
    user: r.one.users({ from: r.brandHandoverPeople.userId, optional: false, to: r.users.id }),
  },
  brandHandovers: {
    agreements: r.many.brandHandoverAgreements({
      from: r.brandHandovers.id,
      to: r.brandHandoverAgreements.handoverId,
    }),
    follows: r.many.follows({ from: r.brandHandovers.id, to: r.follows.handoverId }),
    hidden: r.one.organizations({
      from: r.brandHandovers.hiddenId,
      optional: false,
      to: r.organizations.id,
    }),
    organization: r.one.organizations({
      from: r.brandHandovers.organizationId,
      optional: false,
      to: r.organizations.id,
    }),
    people: r.many.brandHandoverPeople({
      from: r.brandHandovers.id,
      to: r.brandHandoverPeople.handoverId,
    }),
  },
  brandHolds: {
    period: r.one.brandPeriods({
      from: r.brandHolds.periodId,
      optional: false,
      to: r.brandPeriods.id,
    }),
  },
  brandLessonDays: {
    lesson: r.one.lessons({ from: r.brandLessonDays.lessonId, optional: false, to: r.lessons.id }),
  },
  brandDraftAsks: {
    draft: r.one.brandLessonDrafts({ from: r.brandDraftAsks.id, to: r.brandLessonDrafts.id }),
    lesson: r.one.lessons({ from: r.brandDraftAsks.lessonId, to: r.lessons.id }),
    organization: r.one.organizations({
      from: r.brandDraftAsks.organizationId,
      optional: false,
      to: r.organizations.id,
    }),
  },
  brandLessonDrafts: {
    ask: r.one.brandDraftAsks({ from: r.brandLessonDrafts.id, to: r.brandDraftAsks.id }),
    lesson: r.one.lessons({ from: r.brandLessonDrafts.lessonId, to: r.lessons.id }),
    organization: r.one.organizations({
      from: r.brandLessonDrafts.organizationId,
      optional: false,
      to: r.organizations.id,
    }),
  },
  brandOpenings: {
    course: r.one.courses({ from: r.brandOpenings.courseId, to: r.courses.id }),
    goals: r.many.goals({ from: r.brandOpenings.id, to: r.goals.brandOpeningId }),
    /** Without the ones the company took out, which nobody reads and no model is asked about. */
    lines: r.many.openingLines({
      from: r.brandOpenings.id,
      to: r.openingLines.openingId,
      where: { position: { isNotNull: true } },
    }),
    organization: r.one.organizations({
      from: r.brandOpenings.organizationId,
      optional: false,
      to: r.organizations.id,
    }),
    products: r.many.openingProducts({ from: r.brandOpenings.id, to: r.openingProducts.openingId }),
    source: r.one.sources({ from: r.brandOpenings.sourceId, to: r.sources.id }),
  },
  brandPages: {
    organization: r.one.organizations({
      from: r.brandPages.organizationId,
      optional: false,
      to: r.organizations.id,
    }),
  },
  brandPastAddresses: {
    organization: r.one.organizations({
      from: r.brandPastAddresses.organizationId,
      optional: false,
      to: r.organizations.id,
    }),
  },
  brandPeople: {
    currentGoal: r.one.goals({ from: r.brandPeople.currentGoalId, to: r.goals.id }),
    organization: r.one.organizations({
      from: r.brandPeople.organizationId,
      optional: false,
      to: r.organizations.id,
    }),
    user: r.one.users({ from: r.brandPeople.userId, optional: false, to: r.users.id }),
  },
  brandPeriods: {
    charges: r.many.brandCharges({ from: r.brandPeriods.id, to: r.brandCharges.periodId }),
    holds: r.many.brandHolds({ from: r.brandPeriods.id, to: r.brandHolds.periodId }),
    notices: r.many.brandBillNotices({ from: r.brandPeriods.id, to: r.brandBillNotices.periodId }),
    organization: r.one.organizations({
      from: r.brandPeriods.organizationId,
      optional: false,
      to: r.organizations.id,
    }),
    subscription: r.one.subscriptions({
      from: r.brandPeriods.subscriptionId,
      optional: false,
      to: r.subscriptions.id,
    }),
    unpaidInvoices: r.many.brandUnpaidInvoices({
      from: r.brandPeriods.id,
      to: r.brandUnpaidInvoices.periodId,
    }),
  },
  brandProblemProducts: {
    problem: r.one.brandProblems({
      from: r.brandProblemProducts.problemId,
      optional: false,
      to: r.brandProblems.id,
    }),
    product: r.one.products({
      from: r.brandProblemProducts.productId,
      optional: false,
      to: r.products.id,
    }),
  },
  brandProblems: {
    course: r.one.courses({ from: r.brandProblems.courseId, to: r.courses.id }),
    goals: r.many.goals({ from: r.brandProblems.id, to: r.goals.brandProblemId }),
    merged: r.many.brandProblems({ from: r.brandProblems.id, to: r.brandProblems.mergedIntoId }),
    mergedInto: r.one.brandProblems({ from: r.brandProblems.mergedIntoId, to: r.brandProblems.id }),
    onboardingDrafts: r.many.onboardingDrafts({
      from: r.brandProblems.id,
      to: r.onboardingDrafts.brandProblemId,
    }),
    organization: r.one.organizations({
      from: r.brandProblems.organizationId,
      optional: false,
      to: r.organizations.id,
    }),
    products: r.many.brandProblemProducts({
      from: r.brandProblems.id,
      to: r.brandProblemProducts.problemId,
    }),
  },
  brandScreenDays: {
    lesson: r.one.lessons({ from: r.brandScreenDays.lessonId, optional: false, to: r.lessons.id }),
  },
  brandSites: {
    organization: r.one.organizations({
      from: r.brandSites.organizationId,
      optional: false,
      to: r.organizations.id,
    }),
  },
  brandTopicWords: {
    topic: r.one.brandTopics({
      from: r.brandTopicWords.topicId,
      optional: false,
      to: r.brandTopics.id,
    }),
  },
  brandTopics: {
    courses: r.many.courses({ from: r.brandTopics.id, to: r.courses.brandTopicId }),
    organization: r.one.organizations({
      from: r.brandTopics.organizationId,
      optional: false,
      to: r.organizations.id,
    }),
    words: r.many.brandTopicWords({ from: r.brandTopics.id, to: r.brandTopicWords.topicId }),
  },
  brandUnpaidInvoices: {
    period: r.one.brandPeriods({
      from: r.brandUnpaidInvoices.periodId,
      optional: false,
      to: r.brandPeriods.id,
    }),
  },
  certificates: {
    course: r.one.courses({ from: r.certificates.courseId, to: r.courses.id }),
    goal: r.one.goals({ from: r.certificates.goalId, to: r.goals.id }),
    profileSkills: r.many.profileSkills({
      from: r.certificates.id,
      to: r.profileSkills.certificateId,
    }),
    user: r.one.users({ from: r.certificates.userId, to: r.users.id }),
  },
  chapterLessons: {
    chapter: r.one.chapters({
      from: r.chapterLessons.chapterId,
      optional: false,
      to: r.chapters.id,
    }),
    lesson: r.one.lessons({ from: r.chapterLessons.lessonId, optional: false, to: r.lessons.id }),
  },
  chapterMindMaps: {
    chapter: r.one.chapters({
      from: r.chapterMindMaps.chapterId,
      optional: false,
      to: r.chapters.id,
    }),
  },
  chapterSkills: {
    chapter: r.one.chapters({
      from: r.chapterSkills.chapterId,
      optional: false,
      to: r.chapters.id,
    }),
    skill: r.one.skills({ from: r.chapterSkills.skillId, optional: false, to: r.skills.id }),
  },
  chapterSources: {
    chapter: r.one.chapters({
      from: r.chapterSources.chapterId,
      optional: false,
      to: r.chapters.id,
    }),
    source: r.one.sources({ from: r.chapterSources.sourceId, optional: false, to: r.sources.id }),
  },
  chapters: {
    conversationScenarios: r.many.conversationScenarios({
      from: r.chapters.id,
      to: r.conversationScenarios.chapterId,
    }),
    conversations: r.many.languageConversations({
      from: r.chapters.id,
      to: r.languageConversations.chapterId,
    }),
    courses: r.many.courseChapters({ from: r.chapters.id, to: r.courseChapters.chapterId }),
    goalSkills: r.many.chapterSkills({ from: r.chapters.id, to: r.chapterSkills.chapterId }),
    homeCourse: r.one.courses({ from: r.chapters.homeCourseId, to: r.courses.id }),
    homeLessons: r.many.lessons({ from: r.chapters.id, to: r.lessons.homeChapterId }),
    lessons: r.many.chapterLessons({ from: r.chapters.id, to: r.chapterLessons.chapterId }),
    mindMap: r.one.chapterMindMaps({ from: r.chapters.id, to: r.chapterMindMaps.chapterId }),
    organization: r.one.organizations({ from: r.chapters.organizationId, to: r.organizations.id }),
    owner: r.one.users({ from: r.chapters.ownerId, to: r.users.id }),
    planItems: r.many.planItems({ from: r.chapters.id, to: r.planItems.chapterId }),
    questionThreads: r.many.lessonQuestionThreads({
      from: r.chapters.id,
      to: r.lessonQuestionThreads.chapterId,
    }),
    sources: r.many.chapterSources({ from: r.chapters.id, to: r.chapterSources.chapterId }),
    translations: r.many.chapters({ from: r.chapters.id, to: r.chapters.originalId }),
  },
  classSessions: {
    classSubject: r.one.classSubjects({
      from: [r.classSessions.schoolId, r.classSessions.classSubjectId],
      optional: false,
      to: [r.classSubjects.schoolId, r.classSubjects.id],
    }),
  },
  classSubjects: {
    assignments: r.many.assignments({
      from: [r.classSubjects.schoolId, r.classSubjects.classId, r.classSubjects.id],
      to: [r.assignments.schoolId, r.assignments.classId, r.assignments.classSubjectId],
    }),
    columns: r.many.markColumns({
      from: [r.classSubjects.schoolId, r.classSubjects.classId, r.classSubjects.id],
      to: [r.markColumns.schoolId, r.markColumns.classId, r.markColumns.classSubjectId],
    }),
    results: r.many.termResults({
      from: [r.classSubjects.schoolId, r.classSubjects.classId, r.classSubjects.id],
      to: [r.termResults.schoolId, r.termResults.classId, r.termResults.classSubjectId],
    }),
    roles: r.many.schoolRoles({
      from: [r.classSubjects.schoolId, r.classSubjects.id],
      to: [r.schoolRoles.schoolId, r.schoolRoles.classSubjectId],
    }),
    rolls: r.many.attendanceRolls({
      from: [r.classSubjects.schoolId, r.classSubjects.classId, r.classSubjects.id],
      to: [r.attendanceRolls.schoolId, r.attendanceRolls.classId, r.attendanceRolls.classSubjectId],
    }),
    schoolClass: r.one.schoolClasses({
      from: [r.classSubjects.schoolId, r.classSubjects.classId],
      optional: false,
      to: [r.schoolClasses.schoolId, r.schoolClasses.id],
    }),
    sessions: r.many.classSessions({
      from: [r.classSubjects.schoolId, r.classSubjects.id],
      to: [r.classSessions.schoolId, r.classSessions.classSubjectId],
    }),
  },
  codeRuns: { user: r.one.users({ from: r.codeRuns.userId, optional: false, to: r.users.id }) },
  concerns: {
    person: r.one.schoolPeople({
      from: [r.concerns.schoolId, r.concerns.personId],
      optional: false,
      to: [r.schoolPeople.schoolId, r.schoolPeople.id],
    }),
  },
  contacts: {
    person: r.one.schoolPeople({
      from: [r.contacts.schoolId, r.contacts.personId],
      optional: false,
      to: [r.schoolPeople.schoolId, r.schoolPeople.id],
    }),
    sessions: r.many.schoolSessions({
      from: [r.contacts.schoolId, r.contacts.id],
      to: [r.schoolSessions.schoolId, r.schoolSessions.contactId],
    }),
  },
  contentFixes: {
    decider: r.one.users({ from: r.contentFixes.deciderId, to: r.users.id }),
    feedback: r.one.feedback({ from: r.contentFixes.feedbackId, to: r.feedback.id }),
    proposer: r.one.users({ from: r.contentFixes.proposerId, to: r.users.id }),
    revertedBy: r.many.contentFixes({ from: r.contentFixes.id, to: r.contentFixes.revertsId }),
    reverts: r.one.contentFixes({ from: r.contentFixes.revertsId, to: r.contentFixes.id }),
  },
  contentReviewFlags: {
    item: r.one.items({ from: r.contentReviewFlags.itemId, to: r.items.id }),
    lesson: r.one.lessons({ from: r.contentReviewFlags.lessonId, to: r.lessons.id }),
    notice: r.one.sourceChangeNotices({
      from: r.contentReviewFlags.noticeId,
      optional: false,
      to: r.sourceChangeNotices.id,
    }),
  },
  contractPayments: {
    contract: r.one.organizationContracts({
      from: r.contractPayments.contractId,
      optional: false,
      to: r.organizationContracts.id,
    }),
  },
  conversationScenarios: {
    chapter: r.one.chapters({
      from: r.conversationScenarios.chapterId,
      optional: false,
      to: r.chapters.id,
    }),
  },
  courseCategories: {
    course: r.one.courses({ from: r.courseCategories.courseId, optional: false, to: r.courses.id }),
  },
  courseChapters: {
    chapter: r.one.chapters({
      from: r.courseChapters.chapterId,
      optional: false,
      to: r.chapters.id,
    }),
    course: r.one.courses({ from: r.courseChapters.courseId, optional: false, to: r.courses.id }),
  },
  courseFamilies: {
    courses: r.many.courses({ from: r.courseFamilies.id, to: r.courses.familyId }),
  },
  courses: {
    academyCourse: r.one.academyCourses({ from: r.courses.id, to: r.academyCourses.courseId }),
    brandOpenings: r.many.brandOpenings({ from: r.courses.id, to: r.brandOpenings.courseId }),
    brandProblems: r.many.brandProblems({ from: r.courses.id, to: r.brandProblems.courseId }),
    brandTopic: r.one.brandTopics({ from: r.courses.brandTopicId, to: r.brandTopics.id }),
    categories: r.many.courseCategories({ from: r.courses.id, to: r.courseCategories.courseId }),
    certificates: r.many.certificates({ from: r.courses.id, to: r.certificates.courseId }),
    courseChapters: r.many.courseChapters({ from: r.courses.id, to: r.courseChapters.courseId }),
    exam: r.one.exams({ from: r.courses.examId, to: r.exams.id }),
    family: r.one.courseFamilies({ from: r.courses.familyId, to: r.courseFamilies.id }),
    goFurtherLessons: r.many.lessons({ from: r.courses.id, to: r.lessons.goFurtherCourseId }),
    goals: r.many.goals({ from: r.courses.id, to: r.goals.primaryCourseId }),
    homeChapters: r.many.chapters({ from: r.courses.id, to: r.chapters.homeCourseId }),
    languageSkillGraphs: r.many.languageSkillGraphs({
      from: r.courses.id,
      to: r.languageSkillGraphs.primaryCourseId,
    }),
    listedAs: r.one.courses({ from: r.courses.listedAsId, to: r.courses.id }),
    listsCourses: r.many.courses({ from: r.courses.id, to: r.courses.listedAsId }),
    organization: r.one.organizations({ from: r.courses.organizationId, to: r.organizations.id }),
    pageRequests: r.many.pageRequests({ from: r.courses.id, to: r.pageRequests.courseId }),
    product: r.one.products({ from: r.courses.productId, to: r.products.id }),
    productRelease: r.one.productReleases({
      from: r.courses.productReleaseId,
      to: r.productReleases.id,
    }),
    starts: r.many.goals({ from: r.courses.id, to: r.goals.sourceCourseId }),
    user: r.one.users({ from: r.courses.userId, to: r.users.id }),
  },
  curriculumFrameworks: {
    items: r.many.curriculumItems({
      from: [r.curriculumFrameworks.schoolId, r.curriculumFrameworks.id],
      to: [r.curriculumItems.schoolId, r.curriculumItems.frameworkId],
    }),
  },
  curriculumItemLessons: {
    item: r.one.curriculumItems({
      from: [r.curriculumItemLessons.schoolId, r.curriculumItemLessons.itemId],
      optional: false,
      to: [r.curriculumItems.schoolId, r.curriculumItems.id],
    }),
  },
  curriculumItemSkills: {
    item: r.one.curriculumItems({
      from: [r.curriculumItemSkills.schoolId, r.curriculumItemSkills.itemId],
      optional: false,
      to: [r.curriculumItems.schoolId, r.curriculumItems.id],
    }),
  },
  curriculumItems: {
    children: r.many.curriculumItems({
      from: [r.curriculumItems.schoolId, r.curriculumItems.id],
      to: [r.curriculumItems.schoolId, r.curriculumItems.parentId],
    }),
    framework: r.one.curriculumFrameworks({
      from: [r.curriculumItems.schoolId, r.curriculumItems.frameworkId],
      optional: false,
      to: [r.curriculumFrameworks.schoolId, r.curriculumFrameworks.id],
    }),
    lessons: r.many.curriculumItemLessons({
      from: [r.curriculumItems.schoolId, r.curriculumItems.id],
      to: [r.curriculumItemLessons.schoolId, r.curriculumItemLessons.itemId],
    }),
    parent: r.one.curriculumItems({
      from: [r.curriculumItems.schoolId, r.curriculumItems.parentId],
      to: [r.curriculumItems.schoolId, r.curriculumItems.id],
    }),
    skills: r.many.curriculumItemSkills({
      from: [r.curriculumItems.schoolId, r.curriculumItems.id],
      to: [r.curriculumItemSkills.schoolId, r.curriculumItemSkills.itemId],
    }),
  },
  dailyProgress: {
    user: r.one.users({ from: r.dailyProgress.userId, optional: false, to: r.users.id }),
  },
  dataTables: {
    lessons: r.many.lessonDataTables({ from: r.dataTables.id, to: r.lessonDataTables.dataTableId }),
    source: r.one.sources({ from: r.dataTables.sourceId, to: r.sources.id }),
  },
  enrollments: {
    absentMarks: r.many.attendanceMarks({
      from: [r.enrollments.schoolId, r.enrollments.classId, r.enrollments.id],
      to: [r.attendanceMarks.schoolId, r.attendanceMarks.classId, r.attendanceMarks.enrollmentId],
    }),
    beside: r.one.enrollments({
      from: [r.enrollments.schoolId, r.enrollments.classId, r.enrollments.besideId],
      to: [r.enrollments.schoolId, r.enrollments.classId, r.enrollments.id],
    }),
    besides: r.many.enrollments({
      from: [r.enrollments.schoolId, r.enrollments.classId, r.enrollments.id],
      to: [r.enrollments.schoolId, r.enrollments.classId, r.enrollments.besideId],
    }),
    keys: r.many.schoolKeys({
      from: [r.enrollments.schoolId, r.enrollments.id],
      to: [r.schoolKeys.schoolId, r.schoolKeys.enrollmentId],
    }),
    marks: r.many.marks({
      from: [r.enrollments.schoolId, r.enrollments.classId, r.enrollments.id],
      to: [r.marks.schoolId, r.marks.classId, r.marks.enrollmentId],
    }),
    person: r.one.schoolPeople({
      from: [r.enrollments.schoolId, r.enrollments.personId],
      optional: false,
      to: [r.schoolPeople.schoolId, r.schoolPeople.id],
    }),
    results: r.many.termResults({
      from: [r.enrollments.schoolId, r.enrollments.classId, r.enrollments.id],
      to: [r.termResults.schoolId, r.termResults.classId, r.termResults.enrollmentId],
    }),
    schoolClass: r.one.schoolClasses({
      from: [r.enrollments.schoolId, r.enrollments.classId],
      optional: false,
      to: [r.schoolClasses.schoolId, r.schoolClasses.id],
    }),
    works: r.many.works({
      from: [
        r.enrollments.schoolId,
        r.enrollments.classId,
        r.enrollments.id,
        r.enrollments.personId,
      ],
      to: [r.works.schoolId, r.works.classId, r.works.enrollmentId, r.works.personId],
    }),
  },
  evaluationRuns: {
    goal: r.one.goals({ from: r.evaluationRuns.goalId, to: r.goals.id }),
    user: r.one.users({ from: r.evaluationRuns.userId, to: r.users.id }),
  },
  examBlueprintWords: {
    examBlueprint: r.one.examBlueprints({
      from: r.examBlueprintWords.examBlueprintId,
      optional: false,
      to: r.examBlueprints.id,
    }),
  },
  examBlueprints: {
    anonymousExamResults: r.many.anonymousExamResults({
      from: r.examBlueprints.id,
      to: r.anonymousExamResults.examBlueprintId,
    }),
    anonymousMockAnswers: r.many.anonymousMockAnswers({
      from: r.examBlueprints.id,
      to: r.anonymousMockAnswers.examBlueprintId,
    }),
    changeNotices: r.many.sourceChangeNotices({
      from: r.examBlueprints.id,
      to: r.sourceChangeNotices.examBlueprintId,
    }),
    courseWeights: r.many.examCourseWeights({
      from: r.examBlueprints.id,
      to: r.examCourseWeights.examBlueprintId,
    }),
    exam: r.one.exams({ from: r.examBlueprints.examId, optional: false, to: r.exams.id }),
    examResults: r.many.examResults({
      from: r.examBlueprints.id,
      to: r.examResults.examBlueprintId,
    }),
    goals: r.many.goals({ from: r.examBlueprints.id, to: r.goals.examBlueprintId }),
    itemSets: r.many.itemSets({ from: r.examBlueprints.id, to: r.itemSets.examBlueprintId }),
    items: r.many.items({ from: r.examBlueprints.id, to: r.items.examBlueprintId }),
    mockExams: r.many.mockExams({ from: r.examBlueprints.id, to: r.mockExams.examBlueprintId }),
    owner: r.one.users({ from: r.examBlueprints.ownerId, to: r.users.id }),
    skillGraphs: r.many.examSkillGraphs({
      from: r.examBlueprints.id,
      to: r.examSkillGraphs.examBlueprintId,
    }),
    source: r.one.sources({ from: r.examBlueprints.sourceId, to: r.sources.id }),
    targetCutoffs: r.many.targetCutoffs({
      from: r.examBlueprints.id,
      to: r.targetCutoffs.examBlueprintId,
    }),
    words: r.many.examBlueprintWords({
      from: r.examBlueprints.id,
      to: r.examBlueprintWords.examBlueprintId,
    }),
  },
  examCourseWeights: {
    examBlueprint: r.one.examBlueprints({
      from: r.examCourseWeights.examBlueprintId,
      optional: false,
      to: r.examBlueprints.id,
    }),
  },
  examResults: {
    examBlueprint: r.one.examBlueprints({
      from: r.examResults.examBlueprintId,
      to: r.examBlueprints.id,
    }),
    goal: r.one.goals({ from: r.examResults.goalId, to: r.goals.id }),
    user: r.one.users({ from: r.examResults.userId, optional: false, to: r.users.id }),
  },
  examSkillGraphs: {
    examBlueprint: r.one.examBlueprints({
      from: r.examSkillGraphs.examBlueprintId,
      optional: false,
      to: r.examBlueprints.id,
    }),
  },
  exams: {
    goals: r.many.goals({ from: r.exams.id, to: r.goals.examId }),
    mergedExams: r.many.exams({ from: r.exams.id, to: r.exams.mergedIntoId }),
    mergedInto: r.one.exams({ from: r.exams.mergedIntoId, to: r.exams.id }),
    owner: r.one.users({ from: r.exams.ownerId, to: r.users.id }),
    pages: r.many.courses({ from: r.exams.id, to: r.courses.examId }),
    readings: r.many.examBlueprints({ from: r.exams.id, to: r.examBlueprints.examId }),
  },
  feedback: {
    contentFixes: r.many.contentFixes({ from: r.feedback.id, to: r.contentFixes.feedbackId }),
    user: r.one.users({ from: r.feedback.userId, to: r.users.id }),
  },
  followUps: { user: r.one.users({ from: r.followUps.userId, optional: false, to: r.users.id }) },
  follows: {
    handover: r.one.brandHandovers({ from: r.follows.handoverId, to: r.brandHandovers.id }),
    organization: r.one.organizations({ from: r.follows.organizationId, to: r.organizations.id }),
    person: r.one.users({ alias: "followedPerson", from: r.follows.personId, to: r.users.id }),
    product: r.one.products({ from: r.follows.productId, to: r.products.id }),
    user: r.one.users({
      alias: "follower",
      from: r.follows.userId,
      optional: false,
      to: r.users.id,
    }),
  },
  goalSources: {
    goal: r.one.goals({ from: r.goalSources.goalId, optional: false, to: r.goals.id }),
    source: r.one.sources({ from: r.goalSources.sourceId, optional: false, to: r.sources.id }),
  },
  goalUnderstandings: {
    user: r.one.users({ from: r.goalUnderstandings.userId, optional: false, to: r.users.id }),
  },
  goals: {
    activeProfile: r.one.userLearningProfiles({
      from: r.goals.id,
      to: r.userLearningProfiles.activeGoalId,
    }),
    aiCalls: r.many.aiCalls({ from: r.goals.id, to: r.aiCalls.goalId }),
    brandOpening: r.one.brandOpenings({ from: r.goals.brandOpeningId, to: r.brandOpenings.id }),
    brandProblem: r.one.brandProblems({ from: r.goals.brandProblemId, to: r.brandProblems.id }),
    certificates: r.many.certificates({ from: r.goals.id, to: r.certificates.goalId }),
    currentFor: r.many.brandPeople({ from: r.goals.id, to: r.brandPeople.currentGoalId }),
    evaluationRuns: r.many.evaluationRuns({ from: r.goals.id, to: r.evaluationRuns.goalId }),
    exam: r.one.exams({ from: r.goals.examId, to: r.exams.id }),
    examBlueprint: r.one.examBlueprints({ from: r.goals.examBlueprintId, to: r.examBlueprints.id }),
    examResult: r.one.examResults({ from: r.goals.id, to: r.examResults.goalId }),
    goalSources: r.many.goalSources({ from: r.goals.id, to: r.goalSources.goalId }),
    languageConversations: r.many.languageConversations({
      from: r.goals.id,
      to: r.languageConversations.goalId,
    }),
    learnerCallScenarios: r.many.learnerCallScenarios({
      from: r.goals.id,
      to: r.learnerCallScenarios.goalId,
    }),
    mockExams: r.many.mockExams({ from: r.goals.id, to: r.mockExams.goalId }),
    onboardingDraft: r.one.onboardingDrafts({
      from: r.goals.onboardingDraftId,
      to: r.onboardingDrafts.id,
    }),
    openingLesson: r.one.lessons({ from: r.goals.openingLessonId, to: r.lessons.id }),
    organization: r.one.organizations({ from: r.goals.organizationId, to: r.organizations.id }),
    plan: r.one.plans({ from: r.goals.id, to: r.plans.goalId }),
    primaryCourse: r.one.courses({ from: r.goals.primaryCourseId, to: r.courses.id }),
    product: r.one.products({ from: r.goals.productId, to: r.products.id }),
    productRelease: r.one.productReleases({
      from: r.goals.productReleaseId,
      to: r.productReleases.id,
    }),
    questionActivity: r.many.tutorQuestionActivities({
      from: r.goals.id,
      to: r.tutorQuestionActivities.goalId,
    }),
    questionThreads: r.many.lessonQuestionThreads({
      from: r.goals.id,
      to: r.lessonQuestionThreads.goalId,
    }),
    replacedBy: r.one.goals({ from: r.goals.id, to: r.goals.replacesGoalId }),
    replaces: r.one.goals({ from: r.goals.replacesGoalId, to: r.goals.id }),
    sayings: r.many.learnerSayings({ from: r.goals.id, to: r.learnerSayings.goalId }),
    skillOutlineAsks: r.many.skillOutlineAsks({ from: r.goals.id, to: r.skillOutlineAsks.goalId }),
    sourceCourse: r.one.courses({ from: r.goals.sourceCourseId, to: r.courses.id }),
    studySessions: r.many.studySessions({ from: r.goals.id, to: r.studySessions.goalId }),
    subjectThreads: r.many.lessonQuestionThreads({
      from: r.goals.id,
      to: r.lessonQuestionThreads.subjectGoalId,
    }),
    teachingChanges: r.many.teachingChanges({ from: r.goals.id, to: r.teachingChanges.goalId }),
    testOuts: r.many.testOuts({ from: r.goals.id, to: r.testOuts.goalId }),
    tutorQuestions: r.many.lessonQuestions({ from: r.goals.id, to: r.lessonQuestions.goalId }),
    user: r.one.users({ from: r.goals.userId, optional: false, to: r.users.id }),
  },
  guardians: {
    adult: r.one.schoolPeople({
      from: [r.guardians.schoolId, r.guardians.adultId],
      optional: false,
      to: [r.schoolPeople.schoolId, r.schoolPeople.id],
    }),
    child: r.one.schoolPeople({
      from: [r.guardians.schoolId, r.guardians.childId],
      optional: false,
      to: [r.schoolPeople.schoolId, r.schoolPeople.id],
    }),
  },
  instrumentWaitlistEntries: {
    user: r.one.users({
      from: r.instrumentWaitlistEntries.userId,
      optional: false,
      to: r.users.id,
    }),
  },
  interests: {
    product: r.one.products({ from: r.interests.productId, to: r.products.id }),
    user: r.one.users({ from: r.interests.userId, optional: false, to: r.users.id }),
  },
  invitations: {
    organization: r.one.organizations({
      from: r.invitations.organizationId,
      optional: false,
      to: r.organizations.id,
    }),
    user: r.one.users({ from: r.invitations.inviterId, optional: false, to: r.users.id }),
  },
  itemSets: {
    examBlueprint: r.one.examBlueprints({
      from: r.itemSets.examBlueprintId,
      to: r.examBlueprints.id,
    }),
    items: r.many.items({ from: r.itemSets.id, to: r.items.setId }),
    mediaAsset: r.one.mediaAssets({ from: r.itemSets.mediaAssetId, to: r.mediaAssets.id }),
  },
  items: {
    anonymousFirstAnswers: r.many.anonymousFirstAnswers({
      from: r.items.id,
      to: r.anonymousFirstAnswers.itemId,
    }),
    answerExplanations: r.many.answerExplanations({
      from: r.items.id,
      to: r.answerExplanations.itemId,
    }),
    attempts: r.many.attempts({ from: r.items.id, to: r.attempts.itemId }),
    examBlueprint: r.one.examBlueprints({ from: r.items.examBlueprintId, to: r.examBlueprints.id }),
    mediaAsset: r.one.mediaAssets({ from: r.items.mediaAssetId, to: r.mediaAssets.id }),
    mistakes: r.many.mistakes({ from: r.items.id, to: r.mistakes.itemId }),
    mockUses: r.many.mockItemUses({ from: r.items.id, to: r.mockItemUses.itemId }),
    organization: r.one.organizations({ from: r.items.organizationId, to: r.organizations.id }),
    questionThreads: r.many.lessonQuestionThreads({
      from: r.items.id,
      to: r.lessonQuestionThreads.itemId,
    }),
    reviewFlags: r.many.contentReviewFlags({ from: r.items.id, to: r.contentReviewFlags.itemId }),
    set: r.one.itemSets({ from: r.items.setId, to: r.itemSets.id }),
    sharedGrades: r.many.sharedGrades({ from: r.items.id, to: r.sharedGrades.itemId }),
    skill: r.one.skills({ from: r.items.skillId, optional: false, to: r.skills.id }),
    source: r.one.sources({ from: r.items.sourceId, to: r.sources.id }),
    steps: r.many.steps({ from: r.items.id, to: r.steps.itemId }),
  },
  languageConversations: {
    skillTest: r.one.skillTests({
      from: r.languageConversations.id,
      to: r.skillTests.conversationId,
    }),
    chapter: r.one.chapters({ from: r.languageConversations.chapterId, to: r.chapters.id }),
    goal: r.one.goals({ from: r.languageConversations.goalId, to: r.goals.id }),
    memoryFact: r.one.memoryFacts({
      from: r.languageConversations.memoryFactId,
      to: r.memoryFacts.id,
    }),
    mistakes: r.many.mistakes({ from: r.languageConversations.id, to: r.mistakes.conversationId }),
    questionThreads: r.many.lessonQuestionThreads({
      from: r.languageConversations.id,
      to: r.lessonQuestionThreads.languageConversationId,
    }),
    studyBlock: r.one.studySessionBlocks({
      from: r.languageConversations.studyBlockId,
      to: r.studySessionBlocks.id,
    }),
    user: r.one.users({ from: r.languageConversations.userId, optional: false, to: r.users.id }),
  },
  languageSkillGraphs: {
    primaryCourse: r.one.courses({ from: r.languageSkillGraphs.primaryCourseId, to: r.courses.id }),
  },
  languageSkillLevels: {
    user: r.one.users({ from: r.languageSkillLevels.userId, optional: false, to: r.users.id }),
  },
  learnerCallScenarios: {
    goal: r.one.goals({ from: r.learnerCallScenarios.goalId, optional: false, to: r.goals.id }),
    user: r.one.users({ from: r.learnerCallScenarios.userId, optional: false, to: r.users.id }),
  },
  learnerConditions: {
    user: r.one.users({ from: r.learnerConditions.userId, optional: false, to: r.users.id }),
  },
  learnerLanguages: {
    user: r.one.users({ from: r.learnerLanguages.userId, optional: false, to: r.users.id }),
  },
  learnerMindMaps: {
    mindMap: r.one.mindMaps({ from: r.learnerMindMaps.mindMapId, to: r.mindMaps.id }),
    user: r.one.users({ from: r.learnerMindMaps.userId, optional: false, to: r.users.id }),
  },
  learnerSayings: {
    goal: r.one.goals({ from: r.learnerSayings.goalId, to: r.goals.id }),
    teachingChanges: r.many.teachingChanges({
      from: r.learnerSayings.id,
      to: r.teachingChanges.sayingId,
    }),
    user: r.one.users({ from: r.learnerSayings.userId, optional: false, to: r.users.id }),
  },
  learnerSkills: {
    skill: r.one.skills({ from: r.learnerSkills.skillId, optional: false, to: r.skills.id }),
    user: r.one.users({ from: r.learnerSkills.userId, optional: false, to: r.users.id }),
  },
  learnerSources: {
    source: r.one.sources({ from: r.learnerSources.sourceId, optional: false, to: r.sources.id }),
    user: r.one.users({ from: r.learnerSources.userId, optional: false, to: r.users.id }),
  },
  learnerWords: {
    user: r.one.users({ from: r.learnerWords.userId, optional: false, to: r.users.id }),
  },
  learningEvents: {
    user: r.one.users({ from: r.learningEvents.userId, optional: false, to: r.users.id }),
  },
  lessonDataTables: {
    dataTable: r.one.dataTables({
      from: r.lessonDataTables.dataTableId,
      optional: false,
      to: r.dataTables.id,
    }),
    lesson: r.one.lessons({ from: r.lessonDataTables.lessonId, optional: false, to: r.lessons.id }),
  },
  lessonQualityDecisions: {
    lesson: r.one.lessons({
      from: r.lessonQualityDecisions.lessonId,
      optional: false,
      to: r.lessons.id,
    }),
  },
  lessonQuestionThreads: {
    chapter: r.one.chapters({ from: r.lessonQuestionThreads.chapterId, to: r.chapters.id }),
    goal: r.one.goals({ from: r.lessonQuestionThreads.goalId, to: r.goals.id }),
    item: r.one.items({ from: r.lessonQuestionThreads.itemId, to: r.items.id }),
    languageConversation: r.one.languageConversations({
      from: r.lessonQuestionThreads.languageConversationId,
      to: r.languageConversations.id,
    }),
    libraryLesson: r.one.lessons({
      from: r.lessonQuestionThreads.libraryLessonId,
      to: r.lessons.id,
    }),
    mockExam: r.one.mockExams({ from: r.lessonQuestionThreads.mockExamId, to: r.mockExams.id }),
    questions: r.many.lessonQuestions({
      from: r.lessonQuestionThreads.id,
      to: r.lessonQuestions.threadId,
    }),
    subjectGoal: r.one.goals({ from: r.lessonQuestionThreads.subjectGoalId, to: r.goals.id }),
    user: r.one.users({ from: r.lessonQuestionThreads.userId, optional: false, to: r.users.id }),
  },
  lessonQuestions: {
    goal: r.one.goals({ from: r.lessonQuestions.goalId, to: r.goals.id }),
    libraryStep: r.one.steps({ from: r.lessonQuestions.libraryStepId, to: r.steps.id }),
    planChange: r.one.planChanges({ from: r.lessonQuestions.planChangeId, to: r.planChanges.id }),
    sharedAnswer: r.one.tutorSharedAnswers({
      from: r.lessonQuestions.sharedAnswerId,
      to: r.tutorSharedAnswers.id,
    }),
    teachingChange: r.one.teachingChanges({
      from: r.lessonQuestions.id,
      to: r.teachingChanges.questionId,
    }),
    thread: r.one.lessonQuestionThreads({
      from: r.lessonQuestions.threadId,
      optional: false,
      to: r.lessonQuestionThreads.id,
    }),
  },
  lessonSentences: {
    lesson: r.one.lessons({ from: r.lessonSentences.lessonId, optional: false, to: r.lessons.id }),
    sentence: r.one.sentences({
      from: r.lessonSentences.sentenceId,
      optional: false,
      to: r.sentences.id,
    }),
  },
  lessonSkills: {
    lesson: r.one.lessons({ from: r.lessonSkills.lessonId, optional: false, to: r.lessons.id }),
    skill: r.one.skills({ from: r.lessonSkills.skillId, optional: false, to: r.skills.id }),
  },
  lessonSources: {
    lesson: r.one.lessons({ from: r.lessonSources.lessonId, optional: false, to: r.lessons.id }),
    source: r.one.sources({ from: r.lessonSources.sourceId, optional: false, to: r.sources.id }),
  },
  lessonWords: {
    lesson: r.one.lessons({ from: r.lessonWords.lessonId, optional: false, to: r.lessons.id }),
    word: r.one.words({ from: r.lessonWords.wordId, optional: false, to: r.words.id }),
  },
  lessonDrawings: {
    lesson: r.one.lessons({ from: r.lessonDrawings.lessonId, optional: false, to: r.lessons.id }),
  },
  lessons: {
    chapters: r.many.chapterLessons({ from: r.lessons.id, to: r.chapterLessons.lessonId }),
    dataTables: r.many.lessonDataTables({ from: r.lessons.id, to: r.lessonDataTables.lessonId }),
    drawings: r.many.lessonDrawings({ from: r.lessons.id, to: r.lessonDrawings.lessonId }),
    goFurtherCourse: r.one.courses({ from: r.lessons.goFurtherCourseId, to: r.courses.id }),
    homeChapter: r.one.chapters({ from: r.lessons.homeChapterId, to: r.chapters.id }),
    icon: r.one.lessonIcons({ from: r.lessons.iconId, to: r.lessonIcons.id }),
    openingGoals: r.many.goals({ from: r.lessons.id, to: r.goals.openingLessonId }),
    organization: r.one.organizations({ from: r.lessons.organizationId, to: r.organizations.id }),
    original: r.one.lessons({ from: r.lessons.originalId, to: r.lessons.id }),
    owner: r.one.users({ from: r.lessons.ownerId, to: r.users.id }),
    planItems: r.many.planItems({ from: r.lessons.id, to: r.planItems.lessonId }),
    qualityDecisions: r.many.lessonQualityDecisions({
      from: r.lessons.id,
      to: r.lessonQualityDecisions.lessonId,
    }),
    questionThreads: r.many.lessonQuestionThreads({
      from: r.lessons.id,
      to: r.lessonQuestionThreads.libraryLessonId,
    }),
    reviewFlags: r.many.contentReviewFlags({
      from: r.lessons.id,
      to: r.contentReviewFlags.lessonId,
    }),
    sentences: r.many.lessonSentences({ from: r.lessons.id, to: r.lessonSentences.lessonId }),
    skills: r.many.lessonSkills({ from: r.lessons.id, to: r.lessonSkills.lessonId }),
    sources: r.many.lessonSources({ from: r.lessons.id, to: r.lessonSources.lessonId }),
    steps: r.many.steps({ from: r.lessons.id, to: r.steps.lessonId }),
    studyBlocks: r.many.studySessionBlocks({
      from: r.lessons.id,
      to: r.studySessionBlocks.lessonId,
    }),
    translations: r.many.lessons({ from: r.lessons.id, to: r.lessons.originalId }),
    visitorDays: r.many.brandLessonDays({ from: r.lessons.id, to: r.brandLessonDays.lessonId }),
    visitorScreens: r.many.brandScreenDays({ from: r.lessons.id, to: r.brandScreenDays.lessonId }),
    words: r.many.lessonWords({ from: r.lessons.id, to: r.lessonWords.lessonId }),
  },
  liveCallConnections: {
    user: r.one.users({ from: r.liveCallConnections.userId, to: r.users.id }),
  },
  markColumns: {
    assignment: r.one.assignments({
      from: [r.markColumns.schoolId, r.markColumns.assignmentId],
      to: [r.assignments.schoolId, r.assignments.id],
    }),
    classSubject: r.one.classSubjects({
      from: [r.markColumns.schoolId, r.markColumns.classId, r.markColumns.classSubjectId],
      optional: false,
      to: [r.classSubjects.schoolId, r.classSubjects.classId, r.classSubjects.id],
    }),
    marks: r.many.marks({
      from: [r.markColumns.schoolId, r.markColumns.classId, r.markColumns.id],
      to: [r.marks.schoolId, r.marks.classId, r.marks.columnId],
    }),
  },
  marks: {
    column: r.one.markColumns({
      from: [r.marks.schoolId, r.marks.classId, r.marks.columnId],
      optional: false,
      to: [r.markColumns.schoolId, r.markColumns.classId, r.markColumns.id],
    }),
    enrollment: r.one.enrollments({
      from: [r.marks.schoolId, r.marks.classId, r.marks.enrollmentId],
      optional: false,
      to: [r.enrollments.schoolId, r.enrollments.classId, r.enrollments.id],
    }),
  },
  mediaAssets: {
    itemSets: r.many.itemSets({ from: r.mediaAssets.id, to: r.itemSets.mediaAssetId }),
    items: r.many.items({ from: r.mediaAssets.id, to: r.items.mediaAssetId }),
    organization: r.one.organizations({
      from: r.mediaAssets.organizationId,
      to: r.organizations.id,
    }),
    owner: r.one.users({ from: r.mediaAssets.ownerId, to: r.users.id }),
    stepOptions: r.many.stepOptionPictures({
      from: r.mediaAssets.id,
      to: r.stepOptionPictures.mediaAssetId,
    }),
    steps: r.many.steps({ from: r.mediaAssets.id, to: r.steps.mediaAssetId }),
  },
  meetingSlots: {
    child: r.one.schoolPeople({
      from: [r.meetingSlots.schoolId, r.meetingSlots.childId],
      to: [r.schoolPeople.schoolId, r.schoolPeople.id],
    }),
    teacher: r.one.schoolPeople({
      from: [r.meetingSlots.schoolId, r.meetingSlots.teacherId],
      optional: false,
      to: [r.schoolPeople.schoolId, r.schoolPeople.id],
    }),
  },
  members: {
    organization: r.one.organizations({
      from: r.members.organizationId,
      optional: false,
      to: r.organizations.id,
    }),
    user: r.one.users({ from: r.members.userId, optional: false, to: r.users.id }),
  },
  memoryFacts: {
    conversations: r.many.languageConversations({
      from: r.memoryFacts.id,
      to: r.languageConversations.memoryFactId,
    }),
    supersededBy: r.one.memoryFacts({ from: r.memoryFacts.supersededById, to: r.memoryFacts.id }),
    supersedes: r.many.memoryFacts({ from: r.memoryFacts.id, to: r.memoryFacts.supersededById }),
    user: r.one.users({ from: r.memoryFacts.userId, optional: false, to: r.users.id }),
  },
  messageDeliveries: {
    message: r.one.schoolMessages({
      from: [r.messageDeliveries.schoolId, r.messageDeliveries.messageId],
      optional: false,
      to: [r.schoolMessages.schoolId, r.schoolMessages.id],
    }),
    person: r.one.schoolPeople({
      from: [r.messageDeliveries.schoolId, r.messageDeliveries.personId],
      optional: false,
      to: [r.schoolPeople.schoolId, r.schoolPeople.id],
    }),
  },
  milestones: { user: r.one.users({ from: r.milestones.userId, optional: false, to: r.users.id }) },
  mindMaps: {
    learnerMaps: r.many.learnerMindMaps({ from: r.mindMaps.id, to: r.learnerMindMaps.mindMapId }),
    owner: r.one.users({ from: r.mindMaps.ownerId, to: r.users.id }),
  },
  mistakePatterns: {
    user: r.one.users({ from: r.mistakePatterns.userId, optional: false, to: r.users.id }),
  },
  mistakePracticeRounds: {
    user: r.one.users({ from: r.mistakePracticeRounds.userId, optional: false, to: r.users.id }),
  },
  mistakes: {
    attempt: r.one.attempts({ from: r.mistakes.attemptId, to: r.attempts.id }),
    conversation: r.one.languageConversations({
      from: r.mistakes.conversationId,
      to: r.languageConversations.id,
    }),
    item: r.one.items({ from: r.mistakes.itemId, to: r.items.id }),
    skill: r.one.skills({ from: r.mistakes.skillId, to: r.skills.id }),
    step: r.one.steps({ from: r.mistakes.stepId, to: r.steps.id }),
    user: r.one.users({ from: r.mistakes.userId, optional: false, to: r.users.id }),
  },
  mockExamAnswers: {
    mockExam: r.one.mockExams({
      from: r.mockExamAnswers.mockExamId,
      optional: false,
      to: r.mockExams.id,
    }),
  },
  mockExams: {
    answers: r.many.mockExamAnswers({ from: r.mockExams.id, to: r.mockExamAnswers.mockExamId }),
    attempts: r.many.attempts({ from: r.mockExams.id, to: r.attempts.mockExamId }),
    block: r.one.studySessionBlocks({ from: r.mockExams.blockId, to: r.studySessionBlocks.id }),
    examBlueprint: r.one.examBlueprints({
      from: r.mockExams.examBlueprintId,
      to: r.examBlueprints.id,
    }),
    goal: r.one.goals({ from: r.mockExams.goalId, to: r.goals.id }),
    itemUses: r.many.mockItemUses({ from: r.mockExams.id, to: r.mockItemUses.mockExamId }),
    questionThreads: r.many.lessonQuestionThreads({
      from: r.mockExams.id,
      to: r.lessonQuestionThreads.mockExamId,
    }),
    user: r.one.users({ from: r.mockExams.userId, optional: false, to: r.users.id }),
  },
  mockItemUses: {
    item: r.one.items({ from: r.mockItemUses.itemId, to: r.items.id }),
    mockExam: r.one.mockExams({
      from: r.mockItemUses.mockExamId,
      optional: false,
      to: r.mockExams.id,
    }),
    user: r.one.users({ from: r.mockItemUses.userId, optional: false, to: r.users.id }),
  },
  modelGrades: {
    user: r.one.users({ from: r.modelGrades.userId, optional: false, to: r.users.id }),
  },
  newsletterSubscribers: {
    user: r.one.users({ from: r.newsletterSubscribers.userId, to: r.users.id }),
  },
  oauthAccessTokens: {
    client: r.one.oauthClients({
      from: r.oauthAccessTokens.clientId,
      optional: false,
      to: r.oauthClients.clientId,
    }),
    refreshToken: r.one.oauthRefreshTokens({
      from: r.oauthAccessTokens.refreshId,
      to: r.oauthRefreshTokens.id,
    }),
    session: r.one.sessions({ from: r.oauthAccessTokens.sessionId, to: r.sessions.id }),
    user: r.one.users({ from: r.oauthAccessTokens.userId, to: r.users.id }),
  },
  oauthClientResources: {
    client: r.one.oauthClients({
      from: r.oauthClientResources.clientId,
      optional: false,
      to: r.oauthClients.clientId,
    }),
    resource: r.one.oauthResources({
      from: r.oauthClientResources.resourceId,
      optional: false,
      to: r.oauthResources.identifier,
    }),
  },
  oauthClients: {
    accessTokens: r.many.oauthAccessTokens({
      from: r.oauthClients.clientId,
      to: r.oauthAccessTokens.clientId,
    }),
    consents: r.many.oauthConsents({ from: r.oauthClients.clientId, to: r.oauthConsents.clientId }),
    refreshTokens: r.many.oauthRefreshTokens({
      from: r.oauthClients.clientId,
      to: r.oauthRefreshTokens.clientId,
    }),
    resources: r.many.oauthClientResources({
      from: r.oauthClients.clientId,
      to: r.oauthClientResources.clientId,
    }),
    user: r.one.users({ from: r.oauthClients.userId, to: r.users.id }),
  },
  oauthConsents: {
    client: r.one.oauthClients({
      from: r.oauthConsents.clientId,
      optional: false,
      to: r.oauthClients.clientId,
    }),
    user: r.one.users({ from: r.oauthConsents.userId, to: r.users.id }),
  },
  oauthRefreshTokens: {
    accessTokens: r.many.oauthAccessTokens({
      from: r.oauthRefreshTokens.id,
      to: r.oauthAccessTokens.refreshId,
    }),
    client: r.one.oauthClients({
      from: r.oauthRefreshTokens.clientId,
      optional: false,
      to: r.oauthClients.clientId,
    }),
    session: r.one.sessions({ from: r.oauthRefreshTokens.sessionId, to: r.sessions.id }),
    user: r.one.users({ from: r.oauthRefreshTokens.userId, optional: false, to: r.users.id }),
  },
  oauthResources: {
    clients: r.many.oauthClientResources({
      from: r.oauthResources.identifier,
      to: r.oauthClientResources.resourceId,
    }),
  },
  officialSchools: {
    schools: r.many.schools({ from: r.officialSchools.id, to: r.schools.officialSchoolId }),
  },
  onboardingDrafts: {
    brandProblem: r.one.brandProblems({
      from: r.onboardingDrafts.brandProblemId,
      to: r.brandProblems.id,
    }),
    goals: r.many.goals({ from: r.onboardingDrafts.id, to: r.goals.onboardingDraftId }),
    organization: r.one.organizations({
      from: r.onboardingDrafts.organizationId,
      to: r.organizations.id,
    }),
    user: r.one.users({ from: r.onboardingDrafts.userId, optional: false, to: r.users.id }),
  },
  onboardingMissions: {
    user: r.one.users({ from: r.onboardingMissions.userId, optional: false, to: r.users.id }),
  },
  organizationContracts: {
    organization: r.one.organizations({
      from: r.organizationContracts.organizationId,
      to: r.organizations.id,
    }),
    payments: r.many.contractPayments({
      from: r.organizationContracts.id,
      to: r.contractPayments.contractId,
    }),
    subscription: r.one.subscriptions({
      from: r.organizationContracts.subscriptionId,
      to: r.subscriptions.id,
    }),
  },
  openingLineSkills: {
    line: r.one.openingLines({
      from: r.openingLineSkills.lineId,
      optional: false,
      to: r.openingLines.id,
    }),
    skill: r.one.skills({ from: r.openingLineSkills.skillId, optional: false, to: r.skills.id }),
  },
  openingLineWords: {
    line: r.one.openingLines({
      from: r.openingLineWords.lineId,
      optional: false,
      to: r.openingLines.id,
    }),
  },
  openingLines: {
    opening: r.one.brandOpenings({
      from: r.openingLines.openingId,
      optional: false,
      to: r.brandOpenings.id,
    }),
    skills: r.many.openingLineSkills({ from: r.openingLines.id, to: r.openingLineSkills.lineId }),
    words: r.many.openingLineWords({ from: r.openingLines.id, to: r.openingLineWords.lineId }),
  },
  openingProducts: {
    opening: r.one.brandOpenings({
      from: r.openingProducts.openingId,
      optional: false,
      to: r.brandOpenings.id,
    }),
    product: r.one.products({
      from: r.openingProducts.productId,
      optional: false,
      to: r.products.id,
    }),
  },
  organizations: {
    brandLookups: r.many.brandLookups({
      from: r.organizations.id,
      to: r.brandLookups.organizationId,
    }),
    brandClaims: r.many.brandClaimDisputes({
      from: r.organizations.id,
      to: r.brandClaimDisputes.organizationId,
    }),
    brandDocuments: r.many.brandDocuments({
      from: r.organizations.id,
      to: r.brandDocuments.organizationId,
    }),
    brandGuestSpend: r.many.brandGuestSpendDays({
      from: r.organizations.id,
      to: r.brandGuestSpendDays.organizationId,
    }),
    brandFinishes: r.many.brandFinishes({
      from: r.organizations.id,
      to: r.brandFinishes.organizationId,
    }),
    brandHandovers: r.many.brandHandovers({
      from: r.organizations.id,
      to: r.brandHandovers.organizationId,
    }),
    brandOpenings: r.many.brandOpenings({
      from: r.organizations.id,
      to: r.brandOpenings.organizationId,
    }),
    brandPages: r.many.brandPages({ from: r.organizations.id, to: r.brandPages.organizationId }),
    brandPeople: r.many.brandPeople({ from: r.organizations.id, to: r.brandPeople.organizationId }),
    brandPeriods: r.many.brandPeriods({
      from: r.organizations.id,
      to: r.brandPeriods.organizationId,
    }),
    brandProblems: r.many.brandProblems({
      from: r.organizations.id,
      to: r.brandProblems.organizationId,
    }),
    brandSite: r.one.brandSites({ from: r.organizations.id, to: r.brandSites.organizationId }),
    brandTopics: r.many.brandTopics({ from: r.organizations.id, to: r.brandTopics.organizationId }),
    chapters: r.many.chapters({ from: r.organizations.id, to: r.chapters.organizationId }),
    contracts: r.many.organizationContracts({
      from: r.organizations.id,
      to: r.organizationContracts.organizationId,
    }),
    courses: r.many.courses({ from: r.organizations.id, to: r.courses.organizationId }),
    follows: r.many.follows({ from: r.organizations.id, to: r.follows.organizationId }),
    goals: r.many.goals({ from: r.organizations.id, to: r.goals.organizationId }),
    hiddenFrom: r.one.brandHandovers({ from: r.organizations.id, to: r.brandHandovers.hiddenId }),
    invitations: r.many.invitations({ from: r.organizations.id, to: r.invitations.organizationId }),
    items: r.many.items({ from: r.organizations.id, to: r.items.organizationId }),
    lessons: r.many.lessons({ from: r.organizations.id, to: r.lessons.organizationId }),
    mediaAssets: r.many.mediaAssets({ from: r.organizations.id, to: r.mediaAssets.organizationId }),
    members: r.many.members({ from: r.organizations.id, to: r.members.organizationId }),
    onboardingDrafts: r.many.onboardingDrafts({
      from: r.organizations.id,
      to: r.onboardingDrafts.organizationId,
    }),
    pastAddresses: r.many.brandPastAddresses({
      from: r.organizations.id,
      to: r.brandPastAddresses.organizationId,
    }),
    products: r.many.products({ from: r.organizations.id, to: r.products.organizationId }),
    school: r.one.schools({ from: r.organizations.id, to: r.schools.id }),
    profileRoles: r.many.profileRoles({
      from: r.organizations.id,
      to: r.profileRoles.organizationId,
    }),
    reports: r.many.reports({ from: r.organizations.id, to: r.reports.organizationId }),
    sentences: r.many.sentences({ from: r.organizations.id, to: r.sentences.organizationId }),
    siteDomain: r.one.siteDomains({ from: r.organizations.id, to: r.siteDomains.organizationId }),
    skills: r.many.skills({ from: r.organizations.id, to: r.skills.organizationId }),
    sources: r.many.sources({ from: r.organizations.id, to: r.sources.organizationId }),
    words: r.many.words({ from: r.organizations.id, to: r.words.organizationId }),
  },
  pageChecks: { user: r.one.users({ from: r.pageChecks.userId, optional: false, to: r.users.id }) },
  pageRequests: {
    course: r.one.courses({ from: r.pageRequests.courseId, to: r.courses.id }),
    requestedBy: r.one.users({ from: r.pageRequests.requestedById, to: r.users.id }),
  },
  passkeys: { user: r.one.users({ from: r.passkeys.userId, optional: false, to: r.users.id }) },
  personNotes: {
    person: r.one.schoolPeople({
      from: [r.personNotes.schoolId, r.personNotes.personId],
      optional: false,
      to: [r.schoolPeople.schoolId, r.schoolPeople.id],
    }),
  },
  pastUsernames: { user: r.one.users({ from: r.pastUsernames.userId, to: r.users.id }) },
  planChangeSnapshots: {
    change: r.one.planChanges({
      from: r.planChangeSnapshots.changeId,
      optional: false,
      to: r.planChanges.id,
    }),
  },
  planChanges: {
    plan: r.one.plans({ from: r.planChanges.planId, optional: false, to: r.plans.id }),
    snapshot: r.one.planChangeSnapshots({
      from: r.planChanges.id,
      to: r.planChangeSnapshots.changeId,
    }),
    tutorAnswers: r.many.lessonQuestions({
      from: r.planChanges.id,
      to: r.lessonQuestions.planChangeId,
    }),
  },
  planItems: {
    chapter: r.one.chapters({ from: r.planItems.chapterId, to: r.chapters.id }),
    lesson: r.one.lessons({ from: r.planItems.lessonId, to: r.lessons.id }),
    plan: r.one.plans({ from: r.planItems.planId, optional: false, to: r.plans.id }),
    skill: r.one.skills({ from: r.planItems.skillId, to: r.skills.id }),
  },
  plans: {
    changes: r.many.planChanges({ from: r.plans.id, to: r.planChanges.planId }),
    goal: r.one.goals({ from: r.plans.goalId, optional: false, to: r.goals.id }),
    items: r.many.planItems({ from: r.plans.id, to: r.planItems.planId }),
  },
  practiceLines: {
    run: r.one.practiceRuns({
      from: r.practiceLines.runId,
      optional: false,
      to: r.practiceRuns.id,
    }),
    user: r.one.users({ from: r.practiceLines.userId, optional: false, to: r.users.id }),
  },
  practiceRuns: {
    copiedFrom: r.one.practiceRuns({ from: r.practiceRuns.copiedFromId, to: r.practiceRuns.id }),
    copies: r.many.practiceRuns({ from: r.practiceRuns.id, to: r.practiceRuns.copiedFromId }),
    lines: r.many.practiceLines({ from: r.practiceRuns.id, to: r.practiceLines.runId }),
    user: r.one.users({ from: r.practiceRuns.userId, optional: false, to: r.users.id }),
  },
  productReleases: {
    courses: r.many.courses({ from: r.productReleases.id, to: r.courses.productReleaseId }),
    goals: r.many.goals({ from: r.productReleases.id, to: r.goals.productReleaseId }),
    product: r.one.products({
      from: r.productReleases.productId,
      optional: false,
      to: r.products.id,
    }),
    source: r.one.sources({ from: r.productReleases.sourceId, to: r.sources.id }),
  },
  productWords: {
    product: r.one.products({ from: r.productWords.productId, optional: false, to: r.products.id }),
  },
  postingWork: {
    organization: r.one.organizations({
      from: r.postingWork.organizationId,
      optional: false,
      to: r.organizations.id,
    }),
  },
  products: {
    academyCourses: r.many.academyCourses({ from: r.products.id, to: r.academyCourses.productId }),
    brandProblems: r.many.brandProblemProducts({
      from: r.products.id,
      to: r.brandProblemProducts.productId,
    }),
    courses: r.many.courses({ from: r.products.id, to: r.courses.productId }),
    docsSource: r.one.sources({ from: r.products.docsSourceId, to: r.sources.id }),
    follows: r.many.follows({ from: r.products.id, to: r.follows.productId }),
    goals: r.many.goals({ from: r.products.id, to: r.goals.productId }),
    interests: r.many.interests({ from: r.products.id, to: r.interests.productId }),
    openings: r.many.openingProducts({ from: r.products.id, to: r.openingProducts.productId }),
    organization: r.one.organizations({
      from: r.products.organizationId,
      optional: false,
      to: r.organizations.id,
    }),
    releases: r.many.productReleases({ from: r.products.id, to: r.productReleases.productId }),
    releasesSource: r.one.sources({ from: r.products.releasesSourceId, to: r.sources.id }),
    websiteDocument: r.one.brandDocuments({
      from: r.products.websiteDocumentId,
      to: r.brandDocuments.id,
    }),
    websiteSource: r.one.sources({ from: r.products.websiteSourceId, to: r.sources.id }),
    words: r.many.productWords({ from: r.products.id, to: r.productWords.productId }),
  },
  profileAnswers: {
    user: r.one.users({ from: r.profileAnswers.userId, optional: false, to: r.users.id }),
  },
  profileLinks: {
    user: r.one.users({ from: r.profileLinks.userId, optional: false, to: r.users.id }),
  },
  profileRoles: {
    confirmedBy: r.one.users({
      alias: "confirmedRole",
      from: r.profileRoles.confirmedById,
      to: r.users.id,
    }),
    organization: r.one.organizations({
      from: r.profileRoles.organizationId,
      to: r.organizations.id,
    }),
    projects: r.many.projects({ from: r.profileRoles.id, to: r.projects.roleId }),
    skillUses: r.many.profileSkillUses({ from: r.profileRoles.id, to: r.profileSkillUses.roleId }),
    user: r.one.users({
      alias: "ownRole",
      from: r.profileRoles.userId,
      optional: false,
      to: r.users.id,
    }),
  },
  profileSkillUses: {
    project: r.one.projects({ from: r.profileSkillUses.projectId, to: r.projects.id }),
    role: r.one.profileRoles({ from: r.profileSkillUses.roleId, to: r.profileRoles.id }),
    skill: r.one.profileSkills({
      from: r.profileSkillUses.skillId,
      optional: false,
      to: r.profileSkills.id,
    }),
  },
  profileSkills: {
    certificate: r.one.certificates({ from: r.profileSkills.certificateId, to: r.certificates.id }),
    user: r.one.users({ from: r.profileSkills.userId, optional: false, to: r.users.id }),
    uses: r.many.profileSkillUses({ from: r.profileSkills.id, to: r.profileSkillUses.skillId }),
  },
  profiles: { user: r.one.users({ from: r.profiles.userId, optional: false, to: r.users.id }) },
  projects: {
    reports: r.many.reports({ from: r.projects.id, to: r.reports.projectId }),
    role: r.one.profileRoles({ from: r.projects.roleId, to: r.profileRoles.id }),
    skillUses: r.many.profileSkillUses({ from: r.projects.id, to: r.profileSkillUses.projectId }),
    user: r.one.users({ from: r.projects.userId, optional: false, to: r.users.id }),
  },
  pronunciationReviews: {
    sentence: r.one.sentences({ from: r.pronunciationReviews.sentenceId, to: r.sentences.id }),
    user: r.one.users({ from: r.pronunciationReviews.userId, optional: false, to: r.users.id }),
    word: r.one.words({ from: r.pronunciationReviews.wordId, optional: false, to: r.words.id }),
  },
  recordHolds: {
    person: r.one.schoolPeople({
      from: [r.recordHolds.schoolId, r.recordHolds.personId],
      to: [r.schoolPeople.schoolId, r.schoolPeople.id],
    }),
    school: r.one.schools({ from: r.recordHolds.schoolId, optional: false, to: r.schools.id }),
  },
  reports: {
    organization: r.one.organizations({ from: r.reports.organizationId, to: r.organizations.id }),
    person: r.one.users({ alias: "reportedPerson", from: r.reports.personId, to: r.users.id }),
    project: r.one.projects({ from: r.reports.projectId, to: r.projects.id }),
    reporter: r.one.users({ alias: "reporter", from: r.reports.reporterId, to: r.users.id }),
    resolvedBy: r.one.users({
      alias: "reportResolver",
      from: r.reports.resolvedById,
      to: r.users.id,
    }),
  },
  restoreKeys: {
    session: r.one.sessions({ from: r.restoreKeys.sessionId, optional: false, to: r.sessions.id }),
  },
  resultTallies: {
    school: r.one.schools({ from: r.resultTallies.schoolId, optional: false, to: r.schools.id }),
  },
  roundTests: {
    round: r.one.testRounds({
      from: [r.roundTests.schoolId, r.roundTests.roundId],
      optional: false,
      to: [r.testRounds.schoolId, r.testRounds.id],
    }),
  },
  savedLessons: {
    user: r.one.users({ from: r.savedLessons.userId, optional: false, to: r.users.id }),
  },
  savedMindMaps: {
    user: r.one.users({ from: r.savedMindMaps.userId, optional: false, to: r.users.id }),
  },
  schoolAdmissions: {
    officialSchool: r.one.officialSchools({
      from: r.schoolAdmissions.officialSchoolId,
      to: r.officialSchools.id,
    }),
    school: r.one.schools({ from: r.schoolAdmissions.schoolId, optional: false, to: r.schools.id }),
  },
  schoolAgreements: {
    school: r.one.schools({ from: r.schoolAgreements.schoolId, optional: false, to: r.schools.id }),
  },
  schoolClasses: {
    enrollments: r.many.enrollments({
      from: [r.schoolClasses.schoolId, r.schoolClasses.id],
      to: [r.enrollments.schoolId, r.enrollments.classId],
    }),
    keys: r.many.schoolKeys({
      from: [r.schoolClasses.schoolId, r.schoolClasses.id],
      to: [r.schoolKeys.schoolId, r.schoolKeys.classId],
    }),
    roles: r.many.schoolRoles({
      from: [r.schoolClasses.schoolId, r.schoolClasses.id],
      to: [r.schoolRoles.schoolId, r.schoolRoles.classId],
    }),
    rolls: r.many.attendanceRolls({
      from: [r.schoolClasses.schoolId, r.schoolClasses.id],
      to: [r.attendanceRolls.schoolId, r.attendanceRolls.classId],
    }),
    subjects: r.many.classSubjects({
      from: [r.schoolClasses.schoolId, r.schoolClasses.id],
      to: [r.classSubjects.schoolId, r.classSubjects.classId],
    }),
    year: r.one.schoolYears({
      from: [r.schoolClasses.schoolId, r.schoolClasses.yearId],
      optional: false,
      to: [r.schoolYears.schoolId, r.schoolYears.id],
    }),
  },
  schoolConsents: {
    person: r.one.schoolPeople({
      from: [r.schoolConsents.schoolId, r.schoolConsents.personId],
      optional: false,
      to: [r.schoolPeople.schoolId, r.schoolPeople.id],
    }),
  },
  schoolDues: {
    school: r.one.schools({ from: r.schoolDues.schoolId, optional: false, to: r.schools.id }),
  },
  schoolImports: {
    school: r.one.schools({ from: r.schoolImports.schoolId, optional: false, to: r.schools.id }),
  },
  schoolJoinAsks: {
    school: r.one.schools({ from: r.schoolJoinAsks.schoolId, optional: false, to: r.schools.id }),
  },
  schoolKeys: {
    enrollment: r.one.enrollments({
      from: [r.schoolKeys.schoolId, r.schoolKeys.enrollmentId],
      to: [r.enrollments.schoolId, r.enrollments.id],
    }),
    person: r.one.schoolPeople({
      from: [r.schoolKeys.schoolId, r.schoolKeys.personId],
      to: [r.schoolPeople.schoolId, r.schoolPeople.id],
    }),
    school: r.one.schools({ from: r.schoolKeys.schoolId, optional: false, to: r.schools.id }),
    schoolClass: r.one.schoolClasses({
      from: [r.schoolKeys.schoolId, r.schoolKeys.classId],
      to: [r.schoolClasses.schoolId, r.schoolClasses.id],
    }),
    sessions: r.many.schoolSessions({
      from: [r.schoolKeys.schoolId, r.schoolKeys.id],
      to: [r.schoolSessions.schoolId, r.schoolSessions.keyId],
    }),
  },
  schoolLogins: {
    person: r.one.schoolPeople({
      from: [r.schoolLogins.schoolId, r.schoolLogins.personId],
      optional: false,
      to: [r.schoolPeople.schoolId, r.schoolPeople.id],
    }),
    school: r.one.schools({ from: r.schoolLogins.schoolId, optional: false, to: r.schools.id }),
    user: r.one.users({ from: r.schoolLogins.userId, optional: false, to: r.users.id }),
  },
  schoolMessages: {
    about: r.one.schoolPeople({
      from: [r.schoolMessages.schoolId, r.schoolMessages.aboutId],
      to: [r.schoolPeople.schoolId, r.schoolPeople.id],
    }),
    absence: r.one.absences({
      from: [r.schoolMessages.schoolId, r.schoolMessages.absenceId],
      to: [r.absences.schoolId, r.absences.id],
    }),
    deliveries: r.many.messageDeliveries({
      from: [r.schoolMessages.schoolId, r.schoolMessages.id],
      to: [r.messageDeliveries.schoolId, r.messageDeliveries.messageId],
    }),
    replies: r.many.schoolMessages({
      from: [r.schoolMessages.schoolId, r.schoolMessages.id],
      to: [r.schoolMessages.schoolId, r.schoolMessages.threadId],
    }),
    school: r.one.schools({ from: r.schoolMessages.schoolId, optional: false, to: r.schools.id }),
    sender: r.one.schoolPeople({
      from: [r.schoolMessages.schoolId, r.schoolMessages.senderId],
      to: [r.schoolPeople.schoolId, r.schoolPeople.id],
    }),
    thread: r.one.schoolMessages({
      from: [r.schoolMessages.schoolId, r.schoolMessages.threadId],
      to: [r.schoolMessages.schoolId, r.schoolMessages.id],
    }),
  },
  schoolPeople: {
    absences: r.many.absences({
      from: [r.schoolPeople.schoolId, r.schoolPeople.id],
      to: [r.absences.schoolId, r.absences.personId],
    }),
    adults: r.many.guardians({
      from: [r.schoolPeople.schoolId, r.schoolPeople.id],
      to: [r.guardians.schoolId, r.guardians.childId],
    }),
    children: r.many.guardians({
      from: [r.schoolPeople.schoolId, r.schoolPeople.id],
      to: [r.guardians.schoolId, r.guardians.adultId],
    }),
    concerns: r.many.concerns({
      from: [r.schoolPeople.schoolId, r.schoolPeople.id],
      to: [r.concerns.schoolId, r.concerns.personId],
    }),
    consents: r.many.schoolConsents({
      from: [r.schoolPeople.schoolId, r.schoolPeople.id],
      to: [r.schoolConsents.schoolId, r.schoolConsents.personId],
    }),
    contacts: r.many.contacts({
      from: [r.schoolPeople.schoolId, r.schoolPeople.id],
      to: [r.contacts.schoolId, r.contacts.personId],
    }),
    deliveries: r.many.messageDeliveries({
      from: [r.schoolPeople.schoolId, r.schoolPeople.id],
      to: [r.messageDeliveries.schoolId, r.messageDeliveries.personId],
    }),
    enrollments: r.many.enrollments({
      from: [r.schoolPeople.schoolId, r.schoolPeople.id],
      to: [r.enrollments.schoolId, r.enrollments.personId],
    }),
    holds: r.many.recordHolds({
      from: [r.schoolPeople.schoolId, r.schoolPeople.id],
      to: [r.recordHolds.schoolId, r.recordHolds.personId],
    }),
    keys: r.many.schoolKeys({
      from: [r.schoolPeople.schoolId, r.schoolPeople.id],
      to: [r.schoolKeys.schoolId, r.schoolKeys.personId],
    }),
    logins: r.many.schoolLogins({
      from: [r.schoolPeople.schoolId, r.schoolPeople.id],
      to: [r.schoolLogins.schoolId, r.schoolLogins.personId],
    }),
    merged: r.many.schoolPeople({
      from: [r.schoolPeople.schoolId, r.schoolPeople.id],
      to: [r.schoolPeople.schoolId, r.schoolPeople.mergedIntoId],
    }),
    mergedInto: r.one.schoolPeople({
      from: [r.schoolPeople.schoolId, r.schoolPeople.mergedIntoId],
      to: [r.schoolPeople.schoolId, r.schoolPeople.id],
    }),
    messagesAbout: r.many.schoolMessages({
      from: [r.schoolPeople.schoolId, r.schoolPeople.id],
      to: [r.schoolMessages.schoolId, r.schoolMessages.aboutId],
    }),
    messagesSent: r.many.schoolMessages({
      from: [r.schoolPeople.schoolId, r.schoolPeople.id],
      to: [r.schoolMessages.schoolId, r.schoolMessages.senderId],
    }),
    notes: r.many.personNotes({
      from: [r.schoolPeople.schoolId, r.schoolPeople.id],
      to: [r.personNotes.schoolId, r.personNotes.personId],
    }),
    offeredSlots: r.many.meetingSlots({
      from: [r.schoolPeople.schoolId, r.schoolPeople.id],
      to: [r.meetingSlots.schoolId, r.meetingSlots.teacherId],
    }),
    receipts: r.many.schoolReceipts({
      from: [r.schoolPeople.schoolId, r.schoolPeople.id],
      to: [r.schoolReceipts.schoolId, r.schoolReceipts.personId],
    }),
    roles: r.many.schoolRoles({
      from: [r.schoolPeople.schoolId, r.schoolPeople.id],
      to: [r.schoolRoles.schoolId, r.schoolRoles.personId],
    }),
    rolesAbout: r.many.schoolRoles({
      from: [r.schoolPeople.schoolId, r.schoolPeople.id],
      to: [r.schoolRoles.schoolId, r.schoolRoles.studentId],
    }),
    school: r.one.schools({ from: r.schoolPeople.schoolId, optional: false, to: r.schools.id }),
    sessions: r.many.schoolSessions({
      from: [r.schoolPeople.schoolId, r.schoolPeople.id],
      to: [r.schoolSessions.schoolId, r.schoolSessions.personId],
    }),
    slotsAbout: r.many.meetingSlots({
      from: [r.schoolPeople.schoolId, r.schoolPeople.id],
      to: [r.meetingSlots.schoolId, r.meetingSlots.childId],
    }),
    studentEmails: r.many.studentEmails({
      from: [r.schoolPeople.schoolId, r.schoolPeople.id],
      to: [r.studentEmails.schoolId, r.studentEmails.personId],
    }),
    studentWords: r.many.studentWords({
      from: [r.schoolPeople.schoolId, r.schoolPeople.id],
      to: [r.studentWords.schoolId, r.studentWords.personId],
    }),
    studentCourses: r.many.studentCourses({
      from: [r.schoolPeople.schoolId, r.schoolPeople.id],
      to: [r.studentCourses.schoolId, r.studentCourses.personId],
    }),
    trainingLessons: r.many.trainingLessons({
      from: [r.schoolPeople.schoolId, r.schoolPeople.id],
      to: [r.trainingLessons.schoolId, r.trainingLessons.personId],
    }),
  },
  schoolReceipts: {
    person: r.one.schoolPeople({
      from: [r.schoolReceipts.schoolId, r.schoolReceipts.personId],
      optional: false,
      to: [r.schoolPeople.schoolId, r.schoolPeople.id],
    }),
  },
  schoolRoles: {
    classSubject: r.one.classSubjects({
      from: [r.schoolRoles.schoolId, r.schoolRoles.classSubjectId],
      to: [r.classSubjects.schoolId, r.classSubjects.id],
    }),
    person: r.one.schoolPeople({
      from: [r.schoolRoles.schoolId, r.schoolRoles.personId],
      optional: false,
      to: [r.schoolPeople.schoolId, r.schoolPeople.id],
    }),
    schoolClass: r.one.schoolClasses({
      from: [r.schoolRoles.schoolId, r.schoolRoles.classId],
      to: [r.schoolClasses.schoolId, r.schoolClasses.id],
    }),
    student: r.one.schoolPeople({
      from: [r.schoolRoles.schoolId, r.schoolRoles.studentId],
      to: [r.schoolPeople.schoolId, r.schoolPeople.id],
    }),
  },
  schoolSessions: {
    contact: r.one.contacts({
      from: [r.schoolSessions.schoolId, r.schoolSessions.contactId],
      to: [r.contacts.schoolId, r.contacts.id],
    }),
    email: r.one.studentEmails({
      from: [r.schoolSessions.schoolId, r.schoolSessions.emailId],
      to: [r.studentEmails.schoolId, r.studentEmails.id],
    }),
    key: r.one.schoolKeys({
      from: [r.schoolSessions.schoolId, r.schoolSessions.keyId],
      to: [r.schoolKeys.schoolId, r.schoolKeys.id],
    }),
    person: r.one.schoolPeople({
      from: [r.schoolSessions.schoolId, r.schoolSessions.personId],
      optional: false,
      to: [r.schoolPeople.schoolId, r.schoolPeople.id],
    }),
    school: r.one.schools({ from: r.schoolSessions.schoolId, optional: false, to: r.schools.id }),
  },
  schoolYears: {
    classes: r.many.schoolClasses({
      from: [r.schoolYears.schoolId, r.schoolYears.id],
      to: [r.schoolClasses.schoolId, r.schoolClasses.yearId],
    }),
    school: r.one.schools({ from: r.schoolYears.schoolId, optional: false, to: r.schools.id }),
  },
  schoolTownAsks: {
    school: r.one.schools({
      alias: "asked",
      from: r.schoolTownAsks.schoolId,
      optional: false,
      to: r.schools.id,
    }),
    town: r.one.schools({
      alias: "asking",
      from: r.schoolTownAsks.townId,
      optional: false,
      to: r.schools.id,
    }),
  },
  schools: {
    admissions: r.many.schoolAdmissions({ from: r.schools.id, to: r.schoolAdmissions.schoolId }),
    agreements: r.many.schoolAgreements({ from: r.schools.id, to: r.schoolAgreements.schoolId }),
    dues: r.many.schoolDues({ from: r.schools.id, to: r.schoolDues.schoolId }),
    holds: r.many.recordHolds({ from: r.schools.id, to: r.recordHolds.schoolId }),
    imports: r.many.schoolImports({ from: r.schools.id, to: r.schoolImports.schoolId }),
    joinAsks: r.many.schoolJoinAsks({ from: r.schools.id, to: r.schoolJoinAsks.schoolId }),
    keys: r.many.schoolKeys({ from: r.schools.id, to: r.schoolKeys.schoolId }),
    logins: r.many.schoolLogins({ from: r.schools.id, to: r.schoolLogins.schoolId }),
    messages: r.many.schoolMessages({ from: r.schools.id, to: r.schoolMessages.schoolId }),
    officialSchool: r.one.officialSchools({
      from: r.schools.officialSchoolId,
      to: r.officialSchools.id,
    }),
    organization: r.one.organizations({
      from: r.schools.id,
      optional: false,
      to: r.organizations.id,
    }),
    parent: r.one.schools({ from: r.schools.parentId, to: r.schools.id }),
    people: r.many.schoolPeople({ from: r.schools.id, to: r.schoolPeople.schoolId }),
    schools: r.many.schools({ from: r.schools.id, to: r.schools.parentId }),
    sessions: r.many.schoolSessions({ from: r.schools.id, to: r.schoolSessions.schoolId }),
    townAsks: r.many.schoolTownAsks({
      alias: "asked",
      from: r.schools.id,
      to: r.schoolTownAsks.schoolId,
    }),
    townAsksMade: r.many.schoolTownAsks({
      alias: "asking",
      from: r.schools.id,
      to: r.schoolTownAsks.townId,
    }),
    years: r.many.schoolYears({ from: r.schools.id, to: r.schoolYears.schoolId }),
  },
  sentences: {
    lessonSentences: r.many.lessonSentences({
      from: r.sentences.id,
      to: r.lessonSentences.sentenceId,
    }),
    librarySteps: r.many.steps({ from: r.sentences.id, to: r.steps.sentenceId }),
    organization: r.one.organizations({
      from: r.sentences.organizationId,
      optional: false,
      to: r.organizations.id,
    }),
    pronunciationReviews: r.many.pronunciationReviews({
      from: r.sentences.id,
      to: r.pronunciationReviews.sentenceId,
    }),
  },
  sessions: {
    oauthAccessTokens: r.many.oauthAccessTokens({
      from: r.sessions.id,
      to: r.oauthAccessTokens.sessionId,
    }),
    oauthRefreshTokens: r.many.oauthRefreshTokens({
      from: r.sessions.id,
      to: r.oauthRefreshTokens.sessionId,
    }),
    restoreKey: r.one.restoreKeys({ from: r.sessions.id, to: r.restoreKeys.sessionId }),
    studyReminders: r.many.studyReminders({
      from: r.sessions.id,
      to: r.studyReminders.pushSessionId,
    }),
    user: r.one.users({ from: r.sessions.userId, optional: false, to: r.users.id }),
  },
  sharedGrades: {
    item: r.one.items({ from: r.sharedGrades.itemId, to: r.items.id }),
    step: r.one.steps({ from: r.sharedGrades.stepId, to: r.steps.id }),
  },
  siteDomains: {
    organization: r.one.organizations({
      from: r.siteDomains.organizationId,
      to: r.organizations.id,
    }),
    user: r.one.users({ from: r.siteDomains.userId, to: r.users.id }),
  },
  skillOutlineAsks: {
    goal: r.one.goals({ from: r.skillOutlineAsks.goalId, optional: false, to: r.goals.id }),
  },
  skillPrerequisites: {
    prerequisite: r.one.skills({
      from: r.skillPrerequisites.prerequisiteId,
      optional: false,
      to: r.skills.id,
    }),
    skill: r.one.skills({ from: r.skillPrerequisites.skillId, optional: false, to: r.skills.id }),
  },
  skills: {
    attempts: r.many.attempts({ from: r.skills.id, to: r.attempts.skillId }),
    chapters: r.many.chapterSkills({ from: r.skills.id, to: r.chapterSkills.skillId }),
    dependents: r.many.skillPrerequisites({
      from: r.skills.id,
      to: r.skillPrerequisites.prerequisiteId,
    }),
    items: r.many.items({ from: r.skills.id, to: r.items.skillId }),
    learnerSkills: r.many.learnerSkills({ from: r.skills.id, to: r.learnerSkills.skillId }),
    lessons: r.many.lessonSkills({ from: r.skills.id, to: r.lessonSkills.skillId }),
    mergedInto: r.one.skills({ from: r.skills.mergedIntoId, to: r.skills.id }),
    mergedSkills: r.many.skills({ from: r.skills.id, to: r.skills.mergedIntoId }),
    mistakes: r.many.mistakes({ from: r.skills.id, to: r.mistakes.skillId }),
    openingLines: r.many.openingLineSkills({ from: r.skills.id, to: r.openingLineSkills.skillId }),
    organization: r.one.organizations({ from: r.skills.organizationId, to: r.organizations.id }),
    owner: r.one.users({ from: r.skills.ownerId, to: r.users.id }),
    planItems: r.many.planItems({ from: r.skills.id, to: r.planItems.skillId }),
    prerequisites: r.many.skillPrerequisites({
      from: r.skills.id,
      to: r.skillPrerequisites.skillId,
    }),
    steps: r.many.steps({ from: r.skills.id, to: r.steps.skillId }),
  },
  sourceChangeNotices: {
    examBlueprint: r.one.examBlueprints({
      from: r.sourceChangeNotices.examBlueprintId,
      to: r.examBlueprints.id,
    }),
    reviewFlags: r.many.contentReviewFlags({
      from: r.sourceChangeNotices.id,
      to: r.contentReviewFlags.noticeId,
    }),
    source: r.one.sources({
      from: r.sourceChangeNotices.sourceId,
      optional: false,
      to: r.sources.id,
    }),
  },
  sourceLookups: { source: r.one.sources({ from: r.sourceLookups.sourceId, to: r.sources.id }) },
  sourceRedirects: {
    to: r.one.sources({ from: r.sourceRedirects.toId, optional: false, to: r.sources.id }),
    user: r.one.users({ from: r.sourceRedirects.userId, optional: false, to: r.users.id }),
  },
  sourceUploads: {
    source: r.one.sources({ from: r.sourceUploads.sourceId, optional: false, to: r.sources.id }),
    user: r.one.users({ from: r.sourceUploads.userId, optional: false, to: r.users.id }),
  },
  sources: {
    brandDocuments: r.many.brandDocumentSources({
      from: r.sources.id,
      to: r.brandDocumentSources.sourceId,
    }),
    brandOpenings: r.many.brandOpenings({ from: r.sources.id, to: r.brandOpenings.sourceId }),
    changeNotices: r.many.sourceChangeNotices({
      from: r.sources.id,
      to: r.sourceChangeNotices.sourceId,
    }),
    chapters: r.many.chapterSources({ from: r.sources.id, to: r.chapterSources.sourceId }),
    dataTables: r.many.dataTables({ from: r.sources.id, to: r.dataTables.sourceId }),
    docsOf: r.many.products({ from: r.sources.id, to: r.products.docsSourceId }),
    examBlueprints: r.many.examBlueprints({ from: r.sources.id, to: r.examBlueprints.sourceId }),
    goalSources: r.many.goalSources({ from: r.sources.id, to: r.goalSources.sourceId }),
    items: r.many.items({ from: r.sources.id, to: r.items.sourceId }),
    learnerSources: r.many.learnerSources({ from: r.sources.id, to: r.learnerSources.sourceId }),
    lessons: r.many.lessonSources({ from: r.sources.id, to: r.lessonSources.sourceId }),
    lookups: r.many.sourceLookups({ from: r.sources.id, to: r.sourceLookups.sourceId }),
    organization: r.one.organizations({ from: r.sources.organizationId, to: r.organizations.id }),
    owner: r.one.users({ from: r.sources.ownerId, to: r.users.id }),
    redirectedFrom: r.many.sourceRedirects({ from: r.sources.id, to: r.sourceRedirects.toId }),
    releases: r.many.productReleases({ from: r.sources.id, to: r.productReleases.sourceId }),
    releasesOf: r.many.products({ from: r.sources.id, to: r.products.releasesSourceId }),
    replacedBy: r.one.sources({ from: r.sources.replacedById, to: r.sources.id }),
    replaces: r.many.sources({ from: r.sources.id, to: r.sources.replacedById }),
    stepSources: r.many.stepSources({ from: r.sources.id, to: r.stepSources.sourceId }),
    steps: r.many.steps({ from: r.sources.id, to: r.steps.sourceId }),
    uploads: r.many.sourceUploads({ from: r.sources.id, to: r.sourceUploads.sourceId }),
    websiteOf: r.many.products({ from: r.sources.id, to: r.products.websiteSourceId }),
  },
  spokenTakes: {
    labeledBy: r.one.users({ from: r.spokenTakes.labeledById, to: r.users.id }),
    user: r.one.users({ from: r.spokenTakes.userId, optional: false, to: r.users.id }),
  },
  staffJobItems: {
    job: r.one.staffJobs({ from: r.staffJobItems.jobId, optional: false, to: r.staffJobs.id }),
  },
  staffJobs: { items: r.many.staffJobItems({ from: r.staffJobs.id, to: r.staffJobItems.jobId }) },
  stepExampleLines: {
    step: r.one.steps({ from: r.stepExampleLines.stepId, optional: false, to: r.steps.id }),
    user: r.one.users({ from: r.stepExampleLines.userId, optional: false, to: r.users.id }),
  },
  stepOptionPictures: {
    mediaAsset: r.one.mediaAssets({
      from: r.stepOptionPictures.mediaAssetId,
      optional: false,
      to: r.mediaAssets.id,
    }),
    step: r.one.steps({ from: r.stepOptionPictures.stepId, optional: false, to: r.steps.id }),
  },
  stepSources: {
    source: r.one.sources({ from: r.stepSources.sourceId, optional: false, to: r.sources.id }),
    step: r.one.steps({ from: r.stepSources.stepId, optional: false, to: r.steps.id }),
  },
  steps: {
    answerExplanations: r.many.answerExplanations({
      from: r.steps.id,
      to: r.answerExplanations.stepId,
    }),
    attempts: r.many.attempts({ from: r.steps.id, to: r.attempts.stepId }),
    exampleLines: r.many.stepExampleLines({ from: r.steps.id, to: r.stepExampleLines.stepId }),
    item: r.one.items({ from: r.steps.itemId, to: r.items.id }),
    lesson: r.one.lessons({ from: r.steps.lessonId, optional: false, to: r.lessons.id }),
    mediaAsset: r.one.mediaAssets({ from: r.steps.mediaAssetId, to: r.mediaAssets.id }),
    mistakes: r.many.mistakes({ from: r.steps.id, to: r.mistakes.stepId }),
    optionPictures: r.many.stepOptionPictures({
      from: r.steps.id,
      to: r.stepOptionPictures.stepId,
    }),
    questions: r.many.lessonQuestions({ from: r.steps.id, to: r.lessonQuestions.libraryStepId }),
    sentence: r.one.sentences({ from: r.steps.sentenceId, to: r.sentences.id }),
    sharedGrades: r.many.sharedGrades({ from: r.steps.id, to: r.sharedGrades.stepId }),
    sharedTutorAnswers: r.many.tutorSharedAnswers({
      from: r.steps.id,
      to: r.tutorSharedAnswers.stepId,
    }),
    skill: r.one.skills({ from: r.steps.skillId, to: r.skills.id }),
    source: r.one.sources({ from: r.steps.sourceId, to: r.sources.id }),
    sources: r.many.stepSources({ from: r.steps.id, to: r.stepSources.stepId }),
    tutorFigures: r.many.tutorFigures({ from: r.steps.id, to: r.tutorFigures.stepId }),
    word: r.one.words({ from: r.steps.wordId, to: r.words.id }),
  },
  studentEmails: {
    person: r.one.schoolPeople({
      from: [r.studentEmails.schoolId, r.studentEmails.personId],
      optional: false,
      to: [r.schoolPeople.schoolId, r.schoolPeople.id],
    }),
  },
  studentWords: {
    person: r.one.schoolPeople({
      from: [r.studentWords.schoolId, r.studentWords.personId],
      optional: false,
      to: [r.schoolPeople.schoolId, r.schoolPeople.id],
    }),
  },
  studentCourses: {
    person: r.one.schoolPeople({
      from: [r.studentCourses.schoolId, r.studentCourses.personId],
      optional: false,
      to: [r.schoolPeople.schoolId, r.schoolPeople.id],
    }),
  },
  studyReminders: {
    pushSession: r.one.sessions({ from: r.studyReminders.pushSessionId, to: r.sessions.id }),
    user: r.one.users({ from: r.studyReminders.userId, optional: false, to: r.users.id }),
  },
  studySessionBlocks: {
    conversation: r.one.languageConversations({
      from: r.studySessionBlocks.id,
      to: r.languageConversations.studyBlockId,
    }),
    lesson: r.one.lessons({ from: r.studySessionBlocks.lessonId, to: r.lessons.id }),
    mockExam: r.one.mockExams({ from: r.studySessionBlocks.id, to: r.mockExams.blockId }),
    session: r.one.studySessions({
      from: r.studySessionBlocks.sessionId,
      optional: false,
      to: r.studySessions.id,
    }),
  },
  studySessions: {
    attempts: r.many.attempts({ from: r.studySessions.id, to: r.attempts.studySessionId }),
    blocks: r.many.studySessionBlocks({
      from: r.studySessions.id,
      to: r.studySessionBlocks.sessionId,
    }),
    goal: r.one.goals({ from: r.studySessions.goalId, to: r.goals.id }),
    user: r.one.users({ from: r.studySessions.userId, optional: false, to: r.users.id }),
  },
  subscriptions: {
    brandPeriods: r.many.brandPeriods({
      from: r.subscriptions.id,
      to: r.brandPeriods.subscriptionId,
    }),
    contract: r.one.organizationContracts({
      from: r.subscriptions.id,
      to: r.organizationContracts.subscriptionId,
    }),
    user: r.one.users({ from: r.subscriptions.userId, to: r.users.id }),
  },
  targetCutoffs: {
    examBlueprint: r.one.examBlueprints({
      from: r.targetCutoffs.examBlueprintId,
      optional: false,
      to: r.examBlueprints.id,
    }),
  },
  teachingChanges: {
    figure: r.one.tutorFigures({ from: r.teachingChanges.figureId, to: r.tutorFigures.id }),
    goal: r.one.goals({ from: r.teachingChanges.goalId, optional: false, to: r.goals.id }),
    question: r.one.lessonQuestions({
      from: r.teachingChanges.questionId,
      optional: false,
      to: r.lessonQuestions.id,
    }),
    saying: r.one.learnerSayings({ from: r.teachingChanges.sayingId, to: r.learnerSayings.id }),
    user: r.one.users({ from: r.teachingChanges.userId, optional: false, to: r.users.id }),
  },
  termResults: {
    classSubject: r.one.classSubjects({
      from: [r.termResults.schoolId, r.termResults.classId, r.termResults.classSubjectId],
      to: [r.classSubjects.schoolId, r.classSubjects.classId, r.classSubjects.id],
    }),
    enrollment: r.one.enrollments({
      from: [r.termResults.schoolId, r.termResults.classId, r.termResults.enrollmentId],
      optional: false,
      to: [r.enrollments.schoolId, r.enrollments.classId, r.enrollments.id],
    }),
  },
  teamsAssignmentTargets: {
    assignment: r.one.teamsAssignments({
      from: [r.teamsAssignmentTargets.organizationId, r.teamsAssignmentTargets.assignmentId],
      optional: false,
      to: [r.teamsAssignments.organizationId, r.teamsAssignments.id],
    }),
    company: r.one.teamsCompanies({
      from: r.teamsAssignmentTargets.organizationId,
      optional: false,
      to: r.teamsCompanies.organizationId,
    }),
    group: r.one.teamsGroups({
      from: [r.teamsAssignmentTargets.organizationId, r.teamsAssignmentTargets.groupId],
      to: [r.teamsGroups.organizationId, r.teamsGroups.id],
    }),
    person: r.one.teamsPeople({
      from: [r.teamsAssignmentTargets.organizationId, r.teamsAssignmentTargets.personId],
      to: [r.teamsPeople.organizationId, r.teamsPeople.id],
    }),
  },
  teamsAssignments: {
    checker: r.one.teamsPeople({
      from: [r.teamsAssignments.organizationId, r.teamsAssignments.checkerId],
      to: [r.teamsPeople.organizationId, r.teamsPeople.id],
    }),
    company: r.one.teamsCompanies({
      from: r.teamsAssignments.organizationId,
      optional: false,
      to: r.teamsCompanies.organizationId,
    }),
    givenBy: r.one.teamsPeople({
      from: [r.teamsAssignments.organizationId, r.teamsAssignments.givenById],
      to: [r.teamsPeople.organizationId, r.teamsPeople.id],
    }),
    path: r.one.teamsPaths({
      from: [r.teamsAssignments.organizationId, r.teamsAssignments.pathId],
      to: [r.teamsPaths.organizationId, r.teamsPaths.id],
    }),
    shownPractices: r.many.teamsShownPractices({
      from: [r.teamsAssignments.organizationId, r.teamsAssignments.id],
      to: [r.teamsShownPractices.organizationId, r.teamsShownPractices.assignmentId],
    }),
    situation: r.one.teamsSituations({
      from: [r.teamsAssignments.organizationId, r.teamsAssignments.situationId],
      to: [r.teamsSituations.organizationId, r.teamsSituations.id],
    }),
    targets: r.many.teamsAssignmentTargets({
      from: [r.teamsAssignments.organizationId, r.teamsAssignments.id],
      to: [r.teamsAssignmentTargets.organizationId, r.teamsAssignmentTargets.assignmentId],
    }),
    training: r.one.teamsTrainings({
      from: [r.teamsAssignments.organizationId, r.teamsAssignments.trainingId],
      to: [r.teamsTrainings.organizationId, r.teamsTrainings.id],
    }),
    works: r.many.teamsWorks({
      from: [r.teamsAssignments.organizationId, r.teamsAssignments.id],
      to: [r.teamsWorks.organizationId, r.teamsWorks.assignmentId],
    }),
  },
  teamsCompanies: {
    assignmentTargets: r.many.teamsAssignmentTargets({
      from: r.teamsCompanies.organizationId,
      to: r.teamsAssignmentTargets.organizationId,
    }),
    assignments: r.many.teamsAssignments({
      from: r.teamsCompanies.organizationId,
      to: r.teamsAssignments.organizationId,
    }),
    editions: r.many.teamsEditions({
      from: r.teamsCompanies.organizationId,
      to: r.teamsEditions.organizationId,
    }),
    groupPeople: r.many.teamsGroupPeople({
      from: r.teamsCompanies.organizationId,
      to: r.teamsGroupPeople.organizationId,
    }),
    groups: r.many.teamsGroups({
      from: r.teamsCompanies.organizationId,
      to: r.teamsGroups.organizationId,
    }),
    history: r.many.teamsHistories({
      from: r.teamsCompanies.organizationId,
      to: r.teamsHistories.organizationId,
    }),
    imports: r.many.teamsImports({
      from: r.teamsCompanies.organizationId,
      to: r.teamsImports.organizationId,
    }),
    links: r.many.teamsLinks({
      from: r.teamsCompanies.organizationId,
      to: r.teamsLinks.organizationId,
    }),
    messages: r.many.teamsMessages({
      from: r.teamsCompanies.organizationId,
      to: r.teamsMessages.organizationId,
    }),
    notes: r.many.teamsNotes({
      from: r.teamsCompanies.organizationId,
      to: r.teamsNotes.organizationId,
    }),
    paths: r.many.teamsPaths({
      from: r.teamsCompanies.organizationId,
      to: r.teamsPaths.organizationId,
    }),
    people: r.many.teamsPeople({
      from: r.teamsCompanies.organizationId,
      to: r.teamsPeople.organizationId,
    }),
    points: r.many.teamsPoints({
      from: r.teamsCompanies.organizationId,
      to: r.teamsPoints.organizationId,
    }),
    proofs: r.many.teamsProofs({
      from: r.teamsCompanies.organizationId,
      to: r.teamsProofs.organizationId,
    }),
    proposals: r.many.teamsProposals({
      from: r.teamsCompanies.organizationId,
      to: r.teamsProposals.organizationId,
    }),
    shownPractices: r.many.teamsShownPractices({
      from: r.teamsCompanies.organizationId,
      to: r.teamsShownPractices.organizationId,
    }),
    situations: r.many.teamsSituations({
      from: r.teamsCompanies.organizationId,
      to: r.teamsSituations.organizationId,
    }),
    stays: r.many.teamsStays({
      from: r.teamsCompanies.organizationId,
      to: r.teamsStays.organizationId,
    }),
    texts: r.many.teamsTexts({
      from: r.teamsCompanies.organizationId,
      to: r.teamsTexts.organizationId,
    }),
    topics: r.many.teamsTopics({
      from: r.teamsCompanies.organizationId,
      to: r.teamsTopics.organizationId,
    }),
    trainings: r.many.teamsTrainings({
      from: r.teamsCompanies.organizationId,
      to: r.teamsTrainings.organizationId,
    }),
    works: r.many.teamsWorks({
      from: r.teamsCompanies.organizationId,
      to: r.teamsWorks.organizationId,
    }),
  },
  teamsEditions: {
    company: r.one.teamsCompanies({
      from: r.teamsEditions.organizationId,
      optional: false,
      to: r.teamsCompanies.organizationId,
    }),
    training: r.one.teamsTrainings({
      from: [r.teamsEditions.organizationId, r.teamsEditions.trainingId],
      optional: false,
      to: [r.teamsTrainings.organizationId, r.teamsTrainings.id],
    }),
  },
  teamsGroupPeople: {
    company: r.one.teamsCompanies({
      from: r.teamsGroupPeople.organizationId,
      optional: false,
      to: r.teamsCompanies.organizationId,
    }),
    group: r.one.teamsGroups({
      from: [r.teamsGroupPeople.organizationId, r.teamsGroupPeople.groupId],
      optional: false,
      to: [r.teamsGroups.organizationId, r.teamsGroups.id],
    }),
    person: r.one.teamsPeople({
      from: [r.teamsGroupPeople.organizationId, r.teamsGroupPeople.personId],
      optional: false,
      to: [r.teamsPeople.organizationId, r.teamsPeople.id],
    }),
  },
  teamsGroups: {
    company: r.one.teamsCompanies({
      from: r.teamsGroups.organizationId,
      optional: false,
      to: r.teamsCompanies.organizationId,
    }),
    links: r.many.teamsLinks({
      from: [r.teamsGroups.organizationId, r.teamsGroups.id],
      to: [r.teamsLinks.organizationId, r.teamsLinks.groupId],
    }),
    people: r.many.teamsGroupPeople({
      from: [r.teamsGroups.organizationId, r.teamsGroups.id],
      to: [r.teamsGroupPeople.organizationId, r.teamsGroupPeople.groupId],
    }),
    targets: r.many.teamsAssignmentTargets({
      from: [r.teamsGroups.organizationId, r.teamsGroups.id],
      to: [r.teamsAssignmentTargets.organizationId, r.teamsAssignmentTargets.groupId],
    }),
    topics: r.many.teamsTopics({
      from: [r.teamsGroups.organizationId, r.teamsGroups.id],
      to: [r.teamsTopics.organizationId, r.teamsTopics.groupId],
    }),
  },
  teamsHistories: {
    company: r.one.teamsCompanies({
      from: r.teamsHistories.organizationId,
      optional: false,
      to: r.teamsCompanies.organizationId,
    }),
  },
  teamsImports: {
    company: r.one.teamsCompanies({
      from: r.teamsImports.organizationId,
      optional: false,
      to: r.teamsCompanies.organizationId,
    }),
    people: r.many.teamsPeople({
      from: [r.teamsImports.organizationId, r.teamsImports.id],
      to: [r.teamsPeople.organizationId, r.teamsPeople.importId],
    }),
  },
  teamsLinks: {
    brought: r.many.teamsPeople({
      from: [r.teamsLinks.organizationId, r.teamsLinks.id],
      to: [r.teamsPeople.organizationId, r.teamsPeople.linkId],
    }),
    company: r.one.teamsCompanies({
      from: r.teamsLinks.organizationId,
      optional: false,
      to: r.teamsCompanies.organizationId,
    }),
    group: r.one.teamsGroups({
      from: [r.teamsLinks.organizationId, r.teamsLinks.groupId],
      to: [r.teamsGroups.organizationId, r.teamsGroups.id],
    }),
    madeBy: r.one.teamsPeople({
      from: [r.teamsLinks.organizationId, r.teamsLinks.madeById],
      to: [r.teamsPeople.organizationId, r.teamsPeople.id],
    }),
  },
  teamsMessages: {
    company: r.one.teamsCompanies({
      from: r.teamsMessages.organizationId,
      optional: false,
      to: r.teamsCompanies.organizationId,
    }),
    person: r.one.teamsPeople({
      from: [r.teamsMessages.organizationId, r.teamsMessages.personId],
      optional: false,
      to: [r.teamsPeople.organizationId, r.teamsPeople.id],
    }),
  },
  teamsNotes: {
    company: r.one.teamsCompanies({
      from: r.teamsNotes.organizationId,
      optional: false,
      to: r.teamsCompanies.organizationId,
    }),
    from: r.one.teamsPeople({
      from: [r.teamsNotes.organizationId, r.teamsNotes.fromId],
      optional: false,
      to: [r.teamsPeople.organizationId, r.teamsPeople.id],
    }),
    to: r.one.teamsPeople({
      from: [r.teamsNotes.organizationId, r.teamsNotes.toId],
      to: [r.teamsPeople.organizationId, r.teamsPeople.id],
    }),
    training: r.one.teamsTrainings({
      from: [r.teamsNotes.organizationId, r.teamsNotes.trainingId],
      to: [r.teamsTrainings.organizationId, r.teamsTrainings.id],
    }),
  },
  teamsOwnAnswers: {
    part: r.one.teamsOwnParts({
      from: r.teamsOwnAnswers.partId,
      optional: false,
      to: r.teamsOwnParts.id,
    }),
    user: r.one.users({ from: r.teamsOwnAnswers.userId, optional: false, to: r.users.id }),
  },
  teamsOwnParts: {
    answers: r.many.teamsOwnAnswers({ from: r.teamsOwnParts.id, to: r.teamsOwnAnswers.partId }),
    user: r.one.users({ from: r.teamsOwnParts.userId, optional: false, to: r.users.id }),
  },
  teamsPaths: {
    assignments: r.many.teamsAssignments({
      from: [r.teamsPaths.organizationId, r.teamsPaths.id],
      to: [r.teamsAssignments.organizationId, r.teamsAssignments.pathId],
    }),
    company: r.one.teamsCompanies({
      from: r.teamsPaths.organizationId,
      optional: false,
      to: r.teamsCompanies.organizationId,
    }),
  },
  teamsPeople: {
    alsoAnswersFor: r.many.teamsTrainings({
      from: [r.teamsPeople.organizationId, r.teamsPeople.id],
      to: [r.teamsTrainings.organizationId, r.teamsTrainings.otherAnswererId],
    }),
    answersFor: r.many.teamsTrainings({
      from: [r.teamsPeople.organizationId, r.teamsPeople.id],
      to: [r.teamsTrainings.organizationId, r.teamsTrainings.answererId],
    }),
    buddy: r.one.teamsPeople({
      from: [r.teamsPeople.organizationId, r.teamsPeople.buddyId],
      to: [r.teamsPeople.organizationId, r.teamsPeople.id],
    }),
    buddyOf: r.many.teamsPeople({
      from: [r.teamsPeople.organizationId, r.teamsPeople.id],
      to: [r.teamsPeople.organizationId, r.teamsPeople.buddyId],
    }),
    checks: r.many.teamsAssignments({
      from: [r.teamsPeople.organizationId, r.teamsPeople.id],
      to: [r.teamsAssignments.organizationId, r.teamsAssignments.checkerId],
    }),
    company: r.one.teamsCompanies({
      from: r.teamsPeople.organizationId,
      optional: false,
      to: r.teamsCompanies.organizationId,
    }),
    confirmed: r.many.teamsWorks({
      from: [r.teamsPeople.organizationId, r.teamsPeople.id],
      to: [r.teamsWorks.organizationId, r.teamsWorks.confirmedById],
    }),
    gave: r.many.teamsAssignments({
      from: [r.teamsPeople.organizationId, r.teamsPeople.id],
      to: [r.teamsAssignments.organizationId, r.teamsAssignments.givenById],
    }),
    givenTo: r.many.teamsAssignmentTargets({
      from: [r.teamsPeople.organizationId, r.teamsPeople.id],
      to: [r.teamsAssignmentTargets.organizationId, r.teamsAssignmentTargets.personId],
    }),
    groups: r.many.teamsGroupPeople({
      from: [r.teamsPeople.organizationId, r.teamsPeople.id],
      to: [r.teamsGroupPeople.organizationId, r.teamsGroupPeople.personId],
    }),
    import: r.one.teamsImports({
      from: [r.teamsPeople.organizationId, r.teamsPeople.importId],
      to: [r.teamsImports.organizationId, r.teamsImports.id],
    }),
    keeps: r.many.teamsTrainings({
      from: [r.teamsPeople.organizationId, r.teamsPeople.id],
      to: [r.teamsTrainings.organizationId, r.teamsTrainings.keeperId],
    }),
    link: r.one.teamsLinks({
      from: [r.teamsPeople.organizationId, r.teamsPeople.linkId],
      to: [r.teamsLinks.organizationId, r.teamsLinks.id],
    }),
    linksMade: r.many.teamsLinks({
      from: [r.teamsPeople.organizationId, r.teamsPeople.id],
      to: [r.teamsLinks.organizationId, r.teamsLinks.madeById],
    }),
    messages: r.many.teamsMessages({
      from: [r.teamsPeople.organizationId, r.teamsPeople.id],
      to: [r.teamsMessages.organizationId, r.teamsMessages.personId],
    }),
    notes: r.many.teamsNotes({
      from: [r.teamsPeople.organizationId, r.teamsPeople.id],
      to: [r.teamsNotes.organizationId, r.teamsNotes.fromId],
    }),
    notesToAnswer: r.many.teamsNotes({
      from: [r.teamsPeople.organizationId, r.teamsPeople.id],
      to: [r.teamsNotes.organizationId, r.teamsNotes.toId],
    }),
    settledPoints: r.many.teamsPoints({
      from: [r.teamsPeople.organizationId, r.teamsPeople.id],
      to: [r.teamsPoints.organizationId, r.teamsPoints.settledById],
    }),
    shownTo: r.many.teamsShownPractices({
      from: [r.teamsPeople.organizationId, r.teamsPeople.id],
      to: [r.teamsShownPractices.organizationId, r.teamsShownPractices.toId],
    }),
    shows: r.many.teamsShownPractices({
      from: [r.teamsPeople.organizationId, r.teamsPeople.id],
      to: [r.teamsShownPractices.organizationId, r.teamsShownPractices.personId],
    }),
    stays: r.many.teamsStays({
      from: [r.teamsPeople.organizationId, r.teamsPeople.id],
      to: [r.teamsStays.organizationId, r.teamsStays.personId],
    }),
    works: r.many.teamsWorks({
      from: [r.teamsPeople.organizationId, r.teamsPeople.id],
      to: [r.teamsWorks.organizationId, r.teamsWorks.personId],
    }),
  },
  teamsPoints: {
    company: r.one.teamsCompanies({
      from: r.teamsPoints.organizationId,
      optional: false,
      to: r.teamsCompanies.organizationId,
    }),
    settledBy: r.one.teamsPeople({
      from: [r.teamsPoints.organizationId, r.teamsPoints.settledById],
      to: [r.teamsPeople.organizationId, r.teamsPeople.id],
    }),
    situation: r.one.teamsSituations({
      from: [r.teamsPoints.organizationId, r.teamsPoints.situationId],
      to: [r.teamsSituations.organizationId, r.teamsSituations.id],
    }),
    training: r.one.teamsTrainings({
      from: [r.teamsPoints.organizationId, r.teamsPoints.trainingId],
      optional: false,
      to: [r.teamsTrainings.organizationId, r.teamsTrainings.id],
    }),
  },
  teamsProofs: {
    company: r.one.teamsCompanies({
      from: r.teamsProofs.organizationId,
      optional: false,
      to: r.teamsCompanies.organizationId,
    }),
    correctedBy: r.many.teamsProofs({
      from: [r.teamsProofs.organizationId, r.teamsProofs.id],
      to: [r.teamsProofs.organizationId, r.teamsProofs.correctsId],
    }),
    corrects: r.one.teamsProofs({
      from: [r.teamsProofs.organizationId, r.teamsProofs.correctsId],
      to: [r.teamsProofs.organizationId, r.teamsProofs.id],
    }),
  },
  teamsProposals: {
    company: r.one.teamsCompanies({
      from: r.teamsProposals.organizationId,
      optional: false,
      to: r.teamsCompanies.organizationId,
    }),
  },
  teamsSavedLessons: {
    user: r.one.users({ from: r.teamsSavedLessons.userId, optional: false, to: r.users.id }),
  },
  teamsShownPractices: {
    assignment: r.one.teamsAssignments({
      from: [r.teamsShownPractices.organizationId, r.teamsShownPractices.assignmentId],
      to: [r.teamsAssignments.organizationId, r.teamsAssignments.id],
    }),
    company: r.one.teamsCompanies({
      from: r.teamsShownPractices.organizationId,
      optional: false,
      to: r.teamsCompanies.organizationId,
    }),
    person: r.one.teamsPeople({
      from: [r.teamsShownPractices.organizationId, r.teamsShownPractices.personId],
      optional: false,
      to: [r.teamsPeople.organizationId, r.teamsPeople.id],
    }),
    situation: r.one.teamsSituations({
      from: [r.teamsShownPractices.organizationId, r.teamsShownPractices.situationId],
      to: [r.teamsSituations.organizationId, r.teamsSituations.id],
    }),
    to: r.one.teamsPeople({
      from: [r.teamsShownPractices.organizationId, r.teamsShownPractices.toId],
      optional: false,
      to: [r.teamsPeople.organizationId, r.teamsPeople.id],
    }),
  },
  teamsSituations: {
    assignments: r.many.teamsAssignments({
      from: [r.teamsSituations.organizationId, r.teamsSituations.id],
      to: [r.teamsAssignments.organizationId, r.teamsAssignments.situationId],
    }),
    company: r.one.teamsCompanies({
      from: r.teamsSituations.organizationId,
      optional: false,
      to: r.teamsCompanies.organizationId,
    }),
    points: r.many.teamsPoints({
      from: [r.teamsSituations.organizationId, r.teamsSituations.id],
      to: [r.teamsPoints.organizationId, r.teamsPoints.situationId],
    }),
    shownPractices: r.many.teamsShownPractices({
      from: [r.teamsSituations.organizationId, r.teamsSituations.id],
      to: [r.teamsShownPractices.organizationId, r.teamsShownPractices.situationId],
    }),
    trainings: r.many.teamsTrainings({
      from: [r.teamsSituations.organizationId, r.teamsSituations.id],
      to: [r.teamsTrainings.organizationId, r.teamsTrainings.situationId],
    }),
    works: r.many.teamsWorks({
      from: [r.teamsSituations.organizationId, r.teamsSituations.id],
      to: [r.teamsWorks.organizationId, r.teamsWorks.situationId],
    }),
  },
  teamsStays: {
    company: r.one.teamsCompanies({
      from: r.teamsStays.organizationId,
      optional: false,
      to: r.teamsCompanies.organizationId,
    }),
    person: r.one.teamsPeople({
      from: [r.teamsStays.organizationId, r.teamsStays.personId],
      optional: false,
      to: [r.teamsPeople.organizationId, r.teamsPeople.id],
    }),
  },
  teamsTexts: {
    company: r.one.teamsCompanies({
      from: r.teamsTexts.organizationId,
      optional: false,
      to: r.teamsCompanies.organizationId,
    }),
    trainings: r.many.teamsTrainings({
      from: [r.teamsTexts.organizationId, r.teamsTexts.hash],
      to: [r.teamsTrainings.organizationId, r.teamsTrainings.policyHash],
    }),
  },
  teamsTopics: {
    company: r.one.teamsCompanies({
      from: r.teamsTopics.organizationId,
      optional: false,
      to: r.teamsCompanies.organizationId,
    }),
    group: r.one.teamsGroups({
      from: [r.teamsTopics.organizationId, r.teamsTopics.groupId],
      to: [r.teamsGroups.organizationId, r.teamsGroups.id],
    }),
    training: r.one.teamsTrainings({
      from: [r.teamsTopics.organizationId, r.teamsTopics.trainingId],
      to: [r.teamsTrainings.organizationId, r.teamsTrainings.id],
    }),
  },
  teamsTrainings: {
    answerer: r.one.teamsPeople({
      from: [r.teamsTrainings.organizationId, r.teamsTrainings.answererId],
      to: [r.teamsPeople.organizationId, r.teamsPeople.id],
    }),
    assignments: r.many.teamsAssignments({
      from: [r.teamsTrainings.organizationId, r.teamsTrainings.id],
      to: [r.teamsAssignments.organizationId, r.teamsAssignments.trainingId],
    }),
    company: r.one.teamsCompanies({
      from: r.teamsTrainings.organizationId,
      optional: false,
      to: r.teamsCompanies.organizationId,
    }),
    editions: r.many.teamsEditions({
      from: [r.teamsTrainings.organizationId, r.teamsTrainings.id],
      to: [r.teamsEditions.organizationId, r.teamsEditions.trainingId],
    }),
    keeper: r.one.teamsPeople({
      from: [r.teamsTrainings.organizationId, r.teamsTrainings.keeperId],
      to: [r.teamsPeople.organizationId, r.teamsPeople.id],
    }),
    notes: r.many.teamsNotes({
      from: [r.teamsTrainings.organizationId, r.teamsTrainings.id],
      to: [r.teamsNotes.organizationId, r.teamsNotes.trainingId],
    }),
    otherAnswerer: r.one.teamsPeople({
      from: [r.teamsTrainings.organizationId, r.teamsTrainings.otherAnswererId],
      to: [r.teamsPeople.organizationId, r.teamsPeople.id],
    }),
    points: r.many.teamsPoints({
      from: [r.teamsTrainings.organizationId, r.teamsTrainings.id],
      to: [r.teamsPoints.organizationId, r.teamsPoints.trainingId],
    }),
    policy: r.one.teamsTexts({
      from: [r.teamsTrainings.organizationId, r.teamsTrainings.policyHash],
      to: [r.teamsTexts.organizationId, r.teamsTexts.hash],
    }),
    situation: r.one.teamsSituations({
      from: [r.teamsTrainings.organizationId, r.teamsTrainings.situationId],
      to: [r.teamsSituations.organizationId, r.teamsSituations.id],
    }),
    topics: r.many.teamsTopics({
      from: [r.teamsTrainings.organizationId, r.teamsTrainings.id],
      to: [r.teamsTopics.organizationId, r.teamsTopics.trainingId],
    }),
    works: r.many.teamsWorks({
      from: [r.teamsTrainings.organizationId, r.teamsTrainings.id],
      to: [r.teamsWorks.organizationId, r.teamsWorks.trainingId],
    }),
  },
  teamsWorks: {
    assignment: r.one.teamsAssignments({
      from: [r.teamsWorks.organizationId, r.teamsWorks.assignmentId],
      optional: false,
      to: [r.teamsAssignments.organizationId, r.teamsAssignments.id],
    }),
    company: r.one.teamsCompanies({
      from: r.teamsWorks.organizationId,
      optional: false,
      to: r.teamsCompanies.organizationId,
    }),
    confirmedBy: r.one.teamsPeople({
      from: [r.teamsWorks.organizationId, r.teamsWorks.confirmedById],
      to: [r.teamsPeople.organizationId, r.teamsPeople.id],
    }),
    person: r.one.teamsPeople({
      from: [r.teamsWorks.organizationId, r.teamsWorks.personId],
      optional: false,
      to: [r.teamsPeople.organizationId, r.teamsPeople.id],
    }),
    situation: r.one.teamsSituations({
      from: [r.teamsWorks.organizationId, r.teamsWorks.situationId],
      to: [r.teamsSituations.organizationId, r.teamsSituations.id],
    }),
    training: r.one.teamsTrainings({
      from: [r.teamsWorks.organizationId, r.teamsWorks.trainingId],
      to: [r.teamsTrainings.organizationId, r.teamsTrainings.id],
    }),
  },
  skillTests: {
    user: r.one.users({ from: r.skillTests.userId, optional: false, to: r.users.id }),
    conversation: r.one.languageConversations({
      from: r.skillTests.conversationId,
      to: r.languageConversations.id,
    }),
  },
  testOuts: {
    goal: r.one.goals({ from: r.testOuts.goalId, optional: false, to: r.goals.id }),
    user: r.one.users({ from: r.testOuts.userId, optional: false, to: r.users.id }),
  },
  testRounds: {
    before: r.one.testRounds({
      from: [r.testRounds.schoolId, r.testRounds.beforeId],
      to: [r.testRounds.schoolId, r.testRounds.id],
    }),
    school: r.one.schools({ from: r.testRounds.schoolId, optional: false, to: r.schools.id }),
    tests: r.many.roundTests({
      from: [r.testRounds.schoolId, r.testRounds.id],
      to: [r.roundTests.schoolId, r.roundTests.roundId],
    }),
  },
  trainingLessons: {
    person: r.one.schoolPeople({
      from: [r.trainingLessons.schoolId, r.trainingLessons.personId],
      optional: false,
      to: [r.schoolPeople.schoolId, r.schoolPeople.id],
    }),
  },
  tutorFigures: {
    changes: r.many.teachingChanges({ from: r.tutorFigures.id, to: r.teachingChanges.figureId }),
    step: r.one.steps({ from: r.tutorFigures.stepId, optional: false, to: r.steps.id }),
  },
  tutorQuestionActivities: {
    goal: r.one.goals({ from: r.tutorQuestionActivities.goalId, to: r.goals.id }),
    user: r.one.users({ from: r.tutorQuestionActivities.userId, optional: false, to: r.users.id }),
  },
  tutorSharedAnswers: {
    questions: r.many.lessonQuestions({
      from: r.tutorSharedAnswers.id,
      to: r.lessonQuestions.sharedAnswerId,
    }),
    step: r.one.steps({ from: r.tutorSharedAnswers.stepId, optional: false, to: r.steps.id }),
  },
  usageRecords: {
    user: r.one.users({ from: r.usageRecords.userId, optional: false, to: r.users.id }),
  },
  userLearningProfiles: {
    activeGoal: r.one.goals({ from: r.userLearningProfiles.activeGoalId, to: r.goals.id }),
    user: r.one.users({ from: r.userLearningProfiles.userId, optional: false, to: r.users.id }),
  },
  userProgress: {
    user: r.one.users({ from: r.userProgress.userId, optional: false, to: r.users.id }),
  },
  users: {
    accounts: r.many.accounts({ from: r.users.id, to: r.accounts.userId }),
    aiCalls: r.many.aiCalls({ from: r.users.id, to: r.aiCalls.userId }),
    attempts: r.many.attempts({ from: r.users.id, to: r.attempts.userId }),
    blocked: r.many.blocks({ alias: "blocker", from: r.users.id, to: r.blocks.userId }),
    blockedBy: r.many.blocks({ alias: "blocked", from: r.users.id, to: r.blocks.blockedId }),
    brandAgreements: r.many.brandHandoverAgreements({
      from: r.users.id,
      to: r.brandHandoverAgreements.userId,
    }),
    brandClaims: r.many.brandClaimDisputes({ from: r.users.id, to: r.brandClaimDisputes.userId }),
    brandFinishes: r.many.brandFinishes({ from: r.users.id, to: r.brandFinishes.userId }),
    brandHandovers: r.many.brandHandoverPeople({
      from: r.users.id,
      to: r.brandHandoverPeople.userId,
    }),
    brandPeople: r.many.brandPeople({ from: r.users.id, to: r.brandPeople.userId }),
    certificates: r.many.certificates({ from: r.users.id, to: r.certificates.userId }),
    codeRuns: r.many.codeRuns({ from: r.users.id, to: r.codeRuns.userId }),
    confirmedRoles: r.many.profileRoles({
      alias: "confirmedRole",
      from: r.users.id,
      to: r.profileRoles.confirmedById,
    }),
    dailyProgress: r.many.dailyProgress({ from: r.users.id, to: r.dailyProgress.userId }),
    decidedContentFixes: r.many.contentFixes({ from: r.users.id, to: r.contentFixes.deciderId }),
    evaluationRuns: r.many.evaluationRuns({ from: r.users.id, to: r.evaluationRuns.userId }),
    examResults: r.many.examResults({ from: r.users.id, to: r.examResults.userId }),
    feedback: r.many.feedback({ from: r.users.id, to: r.feedback.userId }),
    followUps: r.many.followUps({ from: r.users.id, to: r.followUps.userId }),
    followers: r.many.follows({
      alias: "followedPerson",
      from: r.users.id,
      to: r.follows.personId,
    }),
    follows: r.many.follows({ alias: "follower", from: r.users.id, to: r.follows.userId }),
    goalUnderstandings: r.many.goalUnderstandings({
      from: r.users.id,
      to: r.goalUnderstandings.userId,
    }),
    goals: r.many.goals({ from: r.users.id, to: r.goals.userId }),
    instrumentWaitlist: r.many.instrumentWaitlistEntries({
      from: r.users.id,
      to: r.instrumentWaitlistEntries.userId,
    }),
    interests: r.many.interests({ from: r.users.id, to: r.interests.userId }),
    invitations: r.many.invitations({ from: r.users.id, to: r.invitations.inviterId }),
    labeledSpokenTakes: r.many.spokenTakes({ from: r.users.id, to: r.spokenTakes.labeledById }),
    languageConversations: r.many.languageConversations({
      from: r.users.id,
      to: r.languageConversations.userId,
    }),
    languageSkillLevels: r.many.languageSkillLevels({
      from: r.users.id,
      to: r.languageSkillLevels.userId,
    }),
    learnerCallScenarios: r.many.learnerCallScenarios({
      from: r.users.id,
      to: r.learnerCallScenarios.userId,
    }),
    learnerConditions: r.many.learnerConditions({
      from: r.users.id,
      to: r.learnerConditions.userId,
    }),
    learnerLanguages: r.many.learnerLanguages({ from: r.users.id, to: r.learnerLanguages.userId }),
    learnerMindMaps: r.many.learnerMindMaps({ from: r.users.id, to: r.learnerMindMaps.userId }),
    learnerSayings: r.many.learnerSayings({ from: r.users.id, to: r.learnerSayings.userId }),
    learnerSkills: r.many.learnerSkills({ from: r.users.id, to: r.learnerSkills.userId }),
    learnerSources: r.many.learnerSources({ from: r.users.id, to: r.learnerSources.userId }),
    learnerWords: r.many.learnerWords({ from: r.users.id, to: r.learnerWords.userId }),
    learningEvents: r.many.learningEvents({ from: r.users.id, to: r.learningEvents.userId }),
    learningProfile: r.one.userLearningProfiles({
      from: r.users.id,
      to: r.userLearningProfiles.userId,
    }),
    liveCallConnections: r.many.liveCallConnections({
      from: r.users.id,
      to: r.liveCallConnections.userId,
    }),
    members: r.many.members({ from: r.users.id, to: r.members.userId }),
    memoryFacts: r.many.memoryFacts({ from: r.users.id, to: r.memoryFacts.userId }),
    milestones: r.many.milestones({ from: r.users.id, to: r.milestones.userId }),
    mindMaps: r.many.mindMaps({ from: r.users.id, to: r.mindMaps.ownerId }),
    mistakePatterns: r.many.mistakePatterns({ from: r.users.id, to: r.mistakePatterns.userId }),
    mistakePracticeRounds: r.many.mistakePracticeRounds({
      from: r.users.id,
      to: r.mistakePracticeRounds.userId,
    }),
    mistakes: r.many.mistakes({ from: r.users.id, to: r.mistakes.userId }),
    mockExams: r.many.mockExams({ from: r.users.id, to: r.mockExams.userId }),
    mockItemUses: r.many.mockItemUses({ from: r.users.id, to: r.mockItemUses.userId }),
    modelGrades: r.many.modelGrades({ from: r.users.id, to: r.modelGrades.userId }),
    newsletterSubscriber: r.one.newsletterSubscribers({
      from: r.users.id,
      to: r.newsletterSubscribers.userId,
    }),
    oauthAccessTokens: r.many.oauthAccessTokens({
      from: r.users.id,
      to: r.oauthAccessTokens.userId,
    }),
    oauthClients: r.many.oauthClients({ from: r.users.id, to: r.oauthClients.userId }),
    oauthConsents: r.many.oauthConsents({ from: r.users.id, to: r.oauthConsents.userId }),
    oauthRefreshTokens: r.many.oauthRefreshTokens({
      from: r.users.id,
      to: r.oauthRefreshTokens.userId,
    }),
    onboardingDrafts: r.many.onboardingDrafts({ from: r.users.id, to: r.onboardingDrafts.userId }),
    onboardingMissions: r.one.onboardingMissions({
      from: r.users.id,
      to: r.onboardingMissions.userId,
    }),
    ownedChapters: r.many.chapters({ from: r.users.id, to: r.chapters.ownerId }),
    ownedCourses: r.many.courses({ from: r.users.id, to: r.courses.userId }),
    ownedExamBlueprints: r.many.examBlueprints({ from: r.users.id, to: r.examBlueprints.ownerId }),
    ownedLessons: r.many.lessons({ from: r.users.id, to: r.lessons.ownerId }),
    ownedMediaAssets: r.many.mediaAssets({ from: r.users.id, to: r.mediaAssets.ownerId }),
    ownedSkills: r.many.skills({ from: r.users.id, to: r.skills.ownerId }),
    ownedSources: r.many.sources({ from: r.users.id, to: r.sources.ownerId }),
    pageChecks: r.many.pageChecks({ from: r.users.id, to: r.pageChecks.userId }),
    passkeys: r.many.passkeys({ from: r.users.id, to: r.passkeys.userId }),
    pastUsernames: r.many.pastUsernames({ from: r.users.id, to: r.pastUsernames.userId }),
    profile: r.one.profiles({ from: r.users.id, to: r.profiles.userId }),
    practiceLines: r.many.practiceLines({ from: r.users.id, to: r.practiceLines.userId }),
    practiceRuns: r.many.practiceRuns({ from: r.users.id, to: r.practiceRuns.userId }),
    profileAnswers: r.many.profileAnswers({ from: r.users.id, to: r.profileAnswers.userId }),
    profileLinks: r.many.profileLinks({ from: r.users.id, to: r.profileLinks.userId }),
    profileRoles: r.many.profileRoles({
      alias: "ownRole",
      from: r.users.id,
      to: r.profileRoles.userId,
    }),
    profileSkills: r.many.profileSkills({ from: r.users.id, to: r.profileSkills.userId }),
    progress: r.one.userProgress({ from: r.users.id, to: r.userProgress.userId }),
    projects: r.many.projects({ from: r.users.id, to: r.projects.userId }),
    pronunciationReviews: r.many.pronunciationReviews({
      from: r.users.id,
      to: r.pronunciationReviews.userId,
    }),
    proposedContentFixes: r.many.contentFixes({ from: r.users.id, to: r.contentFixes.proposerId }),
    questionActivity: r.many.tutorQuestionActivities({
      from: r.users.id,
      to: r.tutorQuestionActivities.userId,
    }),
    questionThreads: r.many.lessonQuestionThreads({
      from: r.users.id,
      to: r.lessonQuestionThreads.userId,
    }),
    reports: r.many.reports({ alias: "reportedPerson", from: r.users.id, to: r.reports.personId }),
    resolvedReports: r.many.reports({
      alias: "reportResolver",
      from: r.users.id,
      to: r.reports.resolvedById,
    }),
    savedLessons: r.many.savedLessons({ from: r.users.id, to: r.savedLessons.userId }),
    savedMindMaps: r.many.savedMindMaps({ from: r.users.id, to: r.savedMindMaps.userId }),
    schoolLogins: r.many.schoolLogins({ from: r.users.id, to: r.schoolLogins.userId }),
    sentReports: r.many.reports({ alias: "reporter", from: r.users.id, to: r.reports.reporterId }),
    sessions: r.many.sessions({ from: r.users.id, to: r.sessions.userId }),
    settledBrandClaims: r.many.brandClaimDisputes({
      from: r.users.id,
      to: r.brandClaimDisputes.settledById,
    }),
    sourceRedirects: r.many.sourceRedirects({ from: r.users.id, to: r.sourceRedirects.userId }),
    sourceUploads: r.many.sourceUploads({ from: r.users.id, to: r.sourceUploads.userId }),
    spokenTakes: r.many.spokenTakes({ from: r.users.id, to: r.spokenTakes.userId }),
    stepExampleLines: r.many.stepExampleLines({ from: r.users.id, to: r.stepExampleLines.userId }),
    studyReminder: r.one.studyReminders({ from: r.users.id, to: r.studyReminders.userId }),
    studySessions: r.many.studySessions({ from: r.users.id, to: r.studySessions.userId }),
    siteDomain: r.one.siteDomains({ from: r.users.id, to: r.siteDomains.userId }),
    subscriptions: r.many.subscriptions({ from: r.users.id, to: r.subscriptions.userId }),
    teachingChanges: r.many.teachingChanges({ from: r.users.id, to: r.teachingChanges.userId }),
    teamsOwnAnswers: r.many.teamsOwnAnswers({ from: r.users.id, to: r.teamsOwnAnswers.userId }),
    teamsOwnParts: r.many.teamsOwnParts({ from: r.users.id, to: r.teamsOwnParts.userId }),
    teamsSavedLessons: r.many.teamsSavedLessons({
      from: r.users.id,
      to: r.teamsSavedLessons.userId,
    }),
    skillTests: r.many.skillTests({ from: r.users.id, to: r.skillTests.userId }),
    testOuts: r.many.testOuts({ from: r.users.id, to: r.testOuts.userId }),
    usageRecords: r.many.usageRecords({ from: r.users.id, to: r.usageRecords.userId }),
    wordMeaningReviews: r.many.wordMeaningReviews({
      from: r.users.id,
      to: r.wordMeaningReviews.userId,
    }),
    workClaims: r.many.workClaims({ from: r.users.id, to: r.workClaims.userId }),
    writingAdmissions: r.many.writingAdmissions({
      from: r.users.id,
      to: r.writingAdmissions.userId,
    }),
  },
  wordMeaningReviews: {
    user: r.one.users({ from: r.wordMeaningReviews.userId, optional: false, to: r.users.id }),
  },
  wordPronunciations: {
    word: r.one.words({ from: r.wordPronunciations.wordId, optional: false, to: r.words.id }),
  },
  words: {
    lessonWords: r.many.lessonWords({ from: r.words.id, to: r.lessonWords.wordId }),
    librarySteps: r.many.steps({ from: r.words.id, to: r.steps.wordId }),
    organization: r.one.organizations({
      from: r.words.organizationId,
      optional: false,
      to: r.organizations.id,
    }),
    pronunciationReviews: r.many.pronunciationReviews({
      from: r.words.id,
      to: r.pronunciationReviews.wordId,
    }),
    pronunciations: r.many.wordPronunciations({
      from: r.words.id,
      to: r.wordPronunciations.wordId,
    }),
  },
  workAnswers: {
    work: r.one.works({
      from: [
        r.workAnswers.schoolId,
        r.workAnswers.assignmentId,
        r.workAnswers.workId,
        r.workAnswers.personId,
      ],
      optional: false,
      to: [r.works.schoolId, r.works.assignmentId, r.works.id, r.works.personId],
    }),
  },
  workClaims: { user: r.one.users({ from: r.workClaims.userId, optional: false, to: r.users.id }) },
  works: {
    answers: r.many.workAnswers({
      from: [r.works.schoolId, r.works.assignmentId, r.works.id, r.works.personId],
      to: [
        r.workAnswers.schoolId,
        r.workAnswers.assignmentId,
        r.workAnswers.workId,
        r.workAnswers.personId,
      ],
    }),
    assignment: r.one.assignments({
      from: [r.works.schoolId, r.works.classId, r.works.assignmentId],
      optional: false,
      to: [r.assignments.schoolId, r.assignments.classId, r.assignments.id],
    }),
    enrollment: r.one.enrollments({
      from: [r.works.schoolId, r.works.classId, r.works.enrollmentId, r.works.personId],
      optional: false,
      to: [r.enrollments.schoolId, r.enrollments.classId, r.enrollments.id, r.enrollments.personId],
    }),
  },
  writingAdmissions: {
    user: r.one.users({ from: r.writingAdmissions.userId, optional: false, to: r.users.id }),
  },
}));
