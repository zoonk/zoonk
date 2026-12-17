import SwiftUI

extension View {
  /// Main's `ContentFeedbackMenu` on a question's screen: its "…" with Report a problem about the
  /// question in view.
  func questionOptions(
    _ target: FeedbackContext?, skip: StudySkipSource? = nil,
    beforeSkip: (() async -> Bool)? = nil
  ) -> some View {
    modifier(QuestionOptions(target: target, skip: skip, beforeSkip: beforeSkip))
  }
}

extension FeedbackContext {
  /// Which part of a written question a report was made from; the report names the question.
  enum WrittenScreen: String {
    case mockQuestion = "mock-question"
    case mockResult = "mock-result"
    case answer = "writing-answer"
    case question = "writing-question"
    case result = "writing-result"
  }

  static func written(itemId: String, screen: WrittenScreen) -> FeedbackContext {
    FeedbackContext(contentID: itemId, contentKind: .item, screen: screen.rawValue)
  }
}

private struct QuestionOptions: ViewModifier {
  let target: FeedbackContext?
  let skip: StudySkipSource?
  let beforeSkip: (() async -> Bool)?

  /// What the open form reports, kept while it's open, so the next question doesn't change it.
  @State private var reporting: FeedbackContext?

  func body(content: Content) -> some View {
    content
      .studySkipOptions(
        skip, beforeSkip: beforeSkip, showsOptions: target != nil,
        label: Text("Question options", tableName: "Practice")
      ) {
        if let target {
          ReportProblemItem { reporting = target }
        }
      }
      .reportProblemSheet($reporting)
  }
}
