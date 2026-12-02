import SwiftUI

extension View {
  /// Main's `ContentFeedbackMenu` on a question's screen: its "…" with Report a problem about the
  /// question in view. `stop` ends the day from inside a task of a day already begun.
  func questionOptions(
    _ target: FeedbackContext?, skip: StudySkipSource? = nil, stop: (() -> Void)? = nil
  ) -> some View {
    modifier(QuestionOptions(target: target, skip: skip, stop: stop))
  }
}

private struct QuestionOptions: ViewModifier {
  let target: FeedbackContext?
  let skip: StudySkipSource?
  let stop: (() -> Void)?

  /// What the open form reports, kept while it's open, so the next question doesn't change it.
  @State private var reporting: FeedbackContext?

  func body(content: Content) -> some View {
    content
      .studySkipOptions(
        skip, showsOptions: target != nil || stop != nil,
        label: Text("Question options", tableName: "Practice")
      ) {
        if target != nil {
          Button {
            reporting = target
          } label: {
            Label {
              Text("Report a problem", tableName: "Feedback")
            } icon: {
              Image(systemName: "flag")
            }
          }
        }

        if let stop {
          Button(action: stop) {
            Label {
              Text("Stop for today", tableName: "Session", comment: "Ends the session for today")
            } icon: {
              Image(systemName: "stop.circle")
            }
          }
        }
      }
      .feedbackSheet(
        isPresented: Binding {
          reporting != nil
        } set: {
          if !$0 { reporting = nil }
        },
        context: reporting ?? target ?? FeedbackContext(screen: "question"), isReport: true)
  }
}
