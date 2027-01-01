import Foundation

/// Main's `typesetNumbers`: long numbers grouped the learner's way, and a number kept on one line
/// with the word, unit or money sign beside it.
public enum RichTextTypography {
  /// Every run but inline code, as main typesets every segment but math and code.
  public static func typesetNumbers(in text: AttributedString, locale: Locale)
    -> AttributedString
  {
    let runs = Array(text.runs)
    return runs.indices.reduce(into: AttributedString()) { result, index in
      let run = runs[index]
      let piece = AttributedString(text[run.range])
      guard run.inlinePresentationIntent?.contains(.code) != true else {
        result += piece
        return
      }

      var value = typesetNumbers(String(piece.characters), locale: locale)
      if index > 0 {
        let before = runs[index - 1]
        if before.inlinePresentationIntent?.contains(.code) != true,
          text[before.range].characters.last?.isASCII == true,
          text[before.range].characters.last?.isNumber == true,
          value.trimmingCharacters(in: .whitespaces).prefixMatch(of: startsWithWord) != nil
        {
          value = value.replacing(/^([ \t])+/, with: "\u{00A0}")
        }
      }
      if index + 1 < runs.count {
        let after = runs[index + 1]
        if after.inlinePresentationIntent?.contains(.code) != true,
          String(text[after.range].characters).prefixMatch(of: startsWithWord) != nil
        {
          value = value.replacing(/([0-9])[ \t]+$/) { "\($0.output.1)\u{00A0}" }
        }
        if after.inlinePresentationIntent?.contains(.code) != true,
          String(text[after.range].characters).prefixMatch(of: startsWithAmount) != nil
        {
          value = value.replacing(/([=≈])[ \t]+$/) { "\($0.output.1)\u{00A0}" }
        }
      }
      result += AttributedString(value, attributes: run.attributes)
    }
  }

  public static func typesetNumbers(_ text: String, locale: Locale) -> String {
    guard text.contains(where: \.isWholeNumber) else {
      return text
    }

    let together =
      text
      .replacing(digitGroups) { $0.output.replacing(" ", with: "\u{00A0}") }
      .replacing(numberThenWord) { "\($0.output.1)\u{00A0}" }
      .replacing(baseThenNumber) { "\($0.output.1)\u{00A0}" }
      .replacing(equalsThenNumber) { "\($0.output.1)\u{00A0}" }
      .replacing(calculation) { keepingCalculationWhole(String($0.output)) }

    return groupingLongNumbers(together, locale: locale)
      .replacing(currencyThenNumber) { match in
        let sign = String(match.output.1)
        return sign + (ActivityNumberFormat.moneySignGap(sign, locale: locale) ?? "\u{00A0}")
      }
  }

  /// Main's angle quotes: words in «…» read as italics, without the marks. Code, and words already
  /// in bold or italics, keep theirs.
  public static func italicizingAngleQuotes(in text: AttributedString) -> AttributedString {
    var result = AttributedString()
    var rest = text[text.startIndex...]

    while let open = rest.range(of: "«") {
      guard let close = rest[open.upperBound...].range(of: "»") else {
        break
      }

      let words = rest[open.upperBound..<close.lowerBound]
      let shown = String(words.characters)
      let isPlain = rest[open].runs.allSatisfy { $0.inlinePresentationIntent == nil }
      let hasCode = words.runs.contains { $0.inlinePresentationIntent?.contains(.code) == true }

      guard isPlain, !hasCode, !shown.contains("\n"), shown.contains(where: { !$0.isWhitespace })
      else {
        result += AttributedString(rest[..<open.upperBound])
        rest = rest[open.upperBound...]
        continue
      }

      var quoted = AttributedString(words)
      while quoted.characters.first?.isWhitespace == true { quoted.characters.removeFirst() }
      while quoted.characters.last?.isWhitespace == true { quoted.characters.removeLast() }

      for run in quoted.runs {
        quoted[run.range].inlinePresentationIntent =
          (run.inlinePresentationIntent ?? []).union(.emphasized)
      }

      result += AttributedString(rest[..<open.lowerBound]) + quoted
      rest = rest[close.upperBound...]
    }

    return result + AttributedString(rest)
  }

  private static func groupingLongNumbers(_ text: String, locale: Locale) -> String {
    text.replacing(longNumber) { match in
      guard match.output.postalCode == nil,
        text[..<match.range.lowerBound].suffix(1).wholeMatch(of: partOfNumberOrWord) == nil,
        let value = Decimal(string: String(match.output.digits))
      else {
        return String(match.output.0)
      }

      return value.formatted(.number.locale(locale))
    }
  }

  /// Five digits or more without grouping ("350000"), not starting with 0 (a postal code or an ID)
  /// and not followed by more of a decimal, code, date or word. A postal code's label ("ZIP 94103",
  /// "PLZ 10115") or a city's state code ("San Francisco, CA 94103") before it marks a postal code.
  nonisolated(unsafe) private static let longNumber =
    #/
    (?<postalCode>
      (?i: \b (?: zip(?:\ code)? | postal\ code | postcode | plz | postleitzahl | cep | cp
        | code\ postal | código\ postal ) :? \s )
      | ,\s \p{Lu}{2} ,?\s
    )?
    (?<digits> [1-9][0-9]{4,} )
    (?! [0-9\p{L}/-] | [.,][0-9] )
    /#

  /// Main's lookbehind before a long number, which Swift Regex lacks.
  nonisolated(unsafe) private static let partOfNumberOrWord = /[0-9.,\p{L}\/-]/

  nonisolated(unsafe) private static let digitGroups = /\b[1-9][0-9]{0,2}(?: [0-9]{3})+\b/
  nonisolated(unsafe) private static let numberThenWord = /([0-9])[ \t]+(?=[\p{L}\p{Sc}%°])/

  // "log₂ 8" and "= −50" read as one thing each. A line may break before the "=", never after it.
  nonisolated(unsafe) private static let baseThenNumber = /([₀-₉])[ \t]+(?=[0-9(−\-])/
  nonisolated(unsafe) private static let equalsThenNumber =
    /([=≈])[ \t]+(?=[−\-]?(?:\p{Lu}{0,2}\p{Sc}[ \u{00A0}]?)?[0-9])/

  /// Numbers and the operations between them: "150 − 200", "80 × R$ 20", "20 € − 5 €",
  /// "50円 × 3", "5x + 7", "(3 + 4) ÷ 2".
  nonisolated(unsafe) private static let calculation =
    /[0-9][0-9\p{No}⁻.,\/%]*(?:\p{L}(?!\p{L})\p{No}*)?(?:\u{00A0}[%\p{Sc}])?\)*(?:[ \u{00A0}][−–+×÷·:\/\-] [(−%\-]*(?:\p{Lu}{0,2}\p{Sc}[ \u{00A0}]?)?[0-9][0-9\p{No}⁻.,\/%]*(?:\p{L}(?!\p{L})\p{No}*)?(?:\u{00A0}[%\p{Sc}])?\)*)*/

  /// A line can break after a hyphen or an en dash even before a no-break space, so a word joiner
  /// holds them.
  nonisolated(unsafe) private static let dashBeforeGap = /([–\-])\u{00A0}/

  /// A longer calculation breaks at its operations: whole, large text could make it wider than a
  /// phone.
  private static let longestWholeCalculation = 20

  private static func keepingCalculationWhole(_ calculation: String) -> String {
    guard calculation.count <= longestWholeCalculation else {
      return calculation
    }

    return
      calculation
      .replacing(" ", with: "\u{00A0}")
      .replacing(dashBeforeGap) { "\($0.output.1)\u{2060}\u{00A0}" }
  }

  nonisolated(unsafe) private static let startsWithWord = /^[\p{L}%°]/

  nonisolated(unsafe) private static let startsWithAmount =
    /^[−\-]?(?:\p{Lu}{0,2}\p{Sc}[ \u{00A0}]?)?[0-9]/

  nonisolated(unsafe) private static let currencyThenNumber =
    /(\p{Lu}{0,2}\p{Sc})[ \u{00A0}](?=[0-9])/
}
