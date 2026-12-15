import Foundation

/// Mirrors main's `plot-scale` (`niceTicks`) and the player's `plot-ticks`, so a
/// chart's scale reads the same on every platform: round ticks, each label on its own tick, and
/// numbers written in full as the readout beside the chart writes them.
public enum ChartsAxis {
  public static func fittingTicks(
    _ domain: ClosedRange<Double>, gap: Double = 4,
    frame: (Double) -> (left: Double, right: Double), values: ((Int) -> [Double])? = nil
  ) -> [Double] {
    for count in stride(from: 4, through: 1, by: -1) {
      let ticks = values?(count) ?? Self.ticks(domain, count: count)
      let boxes = ticks.map(frame)
      if zip(boxes, boxes.dropFirst()).allSatisfy({ $0.right + gap <= $1.left }) { return ticks }
    }
    return []
  }

  /// Main's `LONGEST_FULL_LABEL`: an axis shortens its ticks only when one would be longer.
  private static let longestFullLabel = 8

  /// Main's `niceTicks`: the round values inside a domain, about `count` steps apart.
  public static func ticks(_ domain: ClosedRange<Double>, count: Int = 4) -> [Double] {
    let step = ChartsMath.niceStep(domain.upperBound - domain.lowerBound, count: count)

    guard step.isFinite else {
      return []
    }

    let first = ChartsMath.clean(domain.lowerBound / step).rounded(.up) * step
    let total = Int(ChartsMath.clean((domain.upperBound - first) / step).rounded(.down))

    return total < 0 ? [] : (0...total).map { ChartsMath.clean(first + Double($0) * step) }
  }

  /// Main's `tickLabels`: every tick is written in full ("$10,000", not "$10K"), unless the longest
  /// wouldn't fit; then all of them are written short together.
  public static func isShort(_ ticks: [Double], format: (Double, _ isShort: Bool) -> String)
    -> Bool
  {
    (ticks.map { format($0, false).count }.max() ?? 0) > longestFullLabel
  }
}
