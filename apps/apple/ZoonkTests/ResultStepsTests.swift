import SwiftUI
import XCTest

@testable import Zoonk

final class ResultStepMovesTests: XCTestCase {
  func testAPhoneWalksEveryStepInOrder() {
    let first = ResultStepMoves(reached: 0, beside: [false, false, false], wide: false)
    XCTAssertEqual(first.current, 0)
    XCTAssertNil(first.back)
    XCTAssertEqual(first.next, 1)
    XCTAssertEqual(first.position, 0)
    XCTAssertEqual(first.total, 3)

    let last = ResultStepMoves(reached: 2, beside: [false, false, false], wide: false)
    XCTAssertEqual(last.back, 1)
    XCTAssertTrue(last.isLast)
    XCTAssertEqual(last.position, 2)
  }

  /// A mock's plan is a step on a phone and sits beside the steps where there are two panes, so
  /// reaching it there shows the step before it, which is then the last.
  func testAStepBesideThePanesIsNoStepThere() {
    let beside = [false, false, true]

    let phone = ResultStepMoves(reached: 2, beside: beside, wide: false)
    XCTAssertEqual(phone.current, 2)
    XCTAssertEqual(phone.total, 3)
    XCTAssertTrue(phone.isLast)

    let wide = ResultStepMoves(reached: 2, beside: beside, wide: true)
    XCTAssertEqual(wide.current, 1)
    XCTAssertEqual(wide.total, 2)
    XCTAssertEqual(wide.position, 1)
    XCTAssertEqual(wide.back, 0)
    XCTAssertTrue(wide.isLast)
  }

  func testAPlacePastTheStepsShowsTheLast() {
    let moves = ResultStepMoves(reached: 5, beside: [false, false], wide: false)
    XCTAssertEqual(moves.current, 1)
    XCTAssertTrue(moves.isLast)
  }
}

/// A result's steps and what it earned are one story: the dots count both, the buddy stays in every
/// step's bar, and coming back from what was earned opens the steps on their last.
@MainActor
final class ResultStepsWalkTests: XCTestCase {
  func testStepsLeadIntoWhatWasEarnedAndBackToTheirLast() async throws {
    try await readsWhatVoiceOverReads()
    let dependencies = AppDependencies.hosted()
    await dependencies.learnerSummaryStore.summary.load()
    var left = 0
    let window = try show(
      NavigationStack {
        ResultStory(
          earned: [.energy(StoryBeat.Energy(id: "energy", reached: 60))], soundsOverride: false
        ) { page in
          ResultSteps(
            page: page,
            steps: ["One", "Two", "Three"].map { name in
              ResultStep(id: name, title: LocalizedStringResource(stringLiteral: name)) {
                Section {
                  PageHeader(name)
                }
              }
            },
            ask: .call(callId: "call", topic: .call, goalId: nil, suggestions: [])
          ) {
            Button("Leave") { left += 1 }
          }
        } wayOn: {
          Button("Leave") { left += 1 }
        }
      }
      .appDependencies(dependencies)
      .environment(AppRouter())
      .zoonkStyles())

    try await waitFor("Step 1 of 4", in: window)
    XCTAssertTrue(spoken(in: window).contains("One"))
    XCTAssertTrue(spoken(in: window).contains("Ask Zu about this call"))

    try await activate("Two", in: window)
    try await waitFor("Step 2 of 4", in: window)

    try await activate("Back", in: window)
    try await waitFor("Step 1 of 4", in: window)

    try await activate("Two", in: window)
    try await activate("Three", in: window)
    try await waitFor("Step 3 of 4", in: window)
    XCTAssertTrue(spoken(in: window).contains("Ask Zu about this call"))

    try await activate("Continue", in: window)
    try await waitFor("Step 4 of 4", in: window)
    XCTAssertTrue(spoken(in: window).contains("Energy"))

    try await activate("Back", in: window)
    try await waitFor("Step 3 of 4", in: window)
    XCTAssertTrue(spoken(in: window).contains("Three"))
    XCTAssertEqual(left, 0)
  }

  private func waitFor(_ text: String, in window: UIWindow) async throws {
    try await waitForTestCondition("\(text) didn't show: \(spoken(in: window))") {
      self.spoken(in: window).contains(text)
    }
  }
}
