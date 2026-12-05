import SwiftUI

/// Main's `DurationBar`: a mock's length drawn to scale against the longest one beside it, cut at
/// each hour, so a few options compare at a glance. `strong` is the one mock a page is about.
struct DurationBar: View {
  let minutes: Int
  let longest: Int
  var strong = false

  var body: some View {
    let hours = minutes / 60
    let rest = minutes % 60
    let parts = Array(repeating: 60, count: hours) + (rest > 0 ? [rest] : [])
    let share = longest > 0 ? min(1, Double(minutes) / Double(longest)) : 1

    GeometryReader { proxy in
      let width = proxy.size.width * share
      let gaps = Double(max(parts.count - 1, 0)) * 2
      let total = Double(max(parts.reduce(0, +), 1))

      HStack(spacing: 2) {
        ForEach(Array(parts.enumerated()), id: \.offset) { _, part in
          Rectangle()
            .fill(Color(.foreground).opacity(strong ? 0.65 : 0.25))
            .frame(width: max(1, (width - gaps) * Double(part) / total))
        }
      }
      .clipShape(.capsule)
    }
    .frame(height: 6)
    .accessibilityHidden(true)
  }
}
