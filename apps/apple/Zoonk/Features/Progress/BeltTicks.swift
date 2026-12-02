import SwiftUI

/// Main's `BeltTicks`: a belt's ten levels, the new one filling when the moment plays.
struct BeltTicks: View {
  let belt: ProgressBelt
  let level: Int
  var fillsNewLevel = false
  var delay: TimeInterval = 0

  private static let levelsPerBelt = 10

  /// A white tick would vanish on the page, so it's ink.
  private var tick: Color {
    belt == .white ? .primary.opacity(0.7) : belt.color
  }

  var body: some View {
    HStack(spacing: 2) {
      ForEach(0..<Self.levelsPerBelt, id: \.self) { index in
        MeterSegment(
          share: index < level ? 1 : 0, from: fillsNewLevel && index == level - 1 ? 0 : nil,
          color: tick, delay: delay)
      }
    }
    .frame(height: 6)
    .accessibilityHidden(true)
  }
}
