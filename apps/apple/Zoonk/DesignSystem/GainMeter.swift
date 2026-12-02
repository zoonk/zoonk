import SwiftUI

/// Main's `GainMeter`: what there was before plus what was just gained, each a share of the whole
/// (0 to 1). At its line size the gain is the lighter part, so it reads as the new piece without a
/// word; on a story screen (`.stage`) it's the taller part with a halo, filling in once.
struct GainMeter: View {
  enum Size {
    case line
    case stage
  }

  let before: Double
  let gained: Double
  var size = Size.line

  @Environment(\.celebrates) private var celebrates
  @Environment(\.accessibilityReduceMotion) private var reduceMotion
  @State private var filled = false

  private var had: Double { min(max(before, 0), 1) }
  private var gain: Double { min(1 - had, max(gained, 0)) }

  var body: some View {
    switch size {
    case .line: line
    case .stage: stage
    }
  }

  private var line: some View {
    let rest = 1 - had - gain

    return MeterParts(
      parts: [
        had > 0 ? MeterParts.Part(weight: had, fill: .color(.success)) : nil,
        gain > 0 ? MeterParts.Part(weight: gain, fill: .color(.success.opacity(0.45))) : nil,
        rest > 0 ? MeterParts.Part(weight: rest, fill: .track) : nil,
      ].compactMap(\.self),
      height: 8, minimumWidth: 2)
  }

  private var stage: some View {
    let fills = celebrates && !reduceMotion

    return GeometryReader { proxy in
      let gap: CGFloat = 3
      let width = proxy.size.width - gap * 2

      HStack(spacing: gap) {
        Capsule().fill(.success)
          .frame(width: max(width * had, 4), height: 12)
        Capsule().fill(.success)
          .frame(width: max(width * gain, 6), height: 20)
          .background {
            Capsule().fill(Color.success.opacity(0.2)).padding(-4)
          }
          .scaleEffect(x: fills && !filled ? 0.001 : 1, anchor: .leading)
        Capsule().fill(.surface3)
          .frame(height: 12)
      }
      .frame(maxHeight: .infinity)
    }
    .frame(height: 28)
    .task {
      guard fills, !filled else { return }

      withAnimation(.easeOut(duration: .fill).delay(.beat)) {
        filled = true
      }
    }
  }
}
