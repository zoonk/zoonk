import SwiftUI
import XCTest

@testable import Zoonk

@MainActor
final class PlacementTestRenderTests: XCTestCase {
  private let goalID = "00000000-0000-4000-8000-0000000000a1"

  func testOrderWaitsForConfirmAndSendsOriginalOptionIndexes() async throws {
    let question = PracticeQuestion(
      itemId: goalID, format: .order, question: "How do you cook pasta?",
      options: ["Boil the water", "Drain the pasta", "Add the pasta"])
    var submitted: [PracticeAnswer] = []
    try await readsWhatVoiceOverReads()
    let window = try show(
      PlacementQuestionScreen(
        subject: "Cooking", number: 1, total: 12, question: question, labels: .trueFalse,
        isSaving: false, failures: 0, onReport: {}, onAnswer: { submitted.append($0) }, onStop: {},
        media: { EmptyView() }
      )
      .environment(AppRouter())
      .zoonkStyles())

    try await waitForTestCondition("An untouched order could be confirmed") {
      self.accessibilityElements(in: window).contains {
        $0.accessibilityLabel == "Confirm" && $0.accessibilityTraits.contains(.notEnabled)
      }
    }
    try await activate("3. Add the pasta", in: window)
    try await activate("2. Drain the pasta", in: window)
    XCTAssertTrue(submitted.isEmpty)
    try await activate("Confirm", in: window)
    XCTAssertEqual(submitted, [.order([0, 2, 1])])
  }
}
