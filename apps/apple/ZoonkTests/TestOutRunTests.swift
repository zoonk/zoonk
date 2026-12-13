import SwiftUI
import XCTest

@testable import Zoonk

/// A test-out asks "put in order" and matching questions with no verdict: an order goes as the
/// learner moved it, and a match waits for every pair before it can go, as on main.
@MainActor
final class TestOutRunTests: XCTestCase {
  func testKeepingTwoStepsChoosesTheDisplayedOrderWithoutSendingIt() async throws {
    try await readsWhatVoiceOverReads()
    let order = PracticeQuestion(
      itemId: "00000000-0000-4000-8000-000000000002", format: .order,
      question: "Put the steps in order", options: ["Boil the water", "Add the tea"])
    let sent = SentAnswers()
    let window = try show(GivingRun(questions: [order], sent: sent).zoonkStyles())
    try await activate("Keep this order", in: window)
    XCTAssertTrue(sent.answers.isEmpty)
    try await activate("Finish", in: window)
    XCTAssertEqual(sent.answers, [.order([0, 1])])
  }

  func testATestOutsOrderAndMatchQuestionsSendWhatTheLearnerMade() async throws {
    try await readsWhatVoiceOverReads()

    let order = PracticeQuestion(
      itemId: "00000000-0000-4000-8000-000000000002", format: .order,
      question: "Put the steps in order",
      options: ["Boil the water", "Add the tea", "Let it steep", "Pour the cup"])
    var match = PracticeQuestion(
      itemId: "00000000-0000-4000-8000-000000000003", format: .matchPairs,
      question: "Match each capital to its country")
    match.left = ["Paris", "Rome", "Berlin", "Madrid"]
    match.right = ["Spain", "France", "Germany", "Italy"]

    let sent = SentAnswers()
    let window = try show(
      GivingRun(questions: [order, match], sent: sent).zoonkStyles())

    var moveDown: UIAccessibilityCustomAction?
    try await waitForTestCondition("The first step doesn't move down: \(spoken(in: window))") {
      moveDown = accessibilityElements(in: window)
        .first { $0.accessibilityLabel == "1. Boil the water" }?
        .accessibilityCustomActions?.first { $0.name == "Move down" }
      return moveDown != nil
    }
    XCTAssertTrue(
      accessibilityElements(in: window).contains {
        $0.accessibilityLabel == "Next" && $0.accessibilityTraits.contains(.notEnabled)
      }, "An untouched order could be sent")
    let action = try XCTUnwrap(moveDown)
    if let handler = action.actionHandler {
      _ = handler(action)
    } else {
      _ = (action.target as? NSObject)?.perform(action.selector, with: action)
    }
    try await waitForTestCondition("The step didn't move: \(spoken(in: window))") {
      spoken(in: window).contains("2. Boil the water")
    }
    try await activate("Next", in: window)
    for card in ["Paris", "France", "Rome", "Italy", "Berlin", "Germany"] {
      try await activate(card, in: window)
    }
    XCTAssertTrue(
      accessibilityElements(in: window).contains {
        $0.accessibilityLabel == "Finish" && $0.accessibilityTraits.contains(.notEnabled)
      }, "A match short of a pair could be sent: \(spoken(in: window))")

    try await activate("Madrid", in: window)
    try await activate("Spain", in: window)
    try await activate("Finish", in: window)

    XCTAssertEqual(sent.answers, [.order([1, 0, 2, 3]), .matches([1, 3, 2, 0])])
  }
}

@MainActor
private final class SentAnswers {
  var answers: [PracticeAnswer] = []
}

/// Moves on as the screen does once an answer is given.
private struct GivingRun: View {
  let questions: [PracticeQuestion]
  let sent: SentAnswers
  @State private var given = 0

  var body: some View {
    TestOutRun(
      title: "Test: Tea", sittingID: "sitting", questions: questions, labels: .trueFalse,
      lessonsAhead: 4, given: given, isPending: false, failures: 0, onReport: {},
      onAnswer: { answer in
        sent.answers.append(answer.answer)
        given += 1
      }, onRetry: {}, onStop: {})
  }
}
