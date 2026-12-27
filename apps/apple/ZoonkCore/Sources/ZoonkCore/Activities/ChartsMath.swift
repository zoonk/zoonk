import Foundation

/// Mirrors main's `_utils/snap-value.ts` and core's `template-helpers.ts`, `pattern-checks.ts` and
/// `probability.ts`, so a handle lands where main's would and a readout agrees with grading.
public enum ChartsMath {
  /// JavaScript's `Math.round`: halves round up, so -2.5 is -2.
  public static func jsRound(_ value: Double) -> Double {
    (value + 0.5).rounded(.down)
  }

  public static func clamp(_ value: Double, _ low: Double, _ high: Double) -> Double {
    min(max(value, low), high)
  }

  /// Rounds float noise away the way `Number(x.toPrecision(12))` does.
  public static func clean(_ value: Double) -> Double {
    guard value != 0, value.isFinite else {
      return value
    }

    let digits = 12 - Int((log10(abs(value))).rounded(.down)) - 1
    let factor = pow(10, Double(digits))

    return digits > 300 || digits < -300 ? value : (value * factor).rounded() / factor
  }

  /// Whether a value is a whole number of steps, allowing for float noise.
  public static func isMultiple(_ value: Double, of step: Double) -> Bool {
    let ratio = value / step
    return abs(ratio - ChartsMath.jsRound(ratio)) < 1e-9 * max(1, abs(ratio))
  }

  /// The nearest position the learner can reach (min plus whole steps), without float noise.
  public static func snap(_ value: Double, min low: Double, max high: Double, step: Double)
    -> Double
  {
    let steps = ChartsMath.jsRound((clamp(value, low, high) - low) / step)
    return clamp(clean(low + steps * step), low, high)
  }

  public static func isClose(_ value: Double, _ expected: Double, slack: Double = 1e-9) -> Bool {
    abs(value - expected) <= slack * max(1, abs(expected))
  }

  /// Core's `withinTolerance`: the allowance plus a little relative slack for rounded boundaries.
  public static func isWithin(
    _ value: Double, of expected: Double, tolerance: ActivityCheck.Tolerance
  )
    -> Bool
  {
    let allowed =
      tolerance.kind == .absolute ? tolerance.value : tolerance.value * abs(expected)
    let slack = 1e-9 * max(abs(expected), abs(value), allowed)

    return abs(value - expected) <= allowed + slack || isClose(value, expected)
  }

  /// A round step (1, 2, 2.5 or 5 times a power of ten) that splits a span into about `count`.
  public static func niceStep(_ span: Double, count: Int = 4) -> Double {
    guard span > 0, count > 0 else {
      return 1
    }

    let rough = span / Double(count)
    let magnitude = pow(10, log10(rough).rounded(.down))
    let nice = [1, 2, 2.5, 5, 10].first { $0 * magnitude >= rough } ?? 10

    return nice * magnitude
  }

  /// Main's `niceDomain`: a flat line sits in the middle instead of resting on the bottom.
  public static func niceDomain(_ values: [Double], includesZero: Bool = true) -> ClosedRange<
    Double
  > {
    let finite = values.filter(\.isFinite) + (includesZero ? [0] : [])

    guard let low = finite.min(), let high = finite.max() else {
      return 0...1
    }

    if low == high {
      return includesZero ? 0...1 : padFlat(low)
    }

    let step = niceStep(high - low)
    let (roundedLow, roundedHigh) = (
      clean(clean(low / step).rounded(.down) * step),
      clean(clean(high / step).rounded(.up) * step)
    )

    // Rounding out to a whole step can pass the largest number a double holds.
    return roundedLow.isFinite && roundedHigh.isFinite ? roundedLow...roundedHigh : low...high
  }

  /// One whole unit for a whole number, else its own order of magnitude: 3 gives 2–4, 0.5 gives
  /// 0.4–0.6.
  public static func padFlat(_ value: Double) -> ClosedRange<Double> {
    let pad = value == value.rounded() ? 1 : pow(10, log10(abs(value)).rounded(.down))
    return clean(value - pad)...clean(value + pad)
  }
}
