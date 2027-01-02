import SwiftUI

/// A few lines to write, in the box every field has.
struct WritingField: View {
  @Binding var text: String
  let limit: Int
  let prompt: Text
  var minHeight: CGFloat = 88
  /// The first field of a page has the cursor.
  var startsFocused = false

  @Environment(\.isEnabled) private var isEnabled
  @State private var isFocused = false

  var body: some View {
    MultilineTextField(
      text: $text, limit: limit, prompt: prompt, label: prompt, isFocused: $isFocused,
      isReadOnly: !isEnabled
    )
    .typeStyle(.message)
    .frame(maxWidth: .infinity, minHeight: minHeight, alignment: .topLeading)
    .fieldBorder(isFocused: isFocused)
    .contentShape(.rect)
    .onTapGesture { isFocused = true }
    .task { if startsFocused { isFocused = true } }
  }
}
