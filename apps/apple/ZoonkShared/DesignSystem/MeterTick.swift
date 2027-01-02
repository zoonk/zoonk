import SwiftUI

/// Main's `MeterTick`: a notch across a meter at `share` (0 to 1) of its width, standing 4 pt past
/// it on each side. Put it in the meter's overlay.
struct MeterTick: View {
  let share: Double
  var color = Color(.foreground)

  var body: some View {
    GeometryReader { proxy in
      Capsule()
        .fill(color)
        .frame(width: 2, height: proxy.size.height + 8)
        .position(x: proxy.size.width * min(1, max(0, share)), y: proxy.size.height / 2)
    }
    .accessibilityHidden(true)
  }
}
