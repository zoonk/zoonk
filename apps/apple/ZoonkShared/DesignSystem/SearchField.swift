import SwiftUI

/// A field at the top of a list that narrows it as somebody types.
struct SearchField: View {
  let prompt: Text
  @Binding var typed: String
  /// Nothing else on the page is to do, so they type at once.
  var startsFocused = false
  @FocusState private var isFocused: Bool

  var body: some View {
    HStack(spacing: 10) {
      Image(systemName: "magnifyingglass")
        .foregroundStyle(.mutedForeground)
        .accessibilityHidden(true)

      TextField(text: $typed, prompt: prompt.foregroundStyle(.mutedForeground)) { prompt }
        .autocorrectionDisabled()
        .submitLabel(.search)
        .focused($isFocused)
    }
    .typeStyle(.body)
    .fieldBorder(isFocused: isFocused)
    .contentShape(.rect)
    .onTapGesture { isFocused = true }
    .onAppear { if startsFocused { isFocused = true } }
    .listRowSeparator(.hidden)
    .listBlock()
  }
}
