import Foundation

/// A program's printed output as core compares it (`normalizeProgramOutput`).
public enum ProgramOutput {
  /// Trailing spaces and blank lines don't count, and the rest compares byte for byte, so "é"
  /// printed as one character isn't "e" with an accent.
  public static func same(_ first: String, _ second: String) -> Bool {
    normalize(first).isSameProgram(as: normalize(second))
  }

  public static func isBlank(_ output: String) -> Bool {
    output.unicodeScalars.allSatisfy(javaScriptSpace.contains)
  }

  /// The expected lines a run printed in their place, counted from 1: a run that matches one more
  /// is progress.
  public static func matchedLines(expected: String, output: String) -> Set<Int> {
    let printed = lines(output)
    return Set(
      lines(expected).enumerated().compactMap { index, line in
        printed.indices.contains(index) && printed[index].isSameProgram(as: line)
          ? index + 1 : nil
      })
  }

  /// A line of the program's screen: what a run printed there, and what the exercise asks for.
  public struct ScreenLine: Equatable, Sendable {
    public let expected: String?
    public let printed: String?

    public var isRight: Bool {
      if let expected, let printed { return printed.isSameProgram(as: expected) }
      return false
    }
  }

  /// `expected` is nil where the program has nothing to match, and `output` until it has run.
  public static func screenLines(expected: String?, output: String?) -> [ScreenLine] {
    let wanted = expected.map(lines) ?? []
    let printed = output.map { expected == nil ? shownLines($0) : lines($0) } ?? []

    return (0..<max(wanted.count, printed.count)).map { index in
      ScreenLine(
        expected: wanted.indices.contains(index) ? wanted[index] : nil,
        printed: printed.indices.contains(index) ? printed[index] : nil)
    }
  }

  private static func shownLines(_ output: String) -> [String] {
    var lines = output.split(omittingEmptySubsequences: false, whereSeparator: \.isNewline)
      .map(String.init)
    if lines.last?.isEmpty == true { lines.removeLast() }
    return lines
  }

  /// Printed lines land one after another, all within a second.
  public static func printPace(_ count: Int) -> Double {
    count == 0 ? 0 : min(0.16, 1 / Double(count))
  }

  static func lines(_ text: String) -> [String] {
    let normalized = normalize(text)
    return normalized.isEmpty
      ? []
      : normalized.unicodeScalars.split(separator: "\n", omittingEmptySubsequences: false)
        .map(String.init)
  }

  /// With JavaScript's line ends and `trim`, whose whitespace isn't Foundation's.
  private static func normalize(_ output: String) -> String {
    output.replacingOccurrences(
      of: "[\\t ]+(?=[\\n\\r\\u2028\\u2029]|\\z)", with: "", options: .regularExpression
    )
    .trimmingCharacters(in: javaScriptSpace)
  }

  /// JavaScript's `\s`.
  public static let javaScriptSpace = CharacterSet(
    charactersIn:
      "\t\n\u{0B}\u{0C}\r \u{A0}\u{1680}\u{2028}\u{2029}\u{202F}\u{205F}\u{3000}\u{FEFF}"
  )
  .union(CharacterSet(charactersIn: "\u{2000}"..."\u{200A}"))
}
