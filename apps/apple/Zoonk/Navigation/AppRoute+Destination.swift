import SwiftUI

extension AppRoute {
  @MainActor
  var destination: some View {
    ShellGate(requirement: requirement, title: gateTitle, description: gateDescription) {
      screen
    }
  }

  private var gateTitle: LocalizedStringResource {
    switch self {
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
      LocalizedStringResource("An extra mock exam", table: "Mock")
    case .speaking:
      LocalizedStringResource(
        "Speaking practice", table: "Voice")
    case .collection:
      CollectionCopy.title
    default:
      studyTab?.title ?? AppTab.plan.title
    }
  }

  private var gateDescription: LocalizedStringResource? {
    switch self {
    case .subject:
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
    case .mindMaps:
      LocalizedStringResource(
        "Each chapter's ideas on one map, to review how they connect.", table: "Navigation",
        comment: "What the mind maps page shows, under its title until it can open")
    case .exam:
      LocalizedStringResource(
        "Your exam's areas, how ready you are for each, and its mock exams.", table: "Exam",
        comment: "What the exam page shows, for a goal that isn't an exam")
    case .mockChooser:
      LocalizedStringResource(
        "Mock exam, timed like the real one", table: "Mock", comment: "What mocks are")
    case .mistakes:
      LocalizedStringResource(
        "The questions you got wrong, why, and practice until you get them right.",
        table: "Navigation",
        comment: "What the mistakes notebook shows, under its title until it can open")
    case .completedLessons:
      LocalizedStringResource(
        "The lessons you've finished, ready to do again anytime.", table: "Navigation",
        comment: "What the completed lessons page shows, under its title until it can open")
    case .savedLessons:
      LocalizedStringResource(
        "The lessons you save, ready to do again anytime.", table: "Navigation")
    case .speaking:
      LocalizedStringResource(
        "Calls in the language you're learning, at your level.", table: "Voice",
        comment: "What speaking practice is, without a goal")
    case .collection:
      LocalizedStringResource(
        "Glasses for your buddy and a medal for every challenge you win.", table: "Buddy",
        comment: "What the collection page shows, under its title until someone logs in")
    default:
      nil
    }
  }

  fileprivate static let planDescription = LocalizedStringResource(
    "What you'll study each day until your goal, and what it covers.", table: "Navigation",
    comment: "What the plan shows, under its title until it can open")

  @MainActor
  @ViewBuilder
  private var screen: some View {
    switch self {
    case .subject(let subjectKey):
      SubjectScreen(subjectKey: subjectKey)
    case .chapter(let chapterId):
      ChapterScreen(chapterId: chapterId)
    case .languageUnit(let chapterId):
      LanguageUnitScreen(chapterId: chapterId)
    case .mindMaps(let subjectKey):
      MindMapsScreen(subjectKey: subjectKey)
    case .exam(let speaking):
      ExamScreen(opensAtSpeaking: speaking)
    case .mockChooser:
      MockChooserScreen()
    case .mistakes:
      MistakesScreen()
    case .completedLessons:
      CompletedLessonsScreen()
    case .savedLessons:
      SavedLessonsScreen()
    case .speaking:
      SpeakingScreen()
    case .statistics(let section):
      StatisticsScreen(section: section)
    case .certificates:
      CertificatesTabScreen()
    case .certificate(let code):
      CertificateScreen(code: code)
    case .catalog:
      CatalogScreen()
    case .course(let courseId, let title):
      CourseView(course: CourseReference(id: courseId, title: title))
        .navigationTitle(title)
        .barTitleAfterHero(title)
        .catalogDestinations()
    case .session:
      SessionScreen()
    case .sessionSummary(let sessionId):
      SessionScreen(summarySessionID: sessionId)
    case .logbook:
      LogbookScreen()
    case .collection:
      CollectionScreen()
    case .lesson(
      let lessonId, let sessionId, let fromCatalog, let opening, let activated, let blockId):
      LessonPlayerScreen(
        lessonId: lessonId, sessionId: sessionId, fromCatalog: fromCatalog, opening: opening,
        activated: activated, blockId: blockId)
    case .questionBlock(let sessionId, let blockId):
      QuestionBlockScreen(sessionId: sessionId, blockId: blockId)
    case .mistakePractice(let scope):
      MistakePracticeScreen(scope: scope)
    case .pattern(let patternId, let inDay, let sessionId, let blockId):
      PatternScreen(patternId: patternId, inDay: inDay, sessionId: sessionId, blockId: blockId)
    case .testOut(let chapterId, let resultId):
      TestOutScreen(chapterId: chapterId, resultId: resultId)
    case .focusTest(let goalId, let startsTest):
      FocusTestScreen(goalId: goalId, startsTest: startsTest)
    case .placementTest(let goalId):
      PlacementTestScreen(goalId: goalId)
    case .levelTest(let goalId, let testOutFirst):
      LevelTestScreen(goalId: goalId, testOutFirst: testOutFirst)
    case .challenge(let planItemId, let sessionId, let blockId):
      ChallengeScreen(planItemId: planItemId, sessionId: sessionId, blockId: blockId)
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
      MindMapReader(goalId: goalId, source: .library(tab), start: start)
    case .mindMapReview(let review):
      MindMapReader(goalId: review.goalId, source: .review(review), start: nil)
    case .pronunciation(let goalId):
      PronunciationScreen(goalId: goalId)
    case .conversation(let conversationId):
      ConversationScreen(conversationId: conversationId)
    case .startGoal(let goal, let draftId):
      GoalStartScreen(goal: goal, draftID: draftId)
    case .goalSetup(let goalId):
      GoalSetupScreen(goalId: goalId)
    case .courseStart(let courseId, let chapterId):
      CourseStartScreen(courseId: courseId, chapterId: chapterId)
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
    case .today:
      TodayScreen()
    case .plan:
      ShellGate(
        requirement: .goal, title: title, description: AppRoute.planDescription,
        startsGoalHere: true
      ) {
        PlanScreen()
      }
    case .buddy:
      ShellGate(
        requirement: .account, title: title,
        description: LocalizedStringResource(
          "Your buddy answers your questions and adjusts your plan.", table: "Navigation",
          comment: "What the buddy is for, under its title until someone logs in")
      ) {
        BuddyScreen()
      }
    case .search:
      SearchScreen()
    case .mistakes, .savedLessons, .completedLessons, .certificates, .exam, .mockExam, .speaking,
      .mindMaps, .statistics, .stats, .collection:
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
      .fullScreenCover(item: router.task(at: depth + 1)) { next in
        PresentedTask(route: next, depth: depth + 1)
      }
      .sheet(item: router.sheet(presentedBy: depth + 1)) { sheet in
        AppSheetView(sheet: sheet)
      }
  }
}
