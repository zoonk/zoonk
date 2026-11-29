import Foundation
import SwiftUI
import XCTest

@testable import Zoonk

final class AppNavigationTests: XCTestCase {
  func testIncompleteLessonOpeningsNeverBecomeStandaloneStarts() {
    for query in ["block=", "goal=", "day=", "ref=", "goal=g&day=2026-11-07&ref=invalid"] {
      XCTAssertNil(AppLink(url: URL(string: "https://www.zoonk.com/learn/l1?" + query)!))
    }
  }

  func testLinksToMainPagesOpenTheirRoutes() throws {
    let links: [(String, AppLink)] = [
      ("https://www.zoonk.com/today", .tab(.today)),
      ("https://www.zoonk.com/pt/plan", .tab(.plan)),
      ("https://www.zoonk.com/pt/buddy/earlier-questions?cursor=old", .tab(.buddy)),
      ("https://www.zoonk.com/buddy", .tab(.buddy)),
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
      ("https://www.zoonk.com/stats", .route(.statistics())),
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
        .route(.lesson(lessonId: "l1", sessionId: "s1", opening: .block("b1")))
      ),
      ("https://www.zoonk.com/learn/l1?session=", .route(.lesson(lessonId: "l1"))),
      ("https://www.zoonk.com/mistakes/practice?skill=k1", .route(.mistakePractice(.skill("k1")))),
      (
        "https://www.zoonk.com/mistakes/practice?blockId=b1", .route(.mistakePractice(.block("b1")))
      ),
      ("https://www.zoonk.com/mistakes/practice?mockId=m1", .route(.mistakePractice(.mock("m1")))),
      ("https://www.zoonk.com/test-out/c1", .route(.testOut(chapterId: "c1"))),
      (
        "https://www.zoonk.com/test-out/c1?result=r1",
        .route(.testOut(chapterId: "c1", resultId: "r1"))
      ),
      ("https://www.zoonk.com/start/course/c1", .route(.courseStart(courseId: "c1"))),
      (
        "https://www.zoonk.com/start/course/c1?chapter=ch1",
        .route(.courseStart(courseId: "c1", chapterId: "ch1"))
      ),
      ("https://www.zoonk.com/start/g1", .route(.goalSetup(goalId: "g1"))),
      ("https://www.zoonk.com/start?draft=d1", .route(.startGoal(draftId: "d1"))),
      ("https://www.zoonk.com/de/plan-link/p1", .route(.planLink(planId: "p1"))),
      ("https://www.zoonk.com/session", .route(.session)),
      ("https://www.zoonk.com/session?block=b1", .block(blockId: "b1")),
      ("https://www.zoonk.com/settings", .sheet(.account())),
      ("https://www.zoonk.com/pt/settings/memory", .sheet(.account(.memory))),
      ("https://www.zoonk.com/settings/appearance", .sheet(.account(.preferences))),
      ("https://www.zoonk.com/profile", .sheet(.account(.profile))),
      ("https://www.zoonk.com/subscription", .sheet(.subscription)),
      ("https://www.zoonk.com/support", .sheet(.feedback(screen: "support"))),
    ]

    for (url, expected) in links {
      XCTAssertEqual(AppLink(url: try XCTUnwrap(URL(string: url))), expected, url)
    }
  }

  @MainActor
  func testATestOutResultsAddressOpensThatResult() throws {
    let address = try XCTUnwrap(TestOutScreen.address(chapterId: "c1", resultId: "r1"))

    XCTAssertEqual(AppLink(url: address), .route(.testOut(chapterId: "c1", resultId: "r1")))
  }

  func testLinksWithoutAPlaceInTheAppAreLeftAlone() throws {
    for url in [
      "https://www.zoonk.com/pricing",
      "https://www.zoonk.com/learn",
      "https://www.zoonk.com/content/chapters/c1/extra",
      "https://www.zoonk.com/buddy/not-a-conversation",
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
  func testOpeningATaskAlreadyOpenGoesBackToItInsteadOfStackingACopy() {
    let router = AppRouter()
    router.open(.focusTest(goalId: "g1"))
    router.open(.essay(blockId: "b1"))

    router.open(.focusTest(goalId: "g1"))

    XCTAssertEqual(router.tasks, [.focusTest(goalId: "g1")])
  }

  @MainActor
  func testEachWindowPlaysItsOwnQuestionBlock() {
    let first = AppRouter()
    let second = AppRouter()

    first.openStudy(.questionBlock(blockID: "b1"))
    second.openStudy(.questionBlock(blockID: "b2"))
    second.playback.leave()

    XCTAssertEqual(first.playback.playingBlockID, "b1", "Another window's block leaves this one's")
    XCTAssertEqual(first.tasks, [.session])
    XCTAssertNil(second.playback.playingBlockID)
  }

  /// A day's mistakes and pattern open over the session, as the day's other steps do, so going on
  /// from one shows the day's next stop.
  @MainActor
  func testADaysMistakesAndPatternOpenOverTheSession() async throws {
    func destination(_ json: String) throws -> StudyDestination {
      StudyDestination(try JSONDecoder().decode(StudyBlockOpening.self, from: Data(json.utf8)))
    }

    let mistakes = AppRouter()
    mistakes.openStudy(
      try destination(#"{"kind":"mistakesPractice","blockId":"b1","sessionId":"s1"}"#))
    try await waitForTestCondition("Opened") { mistakes.tasks.count == 2 }
    XCTAssertEqual(mistakes.tasks, [.session, .mistakePractice(.block("b1"))])

    let pattern = AppRouter()
    pattern.openStudy(
      try destination(#"{"kind":"pattern","blockId":"b2","patternId":"p1","sessionId":"s1"}"#))
    try await waitForTestCondition("Opened") { pattern.tasks.count == 2 }
    XCTAssertEqual(
      pattern.tasks,
      [.session, .pattern(patternId: "p1", inDay: true, sessionId: "s1", blockId: "b2")])
  }

  @MainActor
  func testAQuestionBlockOpenedFromAStepBringsTheSessionToTheFront() {
    let router = AppRouter()
    router.open(.session)
    router.open(.lesson(lessonId: "l1", sessionId: "s1"))

    router.openStudy(.questionBlock(blockID: "b2"))

    XCTAssertEqual(
      router.tasks, [.session], "The lesson gives way to the session playing the block")
    XCTAssertEqual(router.playback.playingBlockID, "b2")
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
