import SwiftUI

/// SwiftUI can expose only the placeholder as the value of an empty field and drop the label once
/// typing starts. Give the editor its name explicitly and leave the value to the system.
struct LabeledTextField: View {
  @Binding var text: String
  var selection: Binding<TextSelection?>?
  var prompt: Text?
  var axis: Axis = .horizontal
  @ViewBuilder let label: Text

  @Environment(\.touchesAnswer) private var touchesAnswer

  var body: some View {
    field
      .accessibilityLabel(label)
      .onChange(of: text) { touchesAnswer?() }
  }

  @ViewBuilder
  private var field: some View {
    let placeholder = prompt?.foregroundStyle(.mutedForeground)

    if let selection {
      TextField(text: $text, selection: selection, prompt: placeholder, axis: axis) { label }
    } else {
      TextField(text: $text, prompt: placeholder, axis: axis) { label }
    }
  }
}
