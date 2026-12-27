import SwiftUI

/// A field at the top of a list that narrows it as somebody types.
struct SearchField: View {
  let prompt: Text
  @Binding var typed: String
  @FocusState private var isFocused: Bool

  var body: some View {
    HStack(spacing: 10) {
      Image(systemName: "magnifyingglass")
        .foregroundStyle(.mutedForeground)
        .accessibilityHidden(true)

      TextField(text: $typed, prompt: prompt) { prompt }
        .autocorrectionDisabled()
        .submitLabel(.search)
        .focused($isFocused)
    }
    .typeStyle(.body)
    .fieldBorder(isFocused: isFocused)
    .contentShape(.rect)
    .onTapGesture { isFocused = true }
    .listRowSeparator(.hidden)
    .listBlock()
  }
}
