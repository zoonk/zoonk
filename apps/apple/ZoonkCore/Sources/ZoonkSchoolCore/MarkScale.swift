import Foundation

/// How a place writes marks. A scale newer than this build is nil to a screen, which then shows the
/// comment alone.
public enum MarkScale: Hashable, Sendable {
  case number(Numbers)
  case levels([Level])
  /// Only words, so nothing is measured.
  case comment

  public struct Numbers: Hashable, Sendable {
    /// A mark's own word, such as "B" from 80 up.
    public struct Band: Hashable, Sendable {
      public let from: Double
      public let label: String

      public init(from: Double, label: String) {
        self.from = from
        self.label = label
      }
    }

    public let min: Double
    public let max: Double
    public let step: Double
    public let resultStep: Double?
    public let isLowerBetter: Bool
    public let bands: [Band]

    public init(
      min: Double, max: Double, step: Double, resultStep: Double? = nil,
      isLowerBetter: Bool = false, bands: [Band] = []
    ) {
      self.min = min
      self.max = max
      self.step = step
      self.resultStep = resultStep
      self.isLowerBetter = isLowerBetter
      self.bands = bands
    }
  }

  public struct Level: Hashable, Sendable {
    public let key: String
    /// By language.
    public let label: [String: String]
    public let value: Double

    public init(key: String, label: [String: String], value: Double) {
      self.key = key
      self.label = label
      self.value = value
    }
  }
}

/// What a teacher gave: a number, or a level by its key.
public enum MarkValue: Hashable, Sendable {
  case number(Double)
  case level(String)
}

/// A mark in two parts, for a row that draws them apart: "86" and its letter "B", or a level's words
/// alone.
public struct ShownMark: Hashable, Sendable {
  public let number: String?
  public let label: String?
}

extension MarkScale {
  /// A result as its place writes it: "7,5", "86 B", or a level's own words.
  public func show(_ value: Double, locale: Locale) -> String? {
    parts(of: value, locale: locale).map {
      [$0.number, $0.label].compactMap(\.self).joined(separator: " ")
    }
  }

  /// The web's `showMark`.
  public func parts(of value: Double, locale: Locale) -> ShownMark? {
    switch self {
    case .number(let scale):
      let digits = Swift.min(scale.resultStep ?? scale.step, scale.step).decimals
      let number = value.formatted(
        .number.precision(.fractionLength(digits)).rounded(rule: .toNearestOrAwayFromZero)
          .locale(locale))
      let band = scale.bands.first {
        scale.isLowerBetter ? value <= $0.from : value >= $0.from
      }

      return ShownMark(number: number, label: band?.label)
    case .levels(let levels):
      guard let level = Self.closest(to: value, in: levels) else { return nil }
      let language = locale.language.languageCode?.identifier ?? ""
      return ShownMark(
        number: nil,
        label: level.label[language] ?? level.label.sorted { $0.key < $1.key }.first?.value)
    case .comment: return nil
    }
  }

  public func show(_ given: MarkValue, locale: Locale) -> String? {
    switch given {
    case .number(let value): return show(value, locale: locale)
    case .level(let key):
      guard case .levels(let levels) = self, let level = levels.first(where: { $0.key == key })
      else {
        return nil
      }

      return show(level.value, locale: locale)
    }
  }

  /// How far up the scale a value sits, from the worst mark (0) to the best (1).
  public func share(of value: Double) -> Double? {
    let worst: Double
    let best: Double

    switch self {
    case .number(let scale):
      (worst, best) = scale.isLowerBetter ? (scale.max, scale.min) : (scale.min, scale.max)
    case .levels(let levels):
      let values = levels.map(\.value)
      guard let least = values.min(), let most = values.max() else { return nil }
      (worst, best) = (least, most)
    case .comment: return nil
    }

    return worst == best ? nil : Swift.min(1, Swift.max(0, (value - worst) / (best - worst)))
  }

  /// Between two levels it's the later one, as the web picks it.
  private static func closest(to value: Double, in levels: [Level]) -> Level? {
    guard let first = levels.first else { return nil }

    return levels.dropFirst().reduce(first) {
      abs($1.value - value) <= abs($0.value - value) ? $1 : $0
    }
  }
}

extension Double {
  /// 0 in 1, 1 in 0.5, 2 in 0.25.
  fileprivate var decimals: Int {
    Swift.max(0, -(Decimal(string: description)?.exponent ?? 0))
  }
}
