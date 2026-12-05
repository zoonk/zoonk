import SwiftUI

/// A single share is a `Meter` instead. 4pt tall with 3pt gaps is main's wait bar.
struct MeterParts: View {
  struct Part {
    enum Fill {
      case track
      case current
      case color(Color)
      /// The track, filled in `color` from its start this far (0 to 1).
      case share(Double, color: Color = .success)
      /// A roadmap phase, with a visible minimum when any of it is complete.
      case phase(Double, current: Bool)
      /// A part with nothing behind it yet, such as a phase the time left can't cover: an outline
      /// of dashes.
      case dashed
    }

    var weight = 1.0
    var fill: Fill
    /// A ring over the fill, with the page inside it rather than the track: where the learner is,
    /// such as the chapter a test starts them in.
    var ringed = false
  }

  let parts: [Part]
  var height = 6.0
  var gap = 2.0
  /// The narrowest a part gets, however little it weighs.
  var minimumWidth = 4.0

  private let ringWidth = 1.5

  /// Where each part sits across a bar this wide.
  private func spans(width: Double) -> [(x: Double, width: Double)] {
    let totalWeight = parts.reduce(0) { $0 + max($1.weight, 0) }
    let count = Double(parts.count)
    let gap = min(gap, width / max(count * 2, 1))
    let available = width - max(count - 1, 0) * gap
    let minimum = min(minimumWidth, available / max(count, 1))
    let sharedWidth = available - count * minimum
    var x = 0.0

    return parts.map { part in
      let share = totalWeight > 0 ? max(part.weight, 0) / totalWeight : 0
      let span = (x: x, width: minimum + sharedWidth * share)
      x += span.width + gap
      return span
    }
  }

  var body: some View {
    Canvas { context, size in
      let radius = min(3, height / 2)

      for (part, span) in zip(parts, spans(width: size.width)) {
        let rect = CGRect(x: span.x, y: 0, width: span.width, height: size.height)

        switch part.fill {
        case .track:
          context.fill(
            Path(roundedRect: rect, cornerRadius: radius), with: .color(.surface3))
        case .current:
          ring(rect, radius: radius, in: context)
        case .color(let color):
          context.fill(Path(roundedRect: rect, cornerRadius: radius), with: .color(color))
        case .share(let filled, let color):
          fill(
            rect, share: filled, with: color, track: !part.ringed, radius: radius, in: context)
        case .phase(let filled, let current):
          fill(
            rect, share: filled, with: current ? .success.opacity(0.3) : .success,
            track: !part.ringed, radius: radius,
            rounded: true, in: context)
        case .dashed:
          context.stroke(
            Path(roundedRect: rect.insetBy(dx: 0.5, dy: 0.5), cornerRadius: radius),
            with: .color(Color(.foreground).opacity(0.35)),
            style: StrokeStyle(lineWidth: 1, dash: [3, 2]))
        }

        if part.ringed {
          ring(rect, radius: radius, in: context)
        }
      }
    }
    .frame(height: height)
    .accessibilityHidden(true)
  }

  private func ring(_ rect: CGRect, radius: Double, in context: GraphicsContext) {
    let inset = rect.insetBy(dx: ringWidth / 2, dy: ringWidth / 2)
    context.stroke(
      Path(roundedRect: inset, cornerRadius: radius), with: .color(.success), lineWidth: ringWidth)
  }

  /// The track, filled in `color` from its start this far (0 to 1).
  private func fill(
    _ rect: CGRect, share: Double, with color: Color, track drawsTrack: Bool, radius: Double,
    rounded: Bool = false, in context: GraphicsContext
  ) {
    let track = Path(roundedRect: rect, cornerRadius: radius)
    var part = context
    if drawsTrack {
      part.fill(track, with: .color(.surface3))
    }
    part.clip(to: track)
    guard share > 0 else { return }

    let width = min(rect.width, max(rect.width * share, rounded ? radius * 2 : 0))
    let filled = CGRect(x: rect.minX, y: rect.minY, width: width, height: rect.height)
    let shape = rounded ? Path(roundedRect: filled, cornerRadius: radius) : Path(filled)
    part.fill(shape, with: .color(color))
  }
}
