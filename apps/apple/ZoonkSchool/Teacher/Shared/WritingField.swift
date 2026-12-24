import SwiftUI

/// A few lines to write, in the box every field has.
struct WritingField: View {
  @Binding var text: String
  let limit: Int
  let prompt: Text
  var minHeight: CGFloat = 88
  /// The first field of a page has the cursor.
  var startsFocused = false

  @State private var isFocused = false

  var body: some View {
    MultilineTextField(
      text: $text, limit: limit, prompt: prompt, label: prompt, isFocused: $isFocused
    )
    .typeStyle(.message)
    .padding(.horizontal, 12)
    .padding(.vertical, 10)
    .frame(maxWidth: .infinity, minHeight: minHeight, alignment: .topLeading)
    .contentShape(.rect)
    .onTapGesture { isFocused = true }
    .fieldBorder(isFocused: isFocused, minHeight: minHeight)
    .task { if startsFocused { isFocused = true } }
  }
}
