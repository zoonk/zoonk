import SwiftUI

/// The check keeps its place while off so a tap never reflows the choices.
struct ToggleChip: View {
  @ScaledMetric private var checkSize: CGFloat = 16

  let title: Text
  let isOn: Bool
  let words: ToggleChipWords
  let action: () -> Void

  init(
    _ title: Text, isOn: Bool, words: ToggleChipWords = .label, action: @escaping () -> Void
  ) {
    self.title = title
    self.isOn = isOn
    self.words = words
    self.action = action
  }

  var body: some View {
    Button(action: action) {
      title
        .padding(.horizontal, checkSize + 8)
        .overlay(alignment: .leading) {
          if isOn {
            Image(systemName: "checkmark")
              .font(.system(size: checkSize, weight: .medium))
              .frame(width: checkSize)
              .padding(.leading, 4)
              .accessibilityHidden(true)
          }
        }
    }
    .buttonStyle(ToggleChipStyle(isOn: isOn, words: words))
    .choiceTraits(.several, isPicked: isOn)
  }
}

enum ToggleChipWords {
  /// Main's `Toggle`: a short label, such as an activity a plan practices.
  case label
  /// Main's profile chip: an answer about the learner, in reading text.
  case answer
}

struct ToggleChipStyle: ButtonStyle {
  let isOn: Bool
  let words: ToggleChipWords

  @Environment(\.isEnabled) private var isEnabled

  func makeBody(configuration: Configuration) -> some View {
    configuration.label
      .multilineTextAlignment(.leading)
      .typeStyle(words == .label ? .rowTitle : .body)
      .foregroundStyle(isOn ? Color(.foreground) : .mutedForeground)
      .padding(.vertical, 6)
      .frame(minHeight: ZoonkButtonStyle.height(.large))
      .answerSurface(
        isOn ? .picked : .idle, cornerRadius: Radius.lg, isPressed: configuration.isPressed
      )
      .opacity(isEnabled ? 1 : 0.5)
  }
}
