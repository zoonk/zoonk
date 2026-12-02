import SwiftUI

/// Main's `GainMeter` at its line size: what there was before plus what was just gained, each a
/// share of the whole (0 to 1), the gain the lighter part, so it reads as the new piece without a
/// word.
struct GainMeter: View {
  let before: Double
  let gained: Double

  var body: some View {
    let had = min(max(before, 0), 1)
    let gain = min(1 - had, max(gained, 0))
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
