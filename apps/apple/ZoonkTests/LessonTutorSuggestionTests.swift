import XCTest

@testable import Zoonk

/// What the lesson tutor offers to ask, as main's `useTutorSuggestions` does for a lesson.
final class LessonTutorSuggestionTests: XCTestCase {
  private let lessonSuggestions: [Components.Schemas.LessonTutorSuggestion] = [
    .init(id: .simpler, label: "Explain it more simply"),
    .init(id: .deeper, label: "I want to go deeper"),
  ]

  /// A lesson a narrow goal needs also offers to say why, sent as the learner's own question so
  /// it's answered for their goal and never shared.
  func testALessonTheGoalNeedsAlsoOffersWhyAsTheLearnersOwnQuestion() throws {
    for stepId in [nil, "step"] {
      let scope = TutorScope(
        LessonTutorScope(
          lessonId: "lesson", stepId: stepId, stepNumber: stepId == nil ? nil : 1,
          suggestions: lessonSuggestions, asksWhy: true))
      let why = try XCTUnwrap(scope.suggestions.last)

      XCTAssertEqual(
        scope.suggestions.map(\.label),
        ["Explain it more simply", "I want to go deeper", "Why am I studying this?"])
      XCTAssertNil(why.lessonSuggestionID)
    }

    let ordinary = TutorScope(
      LessonTutorScope(lessonId: "lesson", stepId: "step", suggestions: lessonSuggestions))
    XCTAssertEqual(ordinary.suggestions.map(\.lessonSuggestionID), ["simpler", "deeper"])
  }

  /// A checked answer is asked about as an answer: walked through, or explained more simply.
  func testACheckedAnswerOffersToWalkThroughIt() {
    let scope = TutorScope(
      LessonTutorScope(
        lessonId: "lesson", stepId: "step", stepNumber: 1, answer: .check(optionId: "a"),
        suggestions: lessonSuggestions, asksWhy: true))

    XCTAssertEqual(
      scope.suggestions.map(\.label), ["Walk me through this answer", "Explain it more simply"])
    XCTAssertEqual(scope.suggestions.map(\.lessonSuggestionID), [nil, "simpler"])
  }
}
