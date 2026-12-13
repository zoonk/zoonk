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
        isSaving: false, failures: 0, onReport: {}, onAnswer: { submitted.append($0) }, onStop: {}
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

  /// A result that starts the learner in the third of four chapters, past four of nine lessons.
  static let startedPast = PlacementTestEnd(
    lessonsSkipped: 4, changeId: "00000000-0000-4000-8000-0000000000a1",
    chapter: "Why prices move",
    course: PlacementCourse(
      lessons: 9,
      chapters: [
        .init(lessons: 2, done: 0, skipped: 2, start: false),
        .init(lessons: 2, done: 0, skipped: 2, start: false),
        .init(lessons: 2, done: 0, skipped: 0, start: true),
        .init(lessons: 3, done: 0, skipped: 0, start: false),
      ]),
    nextLesson: .init(
      id: "00000000-0000-4000-8000-0000000000a1", title: "News, results and expectations",
      chapter: "Why prices move"),
    attemptId: "00000000-0000-4000-8000-0000000000a1")
}

extension XCTestCase {
  /// Presses a bar button as a tap does: the bar's control under what VoiceOver reads as `label`.
  @MainActor
  func pressBarButton(_ label: String, in window: UIWindow) async throws {
    var control: UIControl?
    try await waitForTestCondition("No bar button reads \(label): \(spoken(in: window))") {
      control =
        requestViews(UIView.self, in: window)
        .filter { $0.accessibilityLabel == label }
        .lazy.compactMap { self.requestViews(UIControl.self, in: $0).first ?? ($0 as? UIControl) }
        .first
      return control != nil
    }
    let button = try XCTUnwrap(control)
    button.sendActions(
      for: button.allControlEvents.contains(.primaryActionTriggered)
        ? .primaryActionTriggered : .touchUpInside)
  }
}
