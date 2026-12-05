import SwiftUI
import XCTest

@testable import Zoonk

/// A chapter's test asks "put in order" and matching questions, graded only at the end: an order
/// goes as shown when left alone, and a match waits for every pair before it can go, as on main.
@MainActor
final class GradedAtEndRunTests: XCTestCase {
  func testAChapterTestsOrderAndMatchQuestionsSendWhatTheLearnerMade() async throws {
    try await readsWhatVoiceOverReads()
    let draftKey = "graded-at-end-\(UUID().uuidString)"
    addTeardownBlock { PracticeAnswerDraft.clear(key: draftKey) }

    let order = PracticeQuestion(
      itemId: "00000000-0000-4000-8000-000000000002", format: .order,
      question: "Put the steps in order",
      options: ["Boil the water", "Add the tea", "Let it steep", "Pour the cup"])
    var match = PracticeQuestion(
      itemId: "00000000-0000-4000-8000-000000000003", format: .matchPairs,
      question: "Match each capital to its country")
    match.left = ["Paris", "Rome", "Berlin", "Madrid"]
    match.right = ["Spain", "France", "Germany", "Italy"]

    var sent: [PracticeAnswer]?
    let window = try show(
      GradedAtEndRun(
        questions: [order, match], labels: .trueFalse, draftKey: draftKey, isPending: false,
        failures: 0, onReport: {}, onFinish: { sent = $0.map(\.answer) }
      )
      .zoonkStyles())

    try await waitForTestCondition("The steps don't move: \(spoken(in: window))") {
      accessibilityElements(in: window).contains {
        $0.accessibilityLabel == "1. Boil the water"
          && !($0.accessibilityCustomActions ?? []).isEmpty
      }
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

    XCTAssertEqual(sent, [.order([0, 1, 2, 3]), .matches([1, 3, 2, 0])])
  }
}
