import SwiftUI

/// Main's `StepDots`: a dash per step (a story's screens, setup's questions), those passed blue, the
/// current one pale blue.
struct StepDots: View {
  /// From 0.
  let current: Int
  let total: Int
  /// Nil fills the room it has.
  var width: CGFloat? = 96

  var body: some View {
    MeterParts(
      parts: (0..<max(total, 1)).map { index in
        MeterParts.Part(
          fill: index < current
            ? .color(.success)
            : index == current ? .color(Color.success.opacity(0.4)) : .track)
      },
      height: 4, gap: 3
    )
    .frame(width: width, height: 4)
    .accessibilityElement()
    .accessibilityLabel(
      Text(
        "Step \(current + 1) of \(total)", tableName: "DesignSystem",
        comment: "Where the learner is among a flow's steps, such as the screens after a task"))
  }
}
