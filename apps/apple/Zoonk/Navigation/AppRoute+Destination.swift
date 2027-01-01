import SwiftUI

extension AppRoute {
  @MainActor
  var destination: some View {
    ShellGate(
      requirement: requirement, title: gateTitle, description: gateDescription,
      isTask: presentation == .task
    ) {
      screen
    }
    .failureScreen(failureScreen)
  }

  /// None where main's gate is a task's whole screen (`AuthGateScreen`).
  private var gateTitle: LocalizedStringResource? {
    switch self {
    case .stages, .subject:
      StagesScreen.title
    case .mindMap:
      AppTab.mindMaps.title
    case .goalSetup:
      LocalizedStringResource("Your plan", table: "Onboarding", comment: "Title of a new plan")
    case .focusTest:
      FocusTestCopy.name
    case .placementTest:
      LocalizedStringResource("Test what you know", table: "Onboarding")
    case .levelTest:
      LocalizedStringResource("Language level test", table: "Onboarding")
    case .chapter:
      LocalizedStringResource(
        "Chapter", table: "Navigation",
        comment: "Title shown instead of a chapter of the plan until it can open")
    case .languageUnit:
      LocalizedStringResource(
        "Unit", table: "Navigation",
        comment: "Title shown instead of a unit of a language plan until it can open")
    case .exam:
      LocalizedStringResource("Your exam", table: "Exam", comment: "Exam page title")
    case .mockChooser:
      LocalizedStringResource(
        "Take a mock exam", table: "Mock",
        comment: "Title shown instead of the page that starts a mock exam until it can open")
    case .lessons:
      AppTab.lessons.title
    case .speaking, .speakingExam, .speakingCalls:
      AppTab.speaking.title
    case .collection:
      CollectionCopy.title
    case .ownPage, .ownProject:
      LocalizedStringResource("Your page", table: "People")
    case .ownDomain:
      LocalizedStringResource("Your address", table: "People")
    default:
      studyTab?.title
    }
  }

  private var gateDescription: LocalizedStringResource? {
    switch self {
    case .stages, .subject:
      Self.planDescription
    case .chapter:
      LocalizedStringResource(
        "A chapter of your plan, with its lessons and how far you are.", table: "Navigation",
        comment: "What a chapter page shows, under its title until it can open")
    case .languageUnit:
      LocalizedStringResource(
        "A unit of your language plan, with its lessons and how far you are.",
        table: "Navigation",
        comment: "What a language unit page shows, under its title until it can open")
    case .goalSetup:
      LocalizedStringResource(
        "Your lessons in order, a few at a time.", table: "Navigation",
        comment: "What a new goal's setup makes, under its title until it can open")
    case .focusTest:
      LocalizedStringResource(
        "Quick questions that find where your study time should go", table: "Navigation",
        comment: "What the Focus test is, under its title until it can open")
    case .placementTest:
      LocalizedStringResource(
        "Skip lessons you already know", table: "Navigation",
        comment: "What a placement test is for, under its title until it can open")
    case .levelTest:
      LocalizedStringResource(
        "Find your level and skip what you know", table: "Navigation",
        comment: "What a language level test is for, under its title until it can open")
    case .mindMaps, .mindMap:
      LocalizedStringResource(
        "Mind maps of any topic or your own notes, and of each chapter you study.",
        table: "Navigation",
        comment: "What the mind maps page shows, under its title until it can open")
    case .exam:
      LocalizedStringResource(
        "Your exam’s areas, how ready you are for each, and its mock exams.", table: "Exam",
        comment: "What the exam page shows, for a goal that isn't an exam")
    case .mockChooser:
      LocalizedStringResource(
        "Mock exam, timed like the real one", table: "Mock", comment: "What mocks are")
    case .mistakes:
      LocalizedStringResource(
        "The questions you got wrong, why, and practice until you get them right.",
        table: "Navigation",
        comment: "What the mistakes notebook shows, under its title until it can open")
    case .lessons:
      LocalizedStringResource(
        "The lessons you finish and save, ready to do again anytime.", table: "Navigation",
        comment: "What Your lessons shows, under its title until it can open")
    case .speaking, .speakingExam, .speakingCalls:
      LocalizedStringResource(
        "Calls in the language you’re learning, at your level.", table: "Voice",
        comment: "What speaking practice is, without a goal")
    case .collection:
      LocalizedStringResource(
        "Glasses for your buddy and a medal each time you beat the Trickster.", table: "Buddy",
        comment: "What the collection page shows, under its title until someone logs in")
    case .ownPage, .ownProject:
      LocalizedStringResource(
        "Your work, your skills and what you like, to show whoever you choose.", table: "People",
        comment: "Under “Your page”, to somebody who has no account to keep one yet.")
    case .ownDomain:
      LocalizedStringResource(
        "Open your page at a web address that’s yours.", table: "People",
        comment: "Under “Your address”, to somebody who isn't logged in.")
    default:
      nil
    }
  }

  fileprivate static let planDescription = LocalizedStringResource(
    "What you’ll study until your goal, and what it covers.", table: "Navigation",
    comment: "What the plan shows, under its title until it can open")

  @MainActor
  @ViewBuilder
  private var screen: some View {
    switch self {
    case .stages(let chapters):
      StagesScreen(chapters: chapters)
    case .subject(let subjectKey):
      SubjectScreen(subjectKey: subjectKey)
        .detailLayout()
    case .chapter(let chapterId):
      ChapterScreen(chapterId: chapterId)
        .detailLayout()
    case .languageUnit(let chapterId):
      LanguageUnitScreen(chapterId: chapterId)
        .detailLayout()
    case .mindMaps(let subjectKey):
      MindMapsScreen(subjectKey: subjectKey)
        .detailLayout()
    case .exam(let speaking):
      ExamScreen(opensAtSpeaking: speaking)
        .detailLayout()
    case .mockChooser:
      MockChooserScreen()
    case .mistakes:
      MistakesScreen()
        .detailLayout()
    case .lessons(let saved):
      LessonsScreen(opensOnSaved: saved)
        .detailLayout()
    case .speaking:
      SpeakingScreen()
    case .speakingExam:
      SpeakingExamScreen()
    case .speakingCalls:
      SpeakingCallsScreen()
    case .statistics(let section):
      StatisticsScreen(section: section)
    case .skillTest(let route): SkillTestScreen(route: route)
    case .ownPage(let tab, let step, let skill): OwnPageScreen(tab: tab, step: step, skill: skill)
    case .ownProject(let id): OwnProjectScreen(id: id)
    case .person(let name, let tab): PersonScreen(name: name, tab: tab)
    case .personProject(let item): PersonProjectScreen(item: item)
    case .personSkill(let item): PersonSkillScreen(item: item)
    case .ownDomain: PersonDomainScreen()
    case .brands:
      BrandsScreen()
    case .brand(let slug, let tab, let topic):
      BrandScreen(slug: slug, tab: tab, topic: topic)
    case .product(let slug, let brandSlug, let tab):
      ProductScreen(slug: slug, brandSlug: brandSlug, tab: tab)
    case .companyCourse(let slug, let brandSlug):
      CompanyCourseScreen(slug: slug, brandSlug: brandSlug)
    case .job(let slug, let brandSlug):
      JobScreen(slug: slug, brandSlug: brandSlug)
    case .catalog:
      CatalogScreen()
    case .search:
      SearchScreen()
    case .course(let courseId, let title):
      CourseView(course: CourseReference(id: courseId, title: title))
        .navigationTitle(title)
        .barTitleAfterHero(title)
        .catalogDestinations()
    case .session:
      SessionScreen()
    case .collection:
      CollectionScreen()
        .detailLayout()
    case .lesson(
      let lessonId, let sessionId, let fromCatalog, let activated, let blockId, let stop,
      let firstAnswer, let tried, let goalId):
      LessonPlayerScreen(
        lessonId: lessonId, sessionId: sessionId, fromCatalog: fromCatalog,
        activated: activated, blockId: blockId, stop: stop, firstAnswer: firstAnswer,
        tried: tried, goalId: goalId)
    case .questionBlock(let sessionId, let blockId):
      QuestionBlockScreen(sessionId: sessionId, blockId: blockId)
    case .mistakePractice(let scope):
      MistakePracticeScreen(scope: scope)
    case .testOut(let opening):
      TestOutScreen(opening: opening)
    case .focusTest(let goalId, let startsTest):
      FocusTestScreen(goalId: goalId, startsTest: startsTest)
    case .placementTest(let goalId):
      PlacementTestScreen(goalId: goalId)
    case .levelTest(let goalId, let testOutFirst):
      LevelTestScreen(goalId: goalId, testOutFirst: testOutFirst)
    case .challenge(let planItemId, let sessionId):
      ChallengeScreen(planItemId: planItemId, sessionId: sessionId)
    case .checkpoint(let blockId, let sessionId):
      CheckpointScreen(blockId: blockId, sessionId: sessionId)
    case .essay(let blockId, let start):
      EssayScreen(blockId: blockId, start: start)
    case .writingAnswer(let attemptId):
      WritingAnswerScreen(attemptId: attemptId)
    case .mock(let blockId, let sessionId):
      MockScreen(blockId: blockId, sessionId: sessionId)
    case .mindMap(let goalId, let chapterId):
      MindMapScreen(goalId: goalId, chapterId: chapterId)
    case .mindMapStudy(let goalId, let tab, let start):
      MindMapReader(goalId: goalId, tab: tab, start: start)
    case .ownMindMap(let id):
      OwnMindMapScreen(id: id)
        .detailLayout()
    case .publicMindMap(let slug):
      LinkedMindMapScreen(link: .page(slug: slug))
    case .sharedMindMap(let code):
      LinkedMindMapScreen(link: .shared(code: code))
    case .pronunciation(let goalId):
      PronunciationScreen(goalId: goalId)
    case .call(let source):
      ConversationScreen(preview: source)
    case .conversation(let conversationId):
      ConversationScreen(conversationId: conversationId)
    case .startGoal(let goal, let draftId):
      GoalStartScreen(goal: goal, draftID: draftId)
    case .goalSetup(let goalId, let tailor):
      GoalSetupScreen(goalId: goalId, tailor: tailor)
    case .missionDone(let moments):
      MissionDoneScreen(moments: moments)
    case .companyLesson(let place):
      CompanyLessonScreen(place: place)
    case .courseStart(let courseId, let chapterId, let job):
      CourseStartScreen(courseId: courseId, chapterId: chapterId, job: job)
    case .explain(let goalId):
      ExplainScreen(goalId: goalId)
    case .planLink(let planId):
      PlanLinkScreen(planId: planId)
    }
  }
}

extension AppTab {
  @MainActor
  @ViewBuilder
  var root: some View {
    switch self {
    case .learn:
      LearnScreen()
    case .practice:
      PracticeScreen()
    case .buddy:
      ShellGate(
        requirement: .account,
        title: LocalizedStringResource(
          "Your buddy", table: "Buddy", comment: "Title of the Buddy tab"),
        description: LocalizedStringResource(
          "Your buddy answers your questions and adjusts your plan.", table: "Navigation",
          comment: "What the buddy is for, under its title until someone logs in")
      ) {
        BuddyScreen()
      }
    case .search:
      SearchScreen()
    case .mistakes, .lessons, .exam, .mockExam, .speaking, .mindMaps, .brands, .statistics, .stats:
      studyRoute?.destination
    }
  }
}

struct PresentedTask: View {
  @Environment(AppRouter.self) private var router

  let route: AppRoute
  let depth: Int

  var body: some View {
    let isHidden = router.isHidden(taskAt: depth)

    route.destination
      .environment(\.isTaskScreen, true)
      .zoonkStyles()
      .landsActsOnInput()
      .opacity(isHidden ? 0 : 1)
      .accessibilityHidden(isHidden)
      .presentationBackground(isHidden ? AnyShapeStyle(.clear) : AnyShapeStyle(.background))
      .environment(\.isCoveredByTask, router.tasks.count > depth + 1)
      .presentsCover(item: router.task(at: depth + 1)) { next in
        PresentedTask(route: next, depth: depth + 1)
      }
      .presentsSheet(item: router.sheet(presentedBy: depth + 1)) { sheet in
        AppSheetView(sheet: sheet)
      }
  }
}
