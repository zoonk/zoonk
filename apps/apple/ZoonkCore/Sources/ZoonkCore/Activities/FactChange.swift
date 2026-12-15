import Foundation

/// Mirrors main's `describeChange`.
public enum FactChange: Hashable, Sendable {
  case same
  case less(Double)
  case more(Double)
  case percent(Double)

  public init(ratio: Double) {
    if abs(ratio - 1) < 1e-9 {
      self = .same
    } else if ratio > 0, ratio <= 0.5 {
      self = .less(Self.twoDigits(1 / ratio))
    } else if ratio >= 2 {
      self = .more(Self.twoDigits(ratio))
    } else {
      self = .percent(Self.twoDigits((ratio - 1) * 100))
    }
  }

  /// Two significant digits, as JavaScript's `Number(value.toPrecision(2))`.
  public static func twoDigits(_ value: Double) -> Double {
    Double(String(format: "%.1e", value)) ?? value
  }
}
