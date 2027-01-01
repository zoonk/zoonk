import Foundation
import SwiftUI
import XCTest

@testable import Zoonk

final class AppNavigationTests: XCTestCase {
  func testIncompleteLessonOpeningsNeverBecomeStandaloneStarts() {
    for query in ["block=", "goal=g", "stop=lesson:l1"] {
      XCTAssertNil(AppLink(url: URL(string: "https://www.zoonk.com/learn/l1?" + query)!))
    }
  }

  /// Main's link to a stop's lesson opens the lesson, whose stop starts with its run.
  func testALessonLinkedAsAStopOpensWithItsStop() {
    XCTAssertEqual(
      AppLink(url: URL(string: "https://www.zoonk.com/learn/l1?goal=g&stop=lesson:l1")!),
      .route(
        .lesson(
          lessonId: "l1", stop: StopPlace(goalID: "g", stopKey: "lesson:l1"))))
  }

  func testLinksToMainPagesOpenTheirRoutes() throws {
    let goal = CallFixtures.goalID
    let scenario = "11111111-1111-4111-8111-111111111111"
    let links: [(String, AppLink)] = [
      (
        "https://www.zoonk.com/call?kind=practice&chapterId=\(scenario)&goalId=\(goal)",
        .route(.call(.practice(chapterId: scenario, goalId: goal)))
      ),
      (
        "https://www.zoonk.com/call?kind=personal&goalId=\(goal)&scenarioId=\(scenario)",
        .route(.call(.personal(goalId: goal, scenarioId: scenario)))
      ),
      ("https://www.zoonk.com/today", .tab(.learn)),
      ("https://www.zoonk.com/pt/plan", .route(.stages())),
      ("https://www.zoonk.com/plan?focus=chapters", .route(.stages(chapters: true))),
      ("https://www.zoonk.com/learn", .tab(.learn)),
      ("https://www.zoonk.com/de/learn?stage=18", .stage(18)),
      ("https://www.zoonk.com/practice", .tab(.practice)),
      ("https://www.zoonk.com/pt/buddy/earlier-questions?cursor=old", .tab(.buddy)),
      ("https://www.zoonk.com/buddy", .tab(.buddy)),
      ("https://www.zoonk.com/pt/mind-maps/study?view=lessons", .route(.mindMaps())),
      ("https://www.zoonk.com/buddy?ask=Why%20orbits%3F", .buddy(.new(ask: "Why orbits?"))),
      ("https://www.zoonk.com/buddy/new", .buddy(.new(ask: nil))),
      (
        "https://www.zoonk.com/pt/buddy/new?ask=Can%20I%20skip%20Saturday%3F",
        .buddy(.new(ask: "Can I skip Saturday?"))
      ),
      (
        "https://www.zoonk.com/pt/buddy/0b9a6f3e-5d1c-4f7a-9a51-2f6c3d8e7b10",
        .buddy(.conversation(id: "0b9a6f3e-5d1c-4f7a-9a51-2f6c3d8e7b10"))
      ),
      ("https://zoonk.com/@Lia", .route(.person("lia"))),
      ("https://www.zoonk.com/pt/@ana_s/skills", .route(.person("ana_s", tab: .skills))),
      ("https://zoonk.com/@ana/projects/p", .route(.personProject(.init(name: "ana", id: "p")))),
      ("https://zoonk.com/@ana/skills/s", .route(.personSkill(.init(name: "ana", id: "s")))),
      ("https://zoonk.com/page/projects/p", .route(.ownProject("p"))),
      ("https://zoonk.com/page/skills/s", .route(.ownPage(tab: .skills, skill: "s"))),
      ("https://zoonk.com/page?do=work", .route(.ownPage(step: .work))),
      ("https://zoonk.com/b/zoonk", .route(.brand(slug: "zoonk"))),
      (
        "https://zoonk.com/pt/b/zoonk/lessons/call",
        .route(.companyLesson(CompanyLessonPlace(brandSlug: "zoonk", courseSlug: "call")))
      ),
      (
        "https://zoonk.com/b/zoonk/lessons/call/2",
        .route(.companyLesson(CompanyLessonPlace(brandSlug: "zoonk", courseSlug: "call", place: 2)))
      ),
      (
        "https://zoonk.com/b/zoonk/courses/call",
        .route(.companyCourse(slug: "call", brandSlug: "zoonk"))
      ),
      ("https://zoonk.com/b/zoonk/topics/start-2", .route(.brand(slug: "zoonk", topic: "start-2"))),
      ("https://www.zoonk.com/stats", .route(.statistics())),
      ("https://www.zoonk.com/plan?focus=choose", .sheet(.chooseFocus(goalId: nil))),
      ("https://www.zoonk.com/plan?focus=choose&goal=g", .sheet(.chooseFocus(goalId: "g"))),
      ("https://www.zoonk.com/focus-test", .route(.focusTest(goalId: nil))),
      ("https://www.zoonk.com/focus-test?goal=g&from=plan", .route(.focusTest(goalId: "g"))),
      (
        "https://www.zoonk.com/plan/biology%20basics",
        .route(.subject(subjectKey: "biology basics"))
      ),
      ("https://www.zoonk.com/content/chapters/c1", .route(.chapter(chapterId: "c1"))),
      ("https://www.zoonk.com/mock/new", .route(.mockChooser)),
      ("https://www.zoonk.com/mock/b1?session=s1", .route(.mock(blockId: "b1", sessionId: "s1"))),
      ("https://www.zoonk.com/essay/b1", .route(.essay(blockId: "b1"))),
      ("https://www.zoonk.com/essay/answers/a1", .route(.writingAnswer(attemptId: "a1"))),
      (
        "https://www.zoonk.com/learn/l1?session=s1",
        .route(.lesson(lessonId: "l1", sessionId: "s1"))
      ),
      (
        "https://www.zoonk.com/learn/l1?session=s1&block=b1",
        .route(.lesson(lessonId: "l1", sessionId: "s1", blockId: "b1"))
      ),
      ("https://www.zoonk.com/learn/l1?session=", .route(.lesson(lessonId: "l1"))),
      ("https://www.zoonk.com/mistakes/practice?skill=k1", .route(.mistakePractice(.skill("k1")))),
      (
        "https://www.zoonk.com/mistakes/practice?blockId=b1", .route(.mistakePractice(.block("b1")))
      ),
      ("https://www.zoonk.com/mistakes/practice?mockId=m1", .route(.mistakePractice(.mock("m1")))),
      ("https://zoonk.com/skill-test/t1", .route(.skillTest(.sitting("t1")))),
      (
        "https://zoonk.com/de/skill-test?language=es&level=B2&run=writing",
        .route(.skillTest(.start(.language("es"), level: "B2", generation: "writing")))
      ),
      (
        "https://zoonk.com/skill-test?course=c&level=advanced&skill=s",
        .route(.skillTest(.start(.course("c"), level: "advanced", replacing: "s")))
      ),
      ("https://www.zoonk.com/test-out/t1", .route(.testOut(.sitting(id: "t1")))),
      ("https://www.zoonk.com/start/course/c1", .route(.courseStart(courseId: "c1"))),
      (
        "https://www.zoonk.com/start/course/c1?chapter=ch1",
        .route(.courseStart(courseId: "c1", chapterId: "ch1"))
      ),
      (
        "https://www.zoonk.com/start/course/c1?job=T%C3%A9cnico",
        .route(.courseStart(courseId: "c1", job: "Técnico"))
      ),
      ("https://www.zoonk.com/start/g1", .route(.goalSetup(goalId: "g1"))),
      ("https://www.zoonk.com/start?draft=d1", .route(.startGoal(draftId: "d1"))),
      ("https://www.zoonk.com/de/plan-link/p1", .route(.planLink(planId: "p1"))),
      ("https://www.zoonk.com/session", .route(.session)),
      ("https://www.zoonk.com/session?block=b1", .block(blockId: "b1")),
      ("https://www.zoonk.com/settings", .sheet(.account())),
      ("https://www.zoonk.com/settings/about-you", .sheet(.account(.aboutYou))),
      ("https://www.zoonk.com/pt/settings/memory", .sheet(.account(.aboutYou))),
      ("https://www.zoonk.com/settings/appearance", .sheet(.account(.preferences))),
      ("https://www.zoonk.com/profile", .sheet(.account(.profile))),
      ("https://www.zoonk.com/subscription", .sheet(.subscription)),
      ("https://www.zoonk.com/support", .sheet(.feedback(screen: "support"))),
    ]

    for (url, expected) in links {
      XCTAssertEqual(AppLink(url: try XCTUnwrap(URL(string: url))), expected, url)
    }
  }

  func testLinksWithoutAPlaceInTheAppAreLeftAlone() throws {
    for url in [
      "https://www.zoonk.com/call?kind=personal&goalId=\(CallFixtures.goalID)&scenarioId=bad",
      "https://zoonk.com/@",
      "https://www.zoonk.com/b/bikes/lessons/fix-a-chain/0",
      "https://www.zoonk.com/pt/b/bikes/c/fix-a-chain",
      "https://www.zoonk.com/b/bikes/c/fix-a-chain/ch/start/l/tools",
      "https://zoonk.com/@ana/skills/s/extra",
      "https://www.zoonk.com/pricing",
      "https://www.zoonk.com/content/chapters/c1/extra",
      "https://www.zoonk.com/buddy/not-a-conversation",
      "https://www.zoonk.com/mind-maps/not-a-map",
      "com.googleusercontent.apps.123:/oauth2redirect?code=1",
    ] {
      XCTAssertNil(AppLink(url: try XCTUnwrap(URL(string: url))), url)
    }
  }

  @MainActor
  func testATaskOpenedBeneathAnotherShowsOnceUncovered() async {
    let router = AppRouter()

    router.open(.lesson(lessonId: "l1", sessionId: "s1"), over: .session)
    XCTAssertEqual(router.tasks, [.session], "The session is in place first, without animation")

    for _ in 0..<100 where router.tasks.count < 2 {
      await Task.yield()
    }

    XCTAssertEqual(router.tasks, [.session, .lesson(lessonId: "l1", sessionId: "s1")])
    XCTAssertTrue(router.isHidden(taskAt: 0), "The session waits out of sight under the lesson")
    XCTAssertFalse(router.isHidden(taskAt: 1))

    router.dismissTask()
    XCTAssertFalse(router.isHidden(taskAt: 0), "Closing the lesson shows the session")

    router.open(.essay(blockId: "b1"))
    XCTAssertFalse(router.isHidden(taskAt: 0), "Once shown, it stays shown under later tasks")
  }

  @MainActor
  func testLeavingAStepLandsWhereItStartedAndALookedUpPageOnItsQuestion() {
    let steps: [AppRoute] = [
      .lesson(lessonId: "l1", sessionId: "s1"),
      .lesson(lessonId: "l1", activated: true, stop: StopPlace(goalID: "g1", stopKey: "k1")),
      .mistakePractice(.block("b1")),
      .challenge(planItemId: "p1", sessionId: "s1"),
      .checkpoint(blockId: "b1", sessionId: "s1"),
      .essay(blockId: "b1"),
      .mock(blockId: "b1", sessionId: "s1"),
    ]

    for step in steps {
      let router = AppRouter()
      router.open(.session)
      router.open(step)
      router.leaveTask()
      XCTAssertEqual(router.tasks, [], "\(step)")
      XCTAssertTrue(router.isHidden(taskAt: 0), "The session showed as \(step) closed")

      router.open(.session)
      XCTAssertFalse(router.isHidden(taskAt: 0))
    }

    let rematch = AppRouter()
    rematch.select(.practice)
    rematch.open(.checkpoint(blockId: "b1"))
    rematch.open(.challenge(planItemId: "p1"))
    rematch.leaveTask()
    XCTAssertEqual(rematch.tasks, [], "A rematch's ✕ showed the lost fight")

    for lookedUp in [AppRoute.lesson(lessonId: "l1"), .mock(blockId: "m1")] {
      let router = AppRouter()
      router.openStudy(.questionBlock(blockID: "b1", sessionID: "s1"))
      router.open(lookedUp)
      router.leaveTask()
      XCTAssertEqual(router.tasks, [.session], "\(lookedUp)")
    }
  }

  @MainActor
  func testOpeningATaskAlreadyOpenGoesBackToItInsteadOfStackingACopy() {
    let router = AppRouter()
    router.open(.focusTest(goalId: "g1"))
    router.open(.essay(blockId: "b1"))

    router.open(.focusTest(goalId: "g1"))

    XCTAssertEqual(router.tasks, [.focusTest(goalId: "g1")])
  }

  @MainActor
  func testOnlySigningInKeepsWhatWasOpenAcrossAccounts() {
    let changes: [(from: String?, to: String?, isSigningIn: Bool, keepsPlace: Bool)] = [
      (nil, "account", true, true),
      ("guest", "account", true, true),
      ("guest", nil, true, true),
      ("guest", nil, false, false),
      ("account", nil, false, false),
      ("account", "another", true, false),
    ]

    for change in changes {
      let router = AppRouter()
      router.open(.focusTest(goalId: "g1"))
      router.accountChanged(
        from: change.from, to: change.to, guestID: "guest", isSigningIn: change.isSigningIn)

      XCTAssertEqual(router.tasks.isEmpty, !change.keepsPlace, "\(change)")
    }
  }

  /// Another goal closes what came before it, but never the page the learner is reading.
  @MainActor
  func testAnotherGoalLeavesOnlyThePageOnScreen() {
    let router = AppRouter()
    router.open(.stages())
    router.open(link: .stage(18))
    XCTAssertTrue(router.path(for: .learn).wrappedValue.isEmpty)
    XCTAssertEqual(router.pickedStageID, 18)

    router.open(.exam())
    router.select(.practice)
    router.open(.catalog)
    router.activeGoalChanged()
    XCTAssertNil(router.pickedStageID)

    XCTAssertTrue(router.path(for: .learn).wrappedValue.isEmpty)
    XCTAssertEqual(router.path(for: .practice).wrappedValue.count, 1, "The page on screen closed")

    router.select(.learn)
    router.select(.practice)
    XCTAssertTrue(router.path(for: .practice).wrappedValue.isEmpty)

    router.open(.catalog)
    router.select(.learn)
    router.select(.practice)
    XCTAssertEqual(
      router.path(for: .practice).wrappedValue.count, 1,
      "A page opened since is this goal's to keep")
  }

  /// A page under a full-screen task never disappears, so what it asked for ends with the visit.
  @MainActor
  func testAPagesVisitEndsAsATaskOpensOverIt() async throws {
    let router = AppRouter()
    let request = VisitRequest<String>()
    let held = TestGate()
    let window = try show(VisitedPage(router: router, request: request))
    try await waitForLayout(in: window)

    request.run {
      await held.wait()
      return "archived"
    } then: { _ in
      router.showRoot(of: .learn)
    }
    router.open(.lesson(lessonId: "l1"))
    try await waitForTestCondition("The page's request outlived its visit") { !request.isRunning }
    held.open()
    await Task.yield()

    XCTAssertEqual(router.tasks, [.lesson(lessonId: "l1")], "Its answer closed the lesson")
  }

  @MainActor
  func testEachWindowPlaysItsOwnQuestionBlock() {
    let first = AppRouter()
    let second = AppRouter()

    first.openStudy(.questionBlock(blockID: "b1", sessionID: "s1"))
    second.openStudy(.questionBlock(blockID: "b2", sessionID: "s1"))
    second.playback.leave()

    XCTAssertEqual(
      first.playback.playing?.blockID, "b1", "Another window's block leaves this one's")
    XCTAssertEqual(first.tasks, [.session])
    XCTAssertNil(second.playback.playing)
  }

  @MainActor
  func testFocusOfferReplacesAskAboveASubjectAndOpensFromBuddy() {
    let session = SessionStore.preview()
    let onboarding = OnboardingStore(
      clients: .live(baseURL: URL(string: "https://api.zoonk.test")!),
      cache: AppCache(session: session), session: session)

    for tab in [AppTab.practice, .buddy] {
      let router = AppRouter()
      router.select(tab)
      if tab == .practice {
        router.open(.subject(subjectKey: "biology"))
        router.present(
          .tutor(.subject(goalId: "g", subjectKey: "biology", module: false), quote: nil))
      }

      TutorPlaces.routed(by: router, onboarding: onboarding).open(.chooseFocus(goalId: "g"))

      XCTAssertEqual(router.selectedTab, .learn)
      XCTAssertEqual(router.path(for: .learn).wrappedValue.count, 1)
      XCTAssertEqual(router.sheet(presentedBy: 0).wrappedValue, .chooseFocus(goalId: "g"))
    }
  }

  @MainActor
  func testTheAppSheetShowsOnTheTopmostLayer() {
    let router = AppRouter()
    router.open(.session)
    router.open(.lesson(lessonId: "l1", sessionId: "s1"))
    router.present(.subscription)

    XCTAssertNil(router.sheet(presentedBy: 0).wrappedValue)
    XCTAssertNil(router.sheet(presentedBy: 1).wrappedValue)
    XCTAssertEqual(router.sheet(presentedBy: 2).wrappedValue, .subscription)

    router.sheet(presentedBy: 1).wrappedValue = nil
    XCTAssertEqual(router.sheet, .subscription, "A covered layer can't dismiss the sheet")

    router.sheet(presentedBy: 2).wrappedValue = nil
    XCTAssertNil(router.sheet)
  }
}

private struct VisitedPage: View {
  let router: AppRouter
  let request: VisitRequest<String>

  var body: some View {
    Color.clear
      .onVisitEnd { request.leave() }
      .environment(\.isCoveredByTask, !router.tasks.isEmpty)
      .fullScreenCover(item: router.task(at: 0)) { _ in Color.clear }
  }
}
