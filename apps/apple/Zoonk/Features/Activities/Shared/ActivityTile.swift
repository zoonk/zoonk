import SwiftUI

/// Picked up is ink, never blue, since blue would say "right".
enum ActivityTileMark: Hashable, Sendable {
  case plain, selected, right, wrong, dimmed
  /// Moved by the check into its right place.
  case missed

  var symbol: String? {
    switch self {
    case .right: "checkmark"
    case .wrong: "xmark"
    default: nil
    }
  }

  var verdict: Text? {
    switch self {
    case .right:
      Text(
        "Right", tableName: "Activities",
        comment: "[tile-placement] VoiceOver: a tile the learner placed right")
    case .wrong:
      Text(
        "Wrong", tableName: "Activities",
        comment: "[tile-placement] VoiceOver: a tile the learner placed wrong")
    default:
      nil
    }
  }
}

struct ActivityTileStyle: ButtonStyle {
  let mark: ActivityTileMark
  var isCompact = false
  /// A tile in main's select grid, whose pick takes a line as its mark.
  var isGridChoice = false
  /// Main's `reserveMarker`: the check's mark keeps its room before the check, so the words don't
  /// wrap differently once it shows.
  var reservesMark = false
  var cornerRadius = Radius.xl

  func makeBody(configuration: Configuration) -> some View {
    content(configuration)
      .typeStyle(.body.weight(mark == .wrong ? .semibold : .regular))
      .foregroundStyle(foreground)
      .padding(.horizontal, isCompact ? 4 : 12)
      .padding(.vertical, isCompact ? 6 : 10)
      .frame(minHeight: 44)
      .answerSurface(tone, cornerRadius: cornerRadius, isPressed: configuration.isPressed)
      .gridChoicePick(isGridChoice && mark == .selected)
      .opacity(mark == .dimmed ? 0.6 : 1)
  }

  @ViewBuilder
  private func content(_ configuration: Configuration) -> some View {
    if isCompact {
      configuration.label
        .frame(maxWidth: .infinity)
        .overlay(alignment: .topTrailing) {
          if let symbol = mark.symbol {
            Image(systemName: symbol)
              .typeStyle(.small.bold())
              .accessibilityHidden(true)
          }
        }
    } else {
      HStack(alignment: .firstTextBaseline, spacing: 8) {
        configuration.label
          .frame(maxWidth: .infinity, alignment: .leading)

        if let symbol = mark.symbol ?? (reservesMark ? "checkmark" : nil) {
          Image(systemName: symbol)
            .fontWeight(.semibold)
            .opacity(mark.symbol == nil ? 0 : 1)
            .accessibilityHidden(true)
        }
      }
      .multilineTextAlignment(.leading)
    }
  }

  private var foreground: Color {
    switch mark {
    case .right: .successText
    case .wrong: .destructiveText
    default: Color(.foreground)
    }
  }

  private var tone: AnswerTone {
    switch mark {
    case .selected: .picked
    case .right: .right
    case .wrong: .wrong
    case .missed: .missed
    case .plain, .dimmed: .idle
    }
  }
}

extension View {
  /// Main's select grid: a tile there has no mark of its own, so its pick also takes a line in the
  /// text color on its fill.
  func gridChoicePick(_ isPicked: Bool) -> some View {
    overlay {
      if isPicked {
        RoundedRectangle(cornerRadius: Radius.xl, style: .continuous)
          .strokeBorder(Color(.foreground), lineWidth: 1)
      }
    }
  }
}

struct ActivityCaption: View {
  let text: Text

  init(_ text: Text) {
    self.text = text
  }

  var body: some View {
    text
      .typeStyle(.meta.monospacedDigit())
      .foregroundStyle(.mutedForeground)
  }
}
