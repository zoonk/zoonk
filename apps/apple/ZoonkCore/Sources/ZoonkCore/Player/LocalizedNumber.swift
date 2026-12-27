import Foundation

/// Mirrors main's `parseLocalizedNumber`. Nil for anything that isn't one plain number.
public func parseLocalizedNumber(_ text: String, locale: Locale) -> Double? {
  plainNumber(text, locale: locale).flatMap { Double($0) }
}

private let maxAmount = 999_999_999

/// Mirrors main's `readTableAmount`: an amount as typed, thousands marks included, in hundredths.
/// Nil until it reads as one.
public func readTableAmount(_ text: String, locale: Locale) -> String? {
  guard let number = plainNumber(text, locale: locale),
    (number.split(separator: ".", omittingEmptySubsequences: false).dropFirst().first ?? "").count
      <= 2, let value = Double(number)
  else {
    return nil
  }

  let minor = (value * 100).rounded()
  return abs(minor) <= Double(maxAmount) ? String(Int(minor)) : nil
}

/// The number as typed, with a point for its decimals and no thousands marks.
private func plainNumber(_ text: String, locale: Locale) -> String? {
  let cleaned = text.filter { !$0.isWhitespace }.replacingOccurrences(of: "\u{2212}", with: "-")

  guard cleaned.wholeMatch(of: /[+-]?[0-9.,]+/) != nil else {
    return nil
  }

  let normalized = normalizeSeparators(cleaned, decimal: locale.decimalSeparator ?? ".")

  guard normalized.wholeMatch(of: /[+-]?(?:[0-9]+\.?[0-9]*|\.[0-9]+)/) != nil else {
    return nil
  }

  return normalized
}

/// When both separators appear, the last one is the decimal point in any language: "1.234,5" and
/// "1,234.5" both read 1234.5, since the learner may type their region's notation.
private func normalizeSeparators(_ text: String, decimal: String) -> String {
  let hasDot = text.contains(".")
  let hasComma = text.contains(",")

  if hasDot, hasComma, let point = text.last(where: { $0 == "." || $0 == "," }) {
    return text.replacingOccurrences(of: point == "." ? "," : ".", with: "")
      .replacingOccurrences(of: String(point), with: ".")
  }

  if hasComma {
    return normalizeOneSeparator(text, separator: ",", decimal: decimal)
  }

  return hasDot ? normalizeOneSeparator(text, separator: ".", decimal: decimal) : text
}

/// When only one kind of separator appears, it's a decimal point ("3,5" or "3.5" in any language)
/// unless it groups thousands the locale's way, like "1,000" in English or "1.000" in Portuguese.
/// "0,125" is always a decimal.
private func normalizeOneSeparator(_ text: String, separator: String, decimal: String) -> String {
  let groupsThousands =
    decimal != separator && text.wholeMatch(of: /[+-]?[1-9][0-9]{0,2}(?:[.,][0-9]{3})+/) != nil

  return groupsThousands
    ? text.replacingOccurrences(of: separator, with: "") : replacingFirst(separator, in: text)
}

private func replacingFirst(_ separator: String, in text: String) -> String {
  guard let range = text.range(of: separator) else {
    return text
  }

  return text.replacingCharacters(in: range, with: ".")
}

/// The most decimals a number shows, as `Intl.NumberFormat` allows.
private let maxFractionDigits = 20

/// Mirrors main's `fractionDigitsFor`, so a readout never shows float noise and a tiny value never
/// rounds to 0.
public func fractionDigitsFor(_ value: Double) -> Int {
  let size = abs(value)

  if size >= 1000 {
    return 0
  }

  if size >= 10 {
    return 1
  }

  if size >= 1 {
    return 2
  }

  if size == 0 {
    return 3
  }

  let leadingZeros = max(0, -Int(log10(size).rounded(.down)) - 1)
  return min(maxFractionDigits, leadingZeros + 3)
}

/// Mirrors main's `exactFractionDigitsFor`: a wrong answer keeps a digit beyond the difference, so
/// rounding can't make both read the same. Zero tolerance keeps them all.
public func exactFractionDigitsFor(
  expected: Double, tolerance: ActivityCheck.Tolerance, value: Double? = nil
) -> Int {
  let value = value ?? expected
  let allowed = tolerance.kind == .absolute ? tolerance.value : tolerance.value * abs(expected)

  guard allowed != 0 else {
    return maxFractionDigits
  }

  let difference = abs(value - expected)
  let differenceDigits = difference > allowed ? digitsForResolution(difference) + 1 : 0

  return min(
    maxFractionDigits,
    max(
      2, fractionDigitsFor(expected), fractionDigitsFor(value), digitsForResolution(allowed),
      differenceDigits))
}

private func digitsForResolution(_ resolution: Double) -> Int {
  max(0, Int((-log10(resolution)).rounded(.up)))
}
