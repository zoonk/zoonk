import SwiftUI

/// SwiftUI can expose only the placeholder as the value of an empty field and drop the label once
/// typing starts. Give the editor its name explicitly and leave the value to the system.
struct LabeledTextField: View {
  /// Plain text: iOS 26 turns an address in a localized `Text` into a link, in the link's color.
  static var emailPrompt: Text {
    Text(
      verbatim: String(
        localized: "you@example.com", table: "DesignSystem",
        comment:
          "An example email address in an empty email field. Localize \"you\" and keep example.com."
      ))
  }

  @Binding var text: String
  var selection: Binding<TextSelection?>?
  var prompt: Text?
  var axis: Axis = .horizontal
  @ViewBuilder let label: Text

  var body: some View {
    field
      .accessibilityLabel(label)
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
