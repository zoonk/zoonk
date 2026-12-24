import SwiftUI

struct ReportProblemMenu: View {
  let label: Text
  let action: () -> Void

  var body: some View {
    Menu {
      ReportProblemItem(action: action)
    } label: {
      Label {
        label
      } icon: {
        Image(systemName: "ellipsis")
      }
    }
  }
}

extension View {
  func reportProblemMenu(_ target: FeedbackContext, label: Text) -> some View {
    modifier(ReportProblemToolbar(target: target, label: label))
  }
}

private struct ReportProblemToolbar: ViewModifier {
  let target: FeedbackContext
  let label: Text
  @State private var reporting: FeedbackContext?

  func body(content: Content) -> some View {
    content
      .toolbar {
        ToolbarItem(placement: .primaryAction) {
          ReportProblemMenu(label: label) { reporting = target }
        }
      }
      .reportProblemSheet($reporting)
  }
}
