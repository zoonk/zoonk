import SwiftUI

/// Main's `GainMeter`: what there was before plus what was just gained, each a share of the whole
/// (0 to 1). The gain is the lighter part, so it reads as the new piece without a word.
struct GainMeter: View {
  let before: Double
  let gained: Double

  private var had: Double { min(max(before, 0), 1) }
  private var gain: Double { min(1 - had, max(gained, 0)) }

  var body: some View {
    let rest = 1 - had - gain

    MeterParts(
      parts: [
        had > 0 ? MeterParts.Part(weight: had, fill: .color(.success)) : nil,
        gain > 0 ? MeterParts.Part(weight: gain, fill: .color(.success.opacity(0.45))) : nil,
        rest > 0 ? MeterParts.Part(weight: rest, fill: .track) : nil,
      ].compactMap(\.self),
      height: 8, minimumWidth: 2)
  }
}
