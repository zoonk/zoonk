import SwiftUI

/// Main's `Eyebrow`: the one small line over a title, as a chip with an optional mark before its
/// words (rule 7). It holds a label of a few words, never a control or a sentence; `success` is main's
/// `SuccessEyebrow`, green with a check (or the mark it's given), for what just finished or holds. Over a task's, a card's, a sheet's
/// or a step's title only: a page that has the app's bar has no line over its title. A `filled` one
/// is on the muted fill with no line, as main tags a mistake's cause.
struct Chip: View {
  enum Tone {
    case neutral
    case success
  }

  let text: Text
  var systemImage: String?
  var tone = Tone.neutral
  var filled = false

  init(_ text: Text, systemImage: String? = nil, tone: Tone = .neutral, filled: Bool = false) {
    self.text = text
    self.systemImage = tone == .success ? systemImage ?? "checkmark" : systemImage
    self.tone = tone
    self.filled = filled
  }

  var body: some View {
    HStack(alignment: .firstTextBaseline, spacing: 6) {
      if let systemImage {
        Image(systemName: systemImage)
          .imageScale(.small)
          .accessibilityHidden(true)
      }

      text
    }
    .chip(
      wraps: true, filled: filled, foreground: tone == .success ? .successText : .mutedForeground)
  }
}

/// Main's `OnboardingSubject`: where the learner is sits on its own line under the chip, never
/// inside it, so a topic's name never moves it or what follows from one screen to the next.
struct ChipRow: View {
  let chip: Chip
  var position: Text?

  var body: some View {
    VStack(alignment: .leading, spacing: 4) {
      chip

      if let position {
        styled(position)
          .fixedSize(horizontal: false, vertical: true)
      }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
  }

  private func styled(_ position: Text) -> some View {
    position
      .typeStyle(.data)
      .foregroundStyle(.mutedForeground)
  }
}

extension View {
  /// The chip's look, for a word at a row's end that isn't a count (a count is `.badge(_:)`). Never a
  /// colored badge. One that `wraps` takes more lines instead of overflowing. One on a row that's
  /// already muted fills with `surface3`, a step darker, as main's does, so its edge still shows.
  func chip(
    wraps: Bool = false, filled: Bool = false, fill: Color = .muted,
    foreground: Color = .mutedForeground
  ) -> some View {
    let shape = RoundedRectangle(cornerRadius: Radius.md, style: .continuous)

    return typeStyle(.chip)
      .foregroundStyle(foreground)
      .padding(.horizontal, 8)
      .padding(.vertical, 3)
      .frame(minHeight: 22)
      .background(filled ? fill : .clear, in: shape)
      .overlay(shape.strokeBorder(filled ? .clear : Color.input))
      .fixedSize(horizontal: !wraps, vertical: true)
  }
}

/// Main's `FrequencyChip`: "Asked a lot" on a soft amber tint, never color alone. Show it only where
/// it sets some rows apart (`setsApart`).
struct FrequencyChip: View {
  var body: some View {
    Text("Asked a lot", tableName: "Plan", comment: "A topic past exams asked often")
      .chip(filled: true, fill: Color.warning.opacity(0.15), foreground: Color(.foreground))
  }
}

/// "Asked a lot" on every row tells nothing, so it marks rows only when it sets some apart:
/// `asked` says which are.
func setsApart(_ asked: [Bool]) -> Bool {
  let frequent = asked.filter { $0 }.count
  return frequent > 0 && frequent < asked.count
}
