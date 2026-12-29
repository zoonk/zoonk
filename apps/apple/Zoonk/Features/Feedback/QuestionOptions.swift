import SwiftUI

extension View {
  /// Main's `ContentFeedbackMenu` on a question's screen: its "…" with Report a problem about the
  /// question in view.
  func questionOptions(
    _ target: FeedbackContext?, skip: StudySkipSource? = nil,
    beforeSkip: (() async -> Bool)? = nil
  ) -> some View {
    modifier(
      QuestionOptions(target: target, skip: skip, beforeSkip: beforeSkip, more: EmptyView()))
  }

  /// The same menu with the screen's own items before Report a problem, such as a written answer's
  /// "All feedback".
  func questionOptions<More: View>(
    _ target: FeedbackContext?, @ViewBuilder more: () -> More
  ) -> some View {
    modifier(QuestionOptions(target: target, skip: nil, beforeSkip: nil, more: more()))
  }
}

extension FeedbackContext {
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

private struct QuestionOptions<More: View>: ViewModifier {
  let target: FeedbackContext?
  let skip: StudySkipSource?
  let beforeSkip: (() async -> Bool)?
  let more: More

  /// What the open form reports, kept while it's open, so the next question doesn't change it.
  @State private var reporting: FeedbackContext?
  @State private var answerOptions: [LessonAnswerOption] = []

  func body(content: Content) -> some View {
    content
      .onPreferenceChange(LessonAnswerOptionKey.self) { answerOptions = $0 }
      .studySkipOptions(
        skip, beforeSkip: beforeSkip, showsOptions: target != nil || !answerOptions.isEmpty,
        label: Text("Question options", tableName: "Practice")
      ) {
        more
        LessonAnswerOptionItems(options: answerOptions)

        if let target {
          ReportProblemItem { reporting = target }
        }
      }
      .reportProblemSheet($reporting)
  }
}
