import SwiftUI

/// Main's `QuestionBack`: back one step.
struct StepBackButton: View {
  @Environment(\.isEnabled) private var isEnabled

  let label: Text
  let action: () -> Void

  var body: some View {
    Button(action: action) {
      Label {
        label
      } icon: {
        Image(systemName: "chevron.left")
      }
      .labelStyle(.iconOnly)
    }
    .buttonStyle(.outline.icon)
    .controlSize(.large)
    .shortcut(.previous, isEnabled: isEnabled, perform: action)
    .containerValue(\.isBarWayBack, true)
  }
}
