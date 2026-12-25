import Foundation

/// Mirrors main's `useFormatNumber` (`@zoonk/utils/math-answer`).
public enum ActivityNumberFormat {
  public static func currencyUnit(_ unit: String?) -> String? { money(unit) == nil ? nil : unit }
  public static func guess(
    _ value: Double, unit: String?, digits: Int? = nil, locale: Locale
  ) -> String {
    format(value, unit: currencyUnit(unit), digits: digits, locale: locale)
  }

  /// Main's `CURRENCY_MARKS`.
  private static let currencies: [String: String] = [
    "$": "USD", "A$": "AUD", "C$": "CAD", "R$": "BRL", "US$": "USD", "zł": "PLN", "£": "GBP",
    "¥": "JPY", "￥": "JPY", "₩": "KRW", "€": "EUR", "₹": "INR", "₺": "TRY",
  ]

  private static let attachedUnits: Set<String> = ["%", "°", "‰"]

  /// A sign written against the digits, with no space: "45%", "90°".
  public static func isAttached(_ unit: String?) -> Bool {
    unit.map(attachedUnits.contains) ?? false
  }

  /// Unless the caller asks for digits, a short number keeps the ones that tell it from its
  /// neighbors on an axis: 2.5K and 1.25M, not 2K and 1M.
  private static let compactDigits = NumberFormatStyleConfiguration.Precision.significantDigits(
    1...3)

  /// - Parameters:
  ///   - digits: The most decimals to show, instead of the ones the value's size needs.
  ///   - grouping: Off for values like years, which read wrong as "1,960".
  ///   - compact: Short forms like "1.2M", for axis labels.
  public static func format(
    _ value: Double,
    unit: String? = nil,
    signed: Bool = false,
    digits: Int? = nil,
    minimumFractionDigits: Int? = nil,
    grouping: Bool = true,
    compact: Bool = false,
    locale: Locale
  ) -> String {
    if let money = money(unit) {
      let amount = formatMoney(
        value, currency: money.currency, signed: signed, digits: digits, compact: compact,
        minimumFractionDigits: minimumFractionDigits, locale: locale)
      return money.rest.isEmpty ? amount : "\(amount) \(money.rest)"
    }

    var style = FloatingPointFormatStyle<Double>.number.locale(locale)
      .precision(.fractionLength(0...min(max(digits ?? fractionDigits(value), 0), 20)))
      .rounded(rule: halfUp)
      .sign(strategy: signed ? .always(includingZero: false) : .automatic)
      .grouping(grouping ? .automatic : .never)

    if compact {
      style = style.notation(.compactName)
      if digits == nil {
        style = style.precision(Self.compactDigits)
      }
    }

    let number = display(value) { $0.formatted(style) }

    guard let unit, !unit.isEmpty else {
      return number
    }

    return isAttached(unit) ? number + unit : "\(number)\u{00A0}\(unit)"
  }

  /// As the web and Android round: 1.125 reads 1.13, where the system's default reads 1.12.
  public static let halfUp = FloatingPointRoundingRule.toNearestOrAwayFromZero

  /// A share as a percentage with at most `digits` decimals.
  public static func share(digits: Int, locale: Locale)
    -> FloatingPointFormatStyle<Double>.Percent
  {
    .percent.precision(.fractionLength(0...digits)).rounded(rule: halfUp).locale(locale)
  }

  /// Main's `formatLocalizedNumber` with `percent`.
  public static func percent(_ ratio: Double, digits: Int, locale: Locale) -> String {
    display(ratio) { $0.formatted(share(digits: digits, locale: locale)) }
  }

  public static func displayDigits(_ value: Double, unit: String? = nil) -> Int {
    money(unit) == nil ? fractionDigits(value) : moneyDigits(value)
  }

  /// Rounded by a format style, as `format` rounds.
  public static func roundedForDisplay(_ value: Double, unit: String? = nil) -> Double {
    let style = FloatingPointFormatStyle<Double>.number.locale(Locale(identifier: "en_US_POSIX"))
      .precision(.fractionLength(0...displayDigits(value, unit: unit)))
      .rounded(rule: halfUp)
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
    minimumFractionDigits: Int?, locale: Locale
  ) -> String {
    let maximum = digits ?? moneyDigits(value)
    let minimum = minimumFractionDigits ?? (isWhole(value, places: maximum) ? 0 : min(maximum, 2))

    var style = currencyStyle(currency, locale: locale)
      .precision(.fractionLength(minimum...max(maximum, minimum)))
      .rounded(rule: halfUp)
      .sign(strategy: signed ? .always(showZero: false) : .automatic)

    if compact {
      style = style.notation(.compactName)
      if digits == nil {
        style = style.precision(Self.compactDigits)
      }
    }

    return display(value) { number in
      var text = number.formatted(style.attributed)

      if currencies[currency] != nil,
        let symbol = text.runs.first(where: { $0.numberSymbol == .currency })?.range
      {
        text.characters.replaceSubrange(symbol, with: currency)
      }

      return String(text.characters)
    }
  }

  /// A sign keeps the narrow form the unit writes: by its code alone, "$" would read "USD" in
  /// Spanish and "₺" "TRY" in English.
  private static func currencyStyle(_ currency: String, locale: Locale)
    -> FloatingPointFormatStyle<Double>.Currency
  {
    let code = currencies[currency]
    let style = FloatingPointFormatStyle<Double>.Currency(code: code ?? currency, locale: locale)
    return code == nil ? style : style.presentation(.narrow)
  }

  /// The money part of a unit, as the unit writes it, and what follows it: "R$ por metro" is money
  /// per meter, so it reads "R$ 7 por metro".
  public static func money(_ unit: String?) -> (currency: String, rest: String)? {
    let words = (unit ?? "").split(separator: " ", maxSplits: 1).map(String.init)

    guard let currency = words.first, isCurrency(currency) else {
      return nil
    }

    return (currency, words.count == 2 ? words[1] : "")
  }

  /// Main's `getUnitPosition`: money goes where the language writes its sign ("R$ 52", "52 €").
  public static func unitLeads(_ unit: String, locale: Locale) -> Bool {
    moneySignGap(unit, locale: locale) != nil
  }

  /// Main's `moneySignGap`: what the language writes between a money sign and its amount ("R$ 52"
  /// in Portuguese, "R$52" in English). Nil for a sign that isn't money, or a language that writes
  /// money after the amount ("52 €").
  public static func moneySignGap(_ sign: String, locale: Locale) -> String? {
    guard isCurrency(sign) else {
      return nil
    }

    let one = 1.0.formatted(currencyStyle(sign, locale: locale).attributed)

    guard let symbol = one.runs.first(where: { $0.numberSymbol == .currency })?.range,
      let amount = one.runs.first(where: { $0.numberPart == .integer })?.range,
      symbol.upperBound <= amount.lowerBound
    else {
      return nil
    }

    return String(one[symbol.upperBound..<amount.lowerBound].characters)
  }

  private static func isCurrency(_ unit: String) -> Bool {
    currencies[unit] != nil
      || (unit.count == 3 && unit.allSatisfy { $0.isASCII && $0.isUppercase })
  }

  /// Main's `signDisplay: "negative"`, which Swift's sign strategies lack: a number that reads as
  /// zero, like -0 or -0.0001 at two decimals, takes no sign, and a minus is typographic.
  private static func display(_ value: Double, _ formatted: (Double) -> String) -> String {
    let text = formatted(value)
    let readsAsZero =
      value.isFinite && !text.contains { (1...9).contains($0.wholeNumberValue ?? 0) }
    let shown = readsAsZero ? formatted(0) : text
    return shown.replacingOccurrences(of: "-", with: "\u{2212}")
  }

  public static func fractionDigits(_ value: Double) -> Int {
    let size = abs(value)

    if size >= 1000 { return 0 }
    if size >= 10 { return 1 }
    if size >= 1 { return 2 }
    if size == 0 { return 3 }

    let leadingZeros = max(0, -Int(floor(log10(size))) - 1)
    return min(20, leadingZeros + 3)
  }
}
