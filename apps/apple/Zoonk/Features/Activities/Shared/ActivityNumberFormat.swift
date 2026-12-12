import Foundation

/// Mirrors main's `useFormatNumber` (`@zoonk/utils/math-answer`).
enum ActivityNumberFormat {
  static func currencyUnit(_ unit: String?) -> String? { money(unit) == nil ? nil : unit }
  static func guess(
    _ value: Double, unit: String?, digits: Int? = nil, locale: Locale = .appLanguage
  ) -> String {
    format(value, unit: currencyUnit(unit), digits: digits, locale: locale)
  }

  private static let currencies: [String: String] = [
    "$": "USD", "A$": "AUD", "C$": "CAD", "R$": "BRL", "US$": "USD", "£": "GBP", "¥": "JPY",
    "€": "EUR", "₹": "INR",
  ]

  private static let attachedUnits: Set<String> = ["%", "°", "‰"]

  /// A sign written against the digits, with no space: "45%", "90°".
  static func isAttached(_ unit: String?) -> Bool { unit.map(attachedUnits.contains) ?? false }

  /// Unless the caller asks for digits, a short number keeps the ones that tell it from its
  /// neighbors on an axis: 2.5K and 1.25M, not 2K and 1M.
  private static let compactDigits = NumberFormatStyleConfiguration.Precision.significantDigits(
    1...3)

  /// - Parameters:
  ///   - digits: The most decimals to show, instead of the ones the value's size needs.
  ///   - grouping: Off for values like years, which read wrong as "1,960".
  ///   - compact: Short forms like "1.2M", for axis labels.
  static func format(
    _ value: Double,
    unit: String? = nil,
    signed: Bool = false,
    digits: Int? = nil,
    minimumFractionDigits: Int? = nil,
    grouping: Bool = true,
    compact: Bool = false,
    rounding: FloatingPointRoundingRule = .toNearestOrEven,
    locale: Locale = .appLanguage
  ) -> String {
    if let money = money(unit) {
      let amount = formatMoney(
        value, currency: money.currency, signed: signed, digits: digits, compact: compact,
        minimumFractionDigits: minimumFractionDigits, rounding: rounding, locale: locale)
      return money.rest.isEmpty ? amount : "\(amount) \(money.rest)"
    }

    var style = FloatingPointFormatStyle<Double>.number.locale(locale)
      .precision(.fractionLength(0...min(max(digits ?? fractionDigits(value), 0), 20)))
      .rounded(rule: rounding)
      .sign(strategy: signed ? .always(includingZero: false) : .automatic)
      .grouping(grouping ? .automatic : .never)

    if compact {
      style = style.notation(.compactName)
      if digits == nil {
        style = style.precision(Self.compactDigits)
      }
    }

    let number = display(value, style)

    guard let unit, !unit.isEmpty else {
      return number
    }

    return isAttached(unit) ? number + unit : "\(number)\u{00A0}\(unit)"
  }

  /// Main's `formatLocalizedNumber` with `percent`.
  static func percent(_ ratio: Double, digits: Int, locale: Locale) -> String {
    display(ratio, .percent.precision(.fractionLength(0...digits)).locale(locale))
  }

  static func displayDigits(_ value: Double, unit: String? = nil) -> Int {
    money(unit) == nil ? fractionDigits(value) : moneyDigits(value)
  }

  /// Rounded by a format style, as `format` rounds: ties to even, so 1.125 reads 1.12.
  static func roundedForDisplay(_ value: Double, unit: String? = nil) -> Double {
    let style = FloatingPointFormatStyle<Double>.number.locale(Locale(identifier: "en_US_POSIX"))
      .precision(.fractionLength(0...displayDigits(value, unit: unit)))
      .grouping(.never)

    return Double(value.formatted(style)) ?? value
  }

  /// Main's `moneyFractionDigits`: cents only when a small amount has some ($3.50, $200, $103,449).
  private static func moneyDigits(_ value: Double) -> Int {
    abs(value) >= 1000 || isWhole(value, places: 2) ? 0 : 2
  }

  private static func isWhole(_ value: Double, places: Int) -> Bool {
    let scale = pow(10, Double(places))
    return ((value * scale + 0.5).rounded(.down)).truncatingRemainder(dividingBy: scale) == 0
  }

  /// Main's `formatMoney`, unless the caller asks for digits.
  private static func formatMoney(
    _ value: Double, currency: String, signed: Bool, digits: Int?, compact: Bool,
    minimumFractionDigits: Int?, rounding: FloatingPointRoundingRule, locale: Locale
  ) -> String {
    let maximum = digits ?? moneyDigits(value)
    let minimum = minimumFractionDigits ?? (isWhole(value, places: maximum) ? 0 : min(maximum, 2))

    var style = FloatingPointFormatStyle<Double>.Currency(code: currency, locale: locale)
      .precision(.fractionLength(minimum...max(maximum, minimum)))
      .rounded(rule: rounding)
      .sign(strategy: signed ? .always(showZero: false) : .automatic)

    if compact {
      style = style.notation(.compactName)
      if digits == nil {
        style = style.precision(Self.compactDigits)
      }
    }

    return display(value, style)
  }

  /// The money part of a unit and what follows it: "R$ por metro" is money per meter, so it reads
  /// "R$ 7 por metro".
  static func money(_ unit: String?) -> (currency: String, rest: String)? {
    guard let unit, !unit.isEmpty else {
      return nil
    }

    if let currency = currency(for: unit) {
      return (currency, "")
    }

    let words = unit.split(separator: " ", maxSplits: 1).map(String.init)

    guard words.count == 2, let currency = currency(for: words[0]) else {
      return nil
    }

    return (currency, words[1])
  }

  /// Main's `getUnitPosition`: money goes where the language writes its sign ("R$ 52", "52 €").
  static func unitLeads(_ unit: String, locale: Locale = .appLanguage) -> Bool {
    moneySignGap(unit, locale: locale) != nil
  }

  /// Main's `moneySignGap`: what the language writes between a money sign and its amount ("R$ 52"
  /// in Portuguese, "R$52" in English). Nil for a sign that isn't money, or a language that writes
  /// money after the amount ("52 €").
  static func moneySignGap(_ sign: String, locale: Locale = .appLanguage) -> String? {
    guard let currency = currency(for: sign) else {
      return nil
    }

    let one = 1.formatted(.currency(code: currency).locale(locale).attributed)

    guard let symbol = one.runs.first(where: { $0.numberSymbol == .currency })?.range,
      let amount = one.runs.first(where: { $0.numberPart == .integer })?.range,
      symbol.upperBound <= amount.lowerBound
    else {
      return nil
    }

    return String(one[symbol.upperBound..<amount.lowerBound].characters)
  }

  private static func currency(for unit: String) -> String? {
    currencies[unit]
      ?? (unit.count == 3 && unit.allSatisfy { $0.isASCII && $0.isUppercase } ? unit : nil)
  }

  /// Main's `signDisplay: "negative"`, which Swift's sign strategies lack: a number that reads as
  /// zero, like -0 or -0.0001 at two decimals, takes no sign, and a minus is typographic.
  private static func display<Style: FormatStyle>(_ value: Double, _ style: Style) -> String
  where Style.FormatInput == Double, Style.FormatOutput == String {
    let text = value.formatted(style)
    let readsAsZero =
      value.isFinite && !text.contains { (1...9).contains($0.wholeNumberValue ?? 0) }
    let shown = readsAsZero ? 0.0.formatted(style) : text
    return shown.replacingOccurrences(of: "-", with: "\u{2212}")
  }

  static func fractionDigits(_ value: Double) -> Int {
    let size = abs(value)

    if size >= 1000 { return 0 }
    if size >= 10 { return 1 }
    if size >= 1 { return 2 }
    if size == 0 { return 3 }

    let leadingZeros = max(0, -Int(floor(log10(size))) - 1)
    return min(20, leadingZeros + 3)
  }
}

struct NumericFieldText {
  let displayed: String
  let prefix: String
  private let raw: String

  init(_ text: String, prefix unit: String?, locale: Locale = .appLanguage) {
    raw = text
    guard let unit, let gap = ActivityNumberFormat.moneySignGap(unit, locale: locale) else {
      prefix = ""
      displayed = text
      return
    }
    prefix = unit + gap
    if let first = text.first, "-−+".contains(first) {
      displayed = (first == "+" ? "+" : "−") + prefix + text.dropFirst()
    } else {
      displayed = text.isEmpty ? "" : prefix + text
    }
  }

  func read(_ input: String) -> String {
    guard !prefix.isEmpty else { return input }
    if raw.count == 1, "-−+".contains(raw), input == displayed.dropLast() { return "" }
    guard let range = input.range(of: prefix) else { return input }
    return input.replacingCharacters(in: range, with: "")
  }
}
