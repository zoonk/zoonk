import Foundation

extension String {
  /// The same text with its Japanese or Chinese words whole. A beginner's line has spaces between
  /// them, and a line still breaks inside them, since both languages allow it anywhere. A run longer
  /// than a word is a clause nobody spaced, which has to wrap inside.
  public var keepingWordsWhole: String {
    guard range(of: Self.spacedWords, options: .regularExpression) != nil else { return self }

    let whole = NSMutableString(string: self)

    for run in Self.shortRun.matches(in: self, range: NSRange(location: 0, length: whole.length))
      .reversed()
    {
      let word = whole.substring(with: run.range)
      whole.replaceCharacters(
        in: run.range, with: word.map(String.init).joined(separator: LineBreaks.wordJoiner))
    }

    return whole as String
  }

  /// Whether a reader of Latin letters reads this text as it is: "čaj" yes, "чај" and "茶" no.
  public var isWrittenInLatin: Bool {
    range(of: #"[\p{L}&&[^\p{Latin}]]"#, options: .regularExpression) == nil
  }

  private static let unspacedLetter = #"[\p{Han}\p{Hiragana}\p{Katakana}ー々]"#
  private static let spacedWords = "\(unspacedLetter)[、，。]?\\s+\(unspacedLetter)"
  private static let shortRun = try! NSRegularExpression(
    pattern: "(?<!\(unspacedLetter))\(unspacedLetter){2,12}(?!\(unspacedLetter))")
}
