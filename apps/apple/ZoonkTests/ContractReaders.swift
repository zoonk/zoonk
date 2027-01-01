import Foundation
import HTTPTypes
import OpenAPIRuntime

@testable import Zoonk

/// Reads one operation's answer with the code the app reads it with, down to what its store and
/// screens hold.
typealias ContractReader = @Sendable (APIClientFactory) async throws -> Any

/// Every read the app makes, and each write whose answer has a list of values no read sends.
let contractReaders: [String: ContractReader] = [
  "exportCurrentUserData": {
    String(
      decoding: try await SettingsAPI(clients: $0).exportAccountData(token: "t"), as: UTF8.self)
  },
  "getCurrentUserAllowance": { try await SettingsAPI(clients: $0).getAllowance(token: "t") },
  "getCurrentUserLearningProfile": {
    try await SettingsAPI(clients: $0).getPreferences(token: "t")
  },
  "getCurrentUserMemory": { try await SettingsAPI(clients: $0).getMemory(token: "t") },
  "getCurrentUserProfileQuestions": {
    try await SettingsAPI(clients: $0).getProfileQuestions(token: "t")
  },
  "getHowYouLearn": { try await SettingsAPI(clients: $0).getSayings(token: "t") },
  "getStripeSubscriptionCancellation": {
    try await SettingsAPI(clients: $0).getWebPlus(token: "t")
  },
  "deleteMemoryFact": {
    try await SettingsAPI(clients: $0).deleteMemoryFact(token: "t", factId: "1")
  },
  "getCurrentUserStudyReminder": {
    try await StudyRemindersAPI(clients: $0).getReminder(token: "t")
  },
  "getCurrentUserSummary": { try await LearnerSummaryAPI(clients: $0).getSummary(token: "t") },
  "skipOnboardingMissions": {
    try await OnboardingMissionsAPI(clients: $0).skip(["goal"], token: "t") as Any
  },
  "setCurrentUserReadingScript": {
    try await LearnerSummaryAPI(clients: $0).setReadingScript(
      token: "t", language: "sr", script: .latn)
  },
  "updateOwnLevel": {
    try await LearnerSummaryAPI(clients: $0).setAudience(token: "t", goalID: "1", audience: "none")
  },
  "getCurrentUserBuddy": { try await BuddyAPI(clients: $0).status(timeZone: "UTC", token: "t") },
  "listCurrentUserMilestones": { try await BuddyAPI(clients: $0).collection(token: "t") },
  "listCurrentUserMilestoneWins": {
    try await BuddyAPI(clients: $0).wins(cursor: nil, token: "t")
  },
  "getBuddyConversationQuestionThread": {
    try await TutorAPI(clients: $0).thread(
      .plan(goalId: "1", conversationId: "1"), cursor: nil, token: "t")
  },
  "getChapterQuestionThread": {
    try await TutorAPI(clients: $0).thread(.chapter(chapterId: "1"), cursor: nil, token: "t")
  },
  "getMockQuestionThread": {
    try await TutorAPI(clients: $0).thread(.mock(blockId: "1"), cursor: nil, token: "t")
  },
  "getLessonQuestionThread": {
    try await TutorAPI(clients: $0).thread(
      .lesson(lessonId: "1", stepIds: ["1"], suggestions: []), cursor: nil, token: "t")
  },
  "getSubjectQuestionThread": {
    try await TutorAPI(clients: $0).thread(
      .subject(goalId: "1", subjectKey: "1", module: false), cursor: nil, token: "t")
  },
  "getLessonQuestion": { try await TutorAPI(clients: $0).question(id: "1", token: "t") },
  "createBuddyConversationQuestion": {
    try await TutorAPI(clients: $0).ask(
      .plan(goalId: "1", conversationId: "1"), question: "Why?", suggestion: nil, requestId: "1",
      token: "t")
  },
  "getPractice": { try await PracticeAPI(clients: $0).practice(token: "t", goalID: nil) },
  "getGoalStages": { try await StudyAPI(clients: $0).getStages(token: "t", goalID: "1") },
  "getGoalStage": {
    try await StudyAPI(clients: $0).getStage(token: "t", goalID: "1", id: 1) as Any
  },
  "getLearn": { try await StudyAPI(clients: $0).getLearn(token: "t", timeZone: "UTC") },
  "getCurrentUserWeeklyRecap": {
    try await StudyAPI(clients: $0).getWeeklyRecap(token: "t", goalID: "1", day: "2026-01-01")
  },
  "getLanguageToday": { try await StudyAPI(clients: $0).getLanguageToday(token: "t", goalID: "1") },
  "getStudyBlockStory": {
    try await StudyAPI(clients: $0).getBlockStory(
      token: "t", block: StudyBlockPlace(sessionID: "1", blockID: "1")) as Any
  },
  "prepareGoalNext": { try await StudyAPI(clients: $0).prepareNext(token: "t", goalID: "1") },
  "skipGoalStop": {
    try await StudyAPI(clients: $0).skipStop(
      token: "t", request: StopPlace(goalID: "1", stopKey: "1"), topic: false)
  },
  "startGoalStop": {
    try await StudyAPI(clients: $0).startStop(
      token: "t", request: StopPlace(goalID: "1", stopKey: "1"), afterWriting: true)
  },
  "createResearch": {
    try await StudyAPI(clients: $0).answerUploadRequest(token: "t", goalID: "1", sourceIDs: ["1"])
  },
  "startWriting": { try await StudyAPI(clients: $0).startWriting(token: "t", blockID: "1") },
  "getGoalNext": { try await OnboardingAPI(clients: $0).goalNext(goalID: "1", token: "t") as Any },
  "getGoalPlan": { try await PlanAPI(clients: $0).plan(token: "t", goalId: "1") },
  "getGoalMap": { try await PlanAPI(clients: $0).planEnd(token: "t", goalId: "1") },
  "getGoalProgress": { try await PlanAPI(clients: $0).standing(token: "t", goalId: "1") },
  "getGoalSyllabus": { try await PlanAPI(clients: $0).syllabus(token: "t", goalId: "1") },
  "getLanguageProgress": {
    try await PlanAPI(clients: $0).languageStanding(token: "t", goalId: "1")
  },
  "getSkillOutline": {
    try await PlanAPI(clients: $0).outline(token: "t", goalId: "1", skillId: "1")
  },
  "createSkillOutlineGeneration": {
    try await PlanAPI(clients: $0).createOutline(token: "t", goalId: "1", skillId: "1")
  },
  "createPlanBasesAdvice": { try await PlanAPI(clients: $0).basesAdvice(token: "t", goalId: "1") },
  "createPlanExamChoice": {
    try await PlanAPI(clients: $0).chooseExamOption(
      token: "t", goalId: "1", group: "1", subjects: ["1"])
  },
  "decideTeachingChange": {
    try await TutorAPI(clients: $0).decideTeachingChange(id: "1", status: .applied, token: "t")
  },
  "continueGoalAtNextLevel": {
    try await PlanAPI(clients: $0).continueAtNextLevel(token: "t", goalId: "1")
  },
  "getGoalChapter": {
    try await GoalContentAPI(clients: $0).chapter(token: "t", goalId: "1", chapterId: "1")
  },
  "getLanguageUnit": {
    try await GoalContentAPI(clients: $0).unit(token: "t", goalId: "1", chapterId: "1")
  },
  "createAreaPractice": {
    try await GoalContentAPI(clients: $0).practice(token: "t", goalId: "1", areaId: "1")
  },
  "createGoals": {
    try OnboardingStore.CreatedGoals(
      await OnboardingAPI(clients: $0).createGoals(.init(goals: []), token: "t"))
  },
  "createGoalGeneration": {
    try await OnboardingAPI(clients: $0).writeGoal(goalID: "1", token: "t")
  },
  "getGeneration": { try await $0.generationStatus(id: "1", token: "t") },
  "createUploadToken": {
    try await OnboardingAPI(clients: $0).presign(pathname: "1", sketch: nil, token: "t")
  },
  "getOnboarding": { try await OnboardingAPI(clients: $0).onboarding(goalID: "1", token: "t") },
  "getOnboardingResume": { try await OnboardingAPI(clients: $0).resume(token: "t") },
  "getStartMaterial": { try await OnboardingAPI(clients: $0).startMaterial(token: "t") },
  "getSource": { try await OnboardingAPI(clients: $0).readStatus(sourceID: "1", token: "t") },
  "getGoalUnderstanding": {
    try await OnboardingAPI(clients: $0).understanding(id: "1", token: "t")
  },
  "getGoalPlacement": { try await OnboardingAPI(clients: $0).placement(goalID: "1", token: "t") },
  "getLanguageLevelTest": {
    try await OnboardingAPI(clients: $0).languageTest(goalID: "1", attemptID: "1", token: "t")
  },
  "createLanguageLevelTestGeneration": {
    try await OnboardingAPI(clients: $0).prepareLevelTest(goalID: "1", token: "t") as Any
  },
  "finishLanguageLevelTest": {
    try await OnboardingAPI(clients: $0).finishLanguageTest(goalID: "1", attemptID: "1", token: "t")
  },
  "completeGoalPlacement": {
    try await OnboardingAPI(clients: $0).finishPlacementTest(
      goalID: "1", attemptID: "1", stoppedAt: nil, token: "t")
  },
  "askMaterialQuestion": {
    try await OnboardingAPI(clients: $0).askMaterial(question: "Why?", sourceIDs: ["1"], token: "t")
  },
  "getPlanLink": { try await OnboardingAPI(clients: $0).planLink(id: "1", token: "t") },
  "createGoalFromPlanLink": {
    try await OnboardingAPI(clients: $0).startFromPlanLink(id: "1", title: nil, token: "t")
  },
  "getLibraryLesson": { try await LessonPlayerAPI(clients: $0).getLesson(id: "1", token: "t") },
  "getLibraryLessonReadiness": {
    try await LessonPlayerAPI(clients: $0).getReadiness(id: "1", token: "t")
  },
  "createLibraryLessonCompletion": {
    try await LessonPlayerAPI(clients: $0).completeLesson(
      id: "1", runId: "1", skippedWritingStepIds: [], token: "t")
  },
  "createLibraryLessonGeneration": {
    try await LessonPlayerAPI(clients: $0).writeLesson(id: "1", token: "t")
  },
  "updateLibraryLessonClock": {
    try await LessonPlayerAPI(clients: $0).updateClock(
      id: "1", input: .init(clockId: "1", runId: "1", sequence: 1, state: .running), token: "t")
  },
  "updateLibraryLessonPlace": {
    let place = try JSONDecoder().decode(
      LessonPlace.self,
      from: Data(
        #"{"atMap":false,"examples":[],"guesses":[],"missing":[],"samples":[],"stepId":"1"}"#.utf8))
    return try await LessonPlayerAPI(clients: $0).updatePlace(
      id: "1", input: .init(place: place, runId: "1"), token: "t")
  },
  "createStepCheck": {
    try await LessonPlayerAPI(clients: $0).checkStep(
      stepId: "1", answer: .unsupported, attemptId: "1", durationMs: 1, runId: "1",
      usedHelp: false, token: "t")
  },
  "createStepHint": {
    try await LessonPlayerAPI(clients: $0).hint(
      stepId: "1", request: CodeHintRequest(previousHint: nil, work: .object([:])), token: "t")
  },
  "getExplanation": { clients in
    var explained = try await explanation(clients)
    // The player gets the drawing itself, or none.
    if explained?.lesson?.drawing?.value1.wrappedValue == nil { explained?.lesson?.drawing = nil }
    return explained as Any
  },
  "listReadyLessons": {
    try await ReadyLessonsAPI(clients: $0).page(ReadyLessonsQuery(), cursor: nil, token: "t")
  },
  "listCurrentUserCompletedLessons": {
    try await CompletedLessonsAPI(clients: $0).list(
      token: "t", query: CompletedLessonsQuery(goalId: nil), cursor: nil, limit: 1)
  },
  "getBaseMap": { clients in
    let folder = FileManager.default.temporaryDirectory.appending(path: UUID().uuidString)
    return try await BaseMapAPI(clients: clients, directory: folder).getBaseMap(id: "world")
  },
  "getStudyBlock": {
    try await PracticeAPI(clients: $0).studyBlock(token: "t", sessionId: "1", blockId: "1")
  },
  "getCheckpoint": { try await PracticeAPI(clients: $0).checkpoint(token: "t", blockId: "1") },
  "getChallenge": { try await PracticeAPI(clients: $0).challenge(token: "t", planItemId: "1") },
  "createChallengeGeneration": {
    // In a list, since the sweep reads a bare string as the learner's exported file.
    [try await PracticeAPI(clients: $0).writeChallenge(token: "t", planItemId: "1") as Any]
  },
  "getCurrentUserMistakePractice": {
    try await PracticeAPI(clients: $0).mistakePractice(token: "t", goalId: "1", scope: .notebook)
  },
  "listCurrentUserMistakes": {
    try await PracticeAPI(clients: $0).mistakes(
      token: "t", goalId: "1", status: .open, cursor: nil)
  },
  "createMistakePracticeCompletion": {
    let done = try await PracticeAPI(clients: $0).finishMistakePractice(
      token: "t", run: MistakeRun(roundId: "1", answerIds: [], scope: .notebook, goalId: "1"))
    return [
      CompletionStory(done.story) as Any,
      done.onboardingMissions.flatMap { OnboardingMissions($0.value1) } as Any,
    ]
  },
  "createStudyBlockCompletion": {
    let done = try await PracticeAPI(clients: $0).finishStudyBlock(
      token: "t", sessionId: "1", blockId: "1")
    return [try PracticeJSON.recode(done, as: BlockMoment.self), done.checkpoint as Any]
  },
  "getTestOut": {
    try await PracticeAPI(clients: $0).testOut(token: "t", goalId: "1", testOutId: "1")
  },
  "startTestOut": {
    try await PracticeAPI(clients: $0).startTestOut(token: "t", goalId: "1", scope: .chapter("1"))
  },
  "getExam": { try await ExamAPI(clients: $0).exam(token: "t", goalId: "1") as Any },
  "listMocks": { try await ExamAPI(clients: $0).mockOptions(token: "t", goalId: "1") as Any },
  "getMock": { try await ExamAPI(clients: $0).mock(token: "t", blockId: "1") as Any },
  "getMockWriting": {
    try await ExamAPI(clients: $0).mockWriting(token: "t", goalId: "1", planned: true)
  },
  "startAnytimeMock": {
    try await ExamAPI(clients: $0).startMock(token: "t", goalId: "1", shape: MockShape(kind: .full))
  },
  "finishMock": { try await ExamAPI(clients: $0).finish(token: "t", blockId: "1") as Any },
  "gradeMockEssays": { try await ExamAPI(clients: $0).gradeEssays(token: "t", blockId: "1") },
  "adaptPlanFromMock": {
    try await ExamAPI(clients: $0).skipKnownLessons(token: "t", blockId: "1")
  },
  "getEssay": { try await ExamAPI(clients: $0).essay(token: "t", blockId: "1") as Any },
  "getWritingAttempt": {
    try await ExamAPI(clients: $0).writingAttempt(token: "t", attemptId: "1") as Any
  },
  "submitEssay": {
    try await ExamAPI(clients: $0).submitEssay(
      token: "t", blockId: "1", admissionId: "1", text: "Text", durationMs: 1)
  },
  "getSpeakingPaper": {
    try await VoiceAPI(clients: $0).speakingPaper(goalId: "1", token: "t") as Any
  },
  "createSpokenAnswer": {
    try await VoiceAPI(clients: $0).answerSpokenStep(
      stepId: "1", studySessionId: nil, recording: VoiceRecording(audio: Data(), durationMs: 1),
      token: "t")
  },
  "answerPronunciationReview": {
    try await VoiceAPI(clients: $0).answerPronunciation(
      reviewId: "1", goalId: "1", roundId: "1",
      recording: VoiceRecording(audio: Data(), durationMs: 1), token: "t")
  },
  "completePronunciationRound": {
    let done = try await VoiceAPI(clients: $0).completePronunciationRound(
      roundId: "1", goalId: "1", token: "t")
    return DayResult(done) as Any
  },
  "disputeSpokenTake": {
    try await VoiceAPI(clients: $0).disputeSpokenTake(takeId: "1", token: "t")
  },
  "shareSpokenTakeRecording": {
    try await VoiceAPI(clients: $0).shareSpokenTakeRecording(
      takeId: "1", audio: Data(), token: "t")
  },
  "startLanguageConversation": {
    try await LiveCallAPI(clients: $0).start(
      .LanguageConversationStartInputCheckpoint(.init(blockId: "1", kind: .checkpoint)), token: "t")
  },
  "getCallPage": {
    try await LiveCallAPI(clients: $0).page(.checkpoint(blockId: "1"), token: "t")
  },
  "getLanguageCheckpointCall": {
    try await LiveCallAPI(clients: $0).checkpointCall(blockId: "1", token: "t")
  },
  "getLanguageConversation": {
    try await LiveCallAPI(clients: $0).conversation(id: "1", token: "t")
  },
  "listUnitCalls": { try await LiveCallAPI(clients: $0).unitCalls(goalId: "1", token: "t") },
  "connectConversationCall": {
    try await LiveCallAPI(clients: $0).connect(conversationId: "1", token: "t")
  },
  "answerConversationCall": {
    try await LiveCallAPI(clients: $0).redeemSdp(
      conversationId: "1", connectionId: "1", offer: "offer", turns: [], token: "t"
    ).makeWire()
  },
  "completeLanguageConversation": {
    let done = try await LiveCallAPI(clients: $0).complete(
      conversationId: "1", input: .init(connectionId: "1", spokenSeconds: 1, turns: []), token: "t")
    guard case .completed(let call) = done else { return done }
    return DayResult(call) as Any
  },
  "listGoalMindMaps": { try await MindMapsAPI(clients: $0).list(token: "t", goalId: "1") },
  "getChapterMindMap": {
    try await MindMapsAPI(clients: $0).map(token: "t", goalId: "1", chapterId: "1")
  },
  "getChapterMindMapStatus": {
    try await MindMapsAPI(clients: $0).status(token: "t", goalId: "1", chapterId: "1")
  },
  "listChapterLessonMaps": {
    try await MindMapsAPI(clients: $0).lessonMaps(token: "t", goalId: "1", chapterId: "1")
  },
  "createChapterMindMapGeneration": {
    try await MindMapsAPI(clients: $0).create(token: "t", goalId: "1", chapterId: "1")
  },
  "createGoalMindMapGenerations": {
    try await MindMapsAPI(clients: $0).createAll(token: "t", goalId: "1") as Any
  },
  "saveMindMap": {
    try await MindMapsAPI(clients: $0).save(
      token: "t", goalId: "1", key: MindMapKey(kind: .chapter, targetId: "1"), saved: true)
  },
  "getLibraryMindMap": {
    try await OwnMindMapsAPI(clients: $0).publicMap(token: "t", slug: "1")
  },
  "getOwnMindMap": { try await OwnMindMapsAPI(clients: $0).map(token: "t", id: "1") },
  "getSharedMindMap": { try await OwnMindMapsAPI(clients: $0).sharedMap(code: "1") },
  "listOwnMindMaps": { try await OwnMindMapsAPI(clients: $0).list(token: "t") },
  "listBrands": {
    try await BrandsAPI(clients: $0).list(language: "en", query: nil, cursor: nil, limit: 1)
  },
  "getBrand": { try await BrandsAPI(clients: $0).profile(slug: "1", language: "en") },
  "getBrandProduct": {
    try await BrandsAPI(clients: $0).product(slug: "1", brandSlug: "1", language: "en")
  },
  "getBrandCourse": {
    try await BrandsAPI(clients: $0).course(slug: "1", brandSlug: "1", language: "en")
  },
  "listBrandOpenings": { try await BrandsAPI(clients: $0).jobs(slug: "1") },
  "getBrandOpening": {
    try await BrandsAPI(clients: $0).job(slug: "1", brandSlug: "1", language: "en")
  },
  "listFollowedBrands": { try await BrandsAPI(clients: $0).followed(token: "t", language: "en") },
  "getFollowedBrandNews": {
    try await BrandsAPI(clients: $0).news(token: "t", language: "en") as Any
  },
  "importPageCv": {
    [try await PeopleAPI(clients: $0).importCV(path: "file.pdf", token: "t").get()]
  },
  "listSkillTests": { try await $0.skillTestOptions(.course("1"), token: "t") },
  "getSkillTest": { try await $0.skillTest("1", token: "t") },
  "getOwnPage": { try await PeopleAPI(clients: $0).page(token: "t") },
  "getOwnDomain": { try await PeopleAPI(clients: $0).domain(token: "t") },
  "listInterestSuggestions": { try await PeopleAPI(clients: $0).interests(token: "t") },
  "listFollowedPeople": { try await PeopleAPI(clients: $0).following(token: "t") },
  "getPerson": { try await PeopleAPI(clients: $0).person("name", token: "t") },
  "getPersonProject": { try await PeopleAPI(clients: $0).project("name", id: "1", token: "t") },
  "getPersonSkill": { try await PeopleAPI(clients: $0).skill("name", id: "1", token: "t") },
  "getBrandFollow": { try await BrandsAPI(clients: $0).follow(token: "t", target: .brand("1")) },
  "listSharedCompanies": { try await BrandsAPI(clients: $0).sharing(token: "t") },
  "getBrandRequest": { try await BrandRequestsAPI(clients: $0).read(id: "1", token: "t") },
  "createBrandRequest": {
    try await BrandRequestsAPI(clients: $0).send(
      "Words", files: [], to: "1", replacing: nil, token: "t")
  },
  "createBrandRequestGeneration": {
    try await BrandRequestsAPI(clients: $0).readAgain(id: "1", token: "t")
  },
  "listCourses": {
    try await CourseCatalogAPI(clients: $0).listCourses(
      query: CourseCatalogQuery(language: "en"))
  },
  "listCourseCategoryCounts": {
    try await CourseCatalogAPI(clients: $0).countCourses(language: "en")
  },
  "getCourse": { try await CourseCatalogAPI(clients: $0).getCourse(id: "1") },
  "listCourseChapters": {
    try await CourseCatalogAPI(clients: $0).listCourseChapters(courseID: "1")
  },
  "getChapter": {
    try await CourseCatalogAPI(clients: $0).getChapter(.init(chapterID: "1", courseID: "1"))
  },
  "listChapterLessons": {
    try await CourseCatalogAPI(clients: $0).listChapterLessons(
      .init(chapterID: "1", courseID: "1"))
  },
  "getCatalogLesson": {
    try await CourseCatalogAPI(clients: $0).getLesson(.init(courseID: "1", lessonID: "1"))
  },
  "listCertificates": { try await CertificatesAPI(clients: $0).list(token: "t") },
  "getCurrentUserLevel": { try await ProgressAPI(clients: $0).getLevel(token: "t") as Any },
  "getCurrentUserScorePatterns": {
    try await ProgressAPI(clients: $0).getScorePatterns(token: "t") as Any
  },
]

@MainActor
private func explanation(_ clients: APIClientFactory) async throws -> Explanation? {
  let cache = AppCache(session: .preview(account: .planTestAccount))
  let resource = ExplainStore(clients: clients, cache: cache).explanation(goalID: "1")
  await resource.load()
  if case .failed(let error) = resource.state { throw error }
  return resource.value
}

/// Answers every request with one JSON.
struct ContractServer: ClientTransport {
  let json: Data
  let status: Int

  func send(
    _ request: HTTPRequest, body: HTTPBody?, baseURL: URL, operationID: String
  ) async throws -> (HTTPResponse, HTTPBody?) {
    (
      HTTPResponse(
        status: .init(code: status),
        headerFields: [.contentType: "application/json", .location: "/generations/1"]),
      HTTPBody(json)
    )
  }
}
