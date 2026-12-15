import SwiftUI

extension View {
  /// Main's `ContentFeedbackMenu` on a question's screen: its "…" with Report a problem about the
  /// question in view.
  func questionOptions(_ target: FeedbackContext?, skip: StudySkipSource? = nil) -> some View {
    modifier(QuestionOptions(target: target, skip: skip))
  }
}

private struct QuestionOptions: ViewModifier {
  let target: FeedbackContext?
  let skip: StudySkipSource?

  /// What the open form reports, kept while it's open, so the next question doesn't change it.
  @State private var reporting: FeedbackContext?

  func body(content: Content) -> some View {
    content
      .studySkipOptions(
        skip, showsOptions: target != nil,
        label: Text("Question options", tableName: "Practice")
      ) {
        if let target {
          ReportProblemItem { reporting = target }
        }
      }
      .reportProblemSheet($reporting)
  }
}
