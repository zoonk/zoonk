import SwiftUI

/// A code of six characters, a box for each, sent by itself once it's whole. One field takes the
/// typing, so a code pasted or offered from a message fills them all.
struct CodeBoxes: View {
  enum Kind {
    /// From an email or a message.
    case digits
    /// Read off a board or a card, as two groups of three.
    case letters
  }

  static let length = 6

  @Binding var code: String
  let label: Text
  var kind = Kind.digits
  var isWrong = false
  var isBusy = false
  let onFull: (String) -> Void

  @FocusState private var isFocused: Bool

  var body: some View {
    HStack(spacing: 8) {
      ForEach(0..<Self.length, id: \.self) { index in
        if kind == .letters, index == Self.length / 2 {
          Capsule().fill(Color(.border)).frame(width: 8, height: 2)
        }

        box(index)
      }
    }
    .frame(maxWidth: 384)
    .accessibilityHidden(true)
    .overlay {
      FittedTextInput(
        text: typed, limit: 2 * Self.length, digitsOnly: kind == .digits, showsCount: false
      ) { text, selection in
        LabeledTextField(text: text, selection: selection) { label }
          .keyboardType(kind == .digits ? .asciiCapableNumberPad : .asciiCapable)
          .textContentType(kind == .digits ? .oneTimeCode : nil)
          .textInputAutocapitalization(.characters)
          .autocorrectionDisabled()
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
      if code.count == Self.length, !isBusy { onFull(code) }
    }
  }

  /// A code copied with its dash or a space is the same code, so the field takes more than it keeps.
  private var typed: Binding<String> {
    Binding {
      code
    } set: { new in
      let kept = new.filter { kind == .digits ? $0.isNumber : $0.isLetter || $0.isNumber }
      code = String(kept.prefix(Self.length)).uppercased()
    }
  }

  private func box(_ index: Int) -> some View {
    let characters = Array(code)
    let isNext = isFocused && index == min(characters.count, Self.length - 1)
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
