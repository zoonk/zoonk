import SwiftUI

struct ReportProblemItem: View {
  let action: () -> Void

  var body: some View {
    Button(action: action) {
      Label {
        Text(
          LocalizedStringResource(
            "reportProblemAction", defaultValue: "Report a problem", table: "Feedback",
            comment: "Action that opens the form to report a problem. Use the imperative."))
      } icon: {
        Image(systemName: "flag")
      }
    }
  }
}
