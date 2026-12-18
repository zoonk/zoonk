import SwiftUI
import XCTest

@testable import Zoonk

/// The plan's reveal, in setup or on Today, has one way in: Start opens the first set's next stop.
@MainActor
final class RevealStartTests: XCTestCase {
  func testRevealKeepsItsPlanPaneBesideTheColumnWithTheSidebarOpen() {
    let compactWindow: CGFloat = 1_032
    let wideWindow: CGFloat = 1_040
    let content = PaneSpace(width: wideWindow - 280)

    XCTAssertEqual(
      content.pages(primaryShare: 0.55, stacked: false, breakpointWidth: wideWindow),
      .init(primary: 400, gap: 0))
    XCTAssertNotNil(PaneSpace(width: wideWindow).pages(primaryShare: 0.55, stacked: false))
    XCTAssertNil(content.pages(primaryShare: 0.55, stacked: false, breakpointWidth: compactWindow))
    XCTAssertNil(content.pages(primaryShare: 0.55, stacked: true, breakpointWidth: wideWindow))
  }

  func testOnlySetupsRevealNamesTheGoalUnderItsTitle() async throws {
    try await readsWhatVoiceOverReads()
    let setup = try show(ZoonkList { RevealHeading(goalName: "Learn Spanish") }.zoonkStyles())
    let today = try show(
      ZoonkList { RevealHeading(goalName: "Learn Spanish") }
        .environment(\.revealStart, VisitRequest())
        .zoonkStyles())

    try await waitForTestCondition("Setup's reveal didn't name the goal") {
      self.spoken(in: setup).contains("Learn Spanish")
    }
    try await waitForTestCondition("Today's reveal didn't draw its title") {
      self.spoken(in: today).contains("Your plan is ready")
    }
    XCTAssertFalse(spoken(in: today).contains("Learn Spanish"))
  }

  func testStartEndsTheRevealThenOpensTheFirstLesson() async throws {
    let router = AppRouter()
    var done: [String] = []

    let failure = await RevealStarter(
      router: router,
      markRevealed: {
        done.append("revealed")
        return nil
      },
      readToday: { done.append("today") },
      open: {
        done.append("opened")
        return .done(.lesson(lessonID: "l1", sessionID: "s1", blockID: "b0"))
      }
    ).start(opens: true)

    XCTAssertNil(failure)
    XCTAssertEqual(done, ["revealed", "today", "opened"])

    // The lesson comes in over the session it goes on into, on the next turn.
    try await waitForTestCondition("Lesson 1 didn't open: \(router.tasks)") {
      guard case .lesson(let lessonID, _, _, _, _, _, _, _, _, _) = router.tasks.last else {
        return false
      }

      return lessonID == "l1"
    }
  }

  func testARevealThatDidntSaveOpensNothingAndSaysSo() async throws {
    let router = AppRouter()
    var opened = false

    let failure = await RevealStarter(
      router: router,
      markRevealed: { throw OnboardingError.failed(.network) },
      readToday: {},
      open: {
        opened = true
        return .failed(.network)
      }
    ).start(opens: true)

    XCTAssertEqual(failure, .save)
    XCTAssertFalse(opened)
    XCTAssertEqual(router.tasks, [])
  }

  /// While the first lessons are chosen there's nothing to open: Start lands on Today.
  func testStartWithNothingToOpenLandsOnToday() async throws {
    let router = AppRouter()
    var opened = false

    let failure = await RevealStarter(
      router: router, markRevealed: { nil }, readToday: {},
      open: {
        opened = true
        return .done(.today)
      }
    ).start(opens: false)

    XCTAssertNil(failure)
    XCTAssertFalse(opened)
  }
}
