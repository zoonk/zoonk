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
