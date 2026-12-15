import SwiftUI

struct TestOutRow: View {
  enum Scope {
    case chapter, unit
  }

  let title: String
  let scope: Scope
  let start: () -> Void

  @State private var asking = false

  var body: some View {
    Button {
      asking = true
    } label: {
      ListRow(label) {
        Image(systemName: "forward")
          .foregroundStyle(.mutedForeground)
          .accessibilityHidden(true)
      }
      .disclosureChevron()
    }
    .alert(Text(verbatim: title), isPresented: $asking) {
      Button(role: .cancel) {
      } label: {
        Text("Cancel", tableName: "Plan", comment: "Cancels a change")
      }
      Button(role: .confirm, action: start) {
        Text("Start the test", tableName: "Practice")
      }
      .keyboardShortcut(.defaultAction)
    } message: {
      switch scope {
      case .chapter:
        Text(
          "Pass the test to skip the rest of this chapter.", tableName: "Plan",
          comment: "What a chapter test changes before the learner starts it")
      case .unit:
        Text(
          "Pass the test to skip the rest of this unit.", tableName: "Plan",
          comment: "What a language unit test changes before the learner starts it")
      }
    }
  }

  private var label: Text {
    switch scope {
    case .chapter:
      Text("Skip this chapter with a test", tableName: "Plan", comment: "Offers a chapter test")
    case .unit:
      Text("Skip this unit with a test", tableName: "Plan", comment: "Offers a language unit test")
    }
  }
}
