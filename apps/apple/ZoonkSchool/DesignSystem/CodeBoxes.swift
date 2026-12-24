import SwiftUI

/// A code of a known length, a box for each character, sent by itself once it's whole. One field
/// takes the typing, so a code pasted or offered from a message fills them all.
struct CodeBoxes: View {
  @Binding var code: String
  let label: Text
  var length = 6
  var isWrong = false
  var isBusy = false
  let onFull: (String) -> Void

  @FocusState private var isFocused: Bool

  var body: some View {
    HStack(spacing: 8) {
      ForEach(0..<length, id: \.self) { index in
        box(index)
      }
    }
    .frame(maxWidth: 384)
    .accessibilityHidden(true)
    .overlay {
      FittedTextInput(text: $code, limit: length, digitsOnly: true) { text, selection in
        LabeledTextField(text: text, selection: selection) { label }
          .keyboardType(.asciiCapableNumberPad)
          .textContentType(.oneTimeCode)
          .focused($isFocused)
      }
      // The boxes draw what's typed. Barely there rather than hidden, which would take no typing.
      .opacity(0.02)
      .frame(maxWidth: .infinity, maxHeight: .infinity)
    }
    .contentShape(.rect)
    .onTapGesture { isFocused = true }
    // Never disabled: that closes the keyboard, and a wrong code is typed again at once.
    .opacity(isBusy ? 0.5 : 1)
    .onAppear { isFocused = true }
    .onChange(of: code) {
      if code.count == length { onFull(code) }
    }
  }

  private func box(_ index: Int) -> some View {
    let characters = Array(code)
    let isNext = isFocused && index == min(characters.count, length - 1)
    let shape = RoundedRectangle(cornerRadius: Radius.lg)

    return Text(verbatim: characters.indices.contains(index) ? String(characters[index]) : " ")
      .typeStyle(.section.monospacedDigit())
      .minimumScaleFactor(0.5)
      .frame(maxWidth: .infinity, minHeight: 56)
      .overlay {
        shape.strokeBorder(
          isWrong ? Color(.destructive) : isNext ? Color(.foreground) : Color(.border),
          lineWidth: isNext || isWrong ? 2 : 1)
      }
  }
}
