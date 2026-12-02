import SwiftUI

/// Main's answer tones (`answer-tone.ts`). A pick is ink, never blue, since blue would say "right".
enum AnswerTone {
  case idle
  case picked
  /// A guess's pick once checked: neither right nor wrong.
  case guess
  case right
  case wrong
}

extension EnvironmentValues {
  /// Main's `arrives`: the check plays on the answer, once, for the verdict a press just earned. An
  /// answer looked at again holds still.
  @Entry var answerArrives = false
}

extension View {
  /// An answer option's or a tile's ground: at rest the stronger line; the learner's pick the pick's
  /// soft fill in the line's place, never a ring; checked, a ring in its verdict's color on that
  /// color's tint.
  func answerSurface(
    _ tone: AnswerTone, cornerRadius: CGFloat = Radius.option, isPressed: Bool = false
  )
    -> some View
  {
    modifier(AnswerSurface(tone: tone, cornerRadius: cornerRadius, isPressed: isPressed))
  }
}

private struct AnswerSurface: ViewModifier {
  let tone: AnswerTone
  let cornerRadius: CGFloat
  let isPressed: Bool

  @Environment(\.colorSchemeContrast) private var contrast

  func body(content: Content) -> some View {
    let shape = RoundedRectangle(cornerRadius: cornerRadius, style: .continuous)

    content
      .background(fill(tone, isPressed: isPressed), in: shape)
      .overlay(shape.strokeBorder(line, lineWidth: lineWidth(tone)))
      .contentShape(shape)
      .dipsOnMiss(tone == .wrong)
  }

  /// A pick's line comes back only when the device asks for more contrast.
  private var line: Color {
    tone == .picked && contrast != .increased ? .clear : stroke(tone)
  }
}

extension View {
  /// Main's `dip`: a missed answer gives a press's size under its verdict and comes back, never a
  /// shake, as the verdict arrives (`answerArrives`).
  func dipsOnMiss(_ isMiss: Bool) -> some View {
    modifier(MissDip(isMiss: isMiss))
  }
}

private struct MissDip: ViewModifier {
  let isMiss: Bool

  @Environment(\.answerArrives) private var arrives
  @Environment(\.accessibilityReduceMotion) private var reduceMotion
  @State private var isDipping = false

  func body(content: Content) -> some View {
    content
      .scaleEffect(isDipping ? 0.98 : 1)
      .onChange(of: isMiss, initial: true) { _, isMiss in
        guard isMiss, arrives, !reduceMotion else { return }

        withAnimation(.easeOut(duration: 0.08)) {
          isDipping = true
        } completion: {
          withAnimation(.easeOut(duration: 0.12)) {
            isDipping = false
          }
        }
      }
  }
}

private func fill(_ tone: AnswerTone, isPressed: Bool) -> Color {
  switch tone {
  case .idle: isPressed ? Color.muted.opacity(0.6) : .clear
  case .picked: .selectedTint
  case .guess: .clear
  case .right: Color.success.opacity(0.09)
  case .wrong: Color.destructive.opacity(0.09)
  }
}

private func stroke(_ tone: AnswerTone) -> Color {
  switch tone {
  case .idle: .input
  case .picked: .input
  case .guess: Color(.foreground).opacity(0.4)
  case .right: .success
  case .wrong: .destructive
  }
}

private func lineWidth(_ tone: AnswerTone) -> CGFloat {
  switch tone {
  case .idle, .picked: 1
  case .guess, .right, .wrong: 1.5
  }
}
