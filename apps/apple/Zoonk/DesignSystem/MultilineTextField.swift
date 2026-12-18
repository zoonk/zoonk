import SwiftUI
import UIKit

/// Words that wrap: a field that grows with them through `lines`, then scrolls them under a fade,
/// in the type role around it. The prompt sits over the words while they're empty and takes its own
/// lines, so a long example wraps as main's does instead of being cut off at the field's one line.
/// With `onSubmit`, Return runs it instead of typing a new line, and pasted text keeps its lines.
struct MultilineTextField: View {
  @Binding var text: String
  var limit: Int?
  var lines = 1...Int.max
  var prompt: Text?
  let label: Text
  var isFocused: Binding<Bool>?
  var returnKey = UIReturnKeyType.default
  /// Still read and focused, but neither typed nor pasted into.
  var isReadOnly = false
  var paste: ((TextEdit) -> Bool)?
  var pasteImages: (([NSItemProvider]) -> Bool)?
  var onSubmit: (() -> Void)?

  @Environment(\.typeStyle) private var style
  @State private var ownFocus = false

  var body: some View {
    Group {
      if let limit {
        FittedTextInput(text: $text, limit: limit, axis: .vertical, growsWithText: true) {
          text, selection in
          field(text: text, selection: selection)
        }
      } else {
        field(text: $text, selection: .constant(nil))
      }
    }
    .accessibilityLabel(label)
  }

  private func field(text: Binding<String>, selection: Binding<TextSelection?>) -> some View {
    ZStack(alignment: .topLeading) {
      ScrollingTextField(
        text: text, selection: selection, isFocused: isFocused ?? $ownFocus, style: style,
        returnKey: returnKey, lines: lines, isReadOnly: isReadOnly, paste: paste,
        pasteImages: pasteImages, onSubmit: onSubmit
      )

      if let prompt, text.wrappedValue.isEmpty {
        prompt
          .typeStyle(style)
          .foregroundStyle(.mutedForeground)
          .fixedSize(horizontal: false, vertical: true)
          .allowsHitTesting(false)
          .accessibilityHidden(true)
      }
    }
  }
}
