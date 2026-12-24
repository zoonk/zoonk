import SwiftUI

/// One step of a strip, as wide as it lasts.
struct StepChip: View {
  let name: String
  let state: PlayStepState
  var radius = Radius.xl
  var fill: Color = .muted
  /// Help points at it.
  var isLit = false

  @Environment(\.colorSchemeContrast) private var contrast

  var body: some View {
    let shape = RoundedRectangle(cornerRadius: radius, style: .continuous)

    Group {
      if state == .played(.heard) {
        Image(systemName: "checkmark").imageScale(.small)
      } else {
        NoteName(name: name).lineLimit(1).fixedSize()
      }
    }
    .foregroundStyle(ink)
    .frame(maxWidth: .infinity, maxHeight: .infinity)
    .background(background, in: shape)
    .overlay {
      switch state {
      case .now:
        shape.strokeBorder(Color(.foreground), lineWidth: 2)
      case .played(.helped), .played(.missed):
        shape.strokeBorder(
          .mutedForeground.opacity(0.6), style: StrokeStyle(lineWidth: 2, dash: [5, 4]))
      default:
        EmptyView()
      }
    }
    .clipShape(shape)
  }

  private var ink: Color {
    // Dark on the light, in the dark too.
    if isLit { return .black }

    return switch state {
    case .played(.heard): .successText
    case .played: .mutedForeground
    case .now, .ahead, .hidden: Color(.foreground)
    }
  }

  private var background: Color {
    if isLit { return InstrumentPen.light(contrast) }

    return switch state {
    case .played(.heard): .success.opacity(0.15)
    case .played(.along): .surface3
    case .played: .clear
    case .now: .selectedTint
    case .ahead, .hidden: fill
    }
  }
}
