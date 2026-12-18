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

  func testWideMockShowsAnswersInScoreAndPlanBesideTheSteps() {
    let beside = [false, true, false, true]

    let phone = ResultStepMoves(reached: 1, beside: beside, wide: false)
    XCTAssertEqual(phone.current, 1)
    XCTAssertEqual(phone.back, 0)
    XCTAssertEqual(phone.next, 2)
    XCTAssertEqual(phone.total, 4)

    let answers = ResultStepMoves(reached: 1, beside: beside, wide: true)
    XCTAssertEqual(answers.current, 0)
    XCTAssertEqual(answers.next, 2)

    let plan = ResultStepMoves(reached: 3, beside: beside, wide: true)
    XCTAssertEqual(plan.current, 2)
    XCTAssertEqual(plan.total, 2)
    XCTAssertEqual(plan.position, 1)
    XCTAssertEqual(plan.back, 0)
    XCTAssertTrue(plan.isLast)
  }

  func testAPlacePastTheStepsShowsTheLast() {
    let moves = ResultStepMoves(reached: 5, beside: [false, false], wide: false)
    XCTAssertEqual(moves.current, 1)
    XCTAssertTrue(moves.isLast)
  }
}

/// A mock's written answer is one step whose own steps ("See feedback") open in its place: the way
/// on leaves them for the next answer, Back retraces into the screen the learner left from, and
/// "All feedback" jumps to their end.
final class ResultStepsPlaceTests: XCTestCase {
  private let steps: [ResultStepsPlace.Step] = [
    .init(id: "essay-1", inner: ["fix", "corrections", "everything"]),
    .init(id: "essay-2", inner: ["everything"]),
    .init(id: "plan", beside: true),
  ]

  func testOwnStepsOpenInPlaceAndTheirLastGoesOn() {
    var place = ResultStepsPlace(reached: 0)
    XCTAssertTrue(place.opens(steps, wide: false))
    XCTAssertEqual(place.shownKey(steps, wide: false), "essay-1")

    place.open()
    XCTAssertFalse(place.opens(steps, wide: false))
    XCTAssertEqual(place.shownKey(steps, wide: false), "essay-1/fix")
    XCTAssertEqual(place.dots(steps, wide: false).position, 0)
    XCTAssertEqual(place.dots(steps, wide: false).total, 3)
    XCTAssertTrue(place.dots(steps, wide: false).isOwn)

    XCTAssertTrue(place.next(steps, wide: false))
    XCTAssertTrue(place.next(steps, wide: false))
    XCTAssertEqual(place.shownKey(steps, wide: false), "essay-1/everything")

    XCTAssertTrue(place.next(steps, wide: false))
    XCTAssertEqual(place.shownKey(steps, wide: false), "essay-2")
    XCTAssertEqual(place.dots(steps, wide: false).total, 3)

    place.back(steps, wide: false)
    XCTAssertEqual(place.shownKey(steps, wide: false), "essay-1/everything")
    place.back(steps, wide: false)
    place.back(steps, wide: false)
    place.back(steps, wide: false)
    XCTAssertEqual(place.shownKey(steps, wide: false), "essay-1")
    XCTAssertFalse(place.hasBack(steps, wide: false))
  }

  func testTheQuietWayOnLeavesTheOwnStepsClosed() {
    var place = ResultStepsPlace(reached: 0)
    XCTAssertTrue(place.next(steps, wide: false))
    place.back(steps, wide: false)
    XCTAssertEqual(place.shownKey(steps, wide: false), "essay-1")
  }

  func testAllFeedbackJumpsToTheOwnStepsEnd() {
    var place = ResultStepsPlace(reached: 0)
    place.go(to: "everything", steps, wide: false)
    XCTAssertEqual(place.shownKey(steps, wide: false), "essay-1/everything")
    XCTAssertFalse(place.isLast(steps, wide: false))

    var wide = ResultStepsPlace(reached: 1)
    wide.open()
    XCTAssertTrue(wide.isLast(steps, wide: true), "the plan sits beside the steps there")
    XCTAssertFalse(wide.isLast(steps, wide: false))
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
    try await waitFor("One", in: window)
    try await waitFor("Ask Zu about this call", in: window)

    try await activate("Two", in: window)
    try await waitFor("Step 2 of 4", in: window)

    try await activate("Back", in: window)
    try await waitFor("Step 1 of 4", in: window)

    try await activate("Two", in: window)
    try await activate("Three", in: window)
    try await waitFor("Step 3 of 4", in: window)
    try await waitFor("Ask Zu about this call", in: window)

    try await activate("Continue", in: window)
    try await waitFor("Step 4 of 4", in: window)
    try await waitFor("Energy", in: window)

    try await activate("Back", in: window)
    try await waitFor("Step 3 of 4", in: window)
    try await waitFor("Three", in: window)
    XCTAssertEqual(left, 0)
  }

  private func waitFor(_ text: String, in window: UIWindow) async throws {
    try await waitForTestCondition("\(text) didn't show: \(spoken(in: window))") {
      self.spoken(in: window).contains(text)
    }
  }
}
