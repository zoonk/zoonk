import Foundation

public struct CodeOutputRow: Identifiable, Sendable {
  public let id: Int
  public let expected: String?
  public let printed: String?
  public let matches: Bool?
  public let expectedRange: Range<Int>?
  public let printedRange: Range<Int>?

  public static func compare(expected: String, output: String?) -> [Self] {
    let wanted = lines(expected)
    let actual = output.map(lines) ?? []
    return (0..<max(wanted.count, actual.count)).map { index in
      let target = wanted.indices.contains(index) ? wanted[index] : nil
      let printed = actual.indices.contains(index) ? actual[index] : nil
      let matches = output.map { _ in
        if let target, let printed { return target.isSameProgram(as: printed) }
        return false
      }
      let left = (target ?? "").unicodeScalars
      let right = (printed ?? "").unicodeScalars
      let prefix = zip(left, right).prefix { $0 == $1 }.count
      let suffix = zip(left.dropFirst(prefix).reversed(), right.dropFirst(prefix).reversed())
        .prefix { $0 == $1 }.count
      func difference(_ count: Int) -> Range<Int>? {
        guard matches == false, count > prefix + suffix else { return nil }
        return prefix..<(count - suffix)
      }
      return Self(
        id: index + 1, expected: target, printed: printed, matches: matches,
        expectedRange: difference(left.count), printedRange: difference(right.count))
    }
  }

  private static func lines(_ text: String) -> [String] {
    let normalized = normalize(text)
    return normalized.isEmpty
      ? []
      : normalized.unicodeScalars.split(separator: "\n", omittingEmptySubsequences: false).map(
        String.init)
  }

  public static func sameOutput(_ first: String, _ second: String) -> Bool {
    normalize(first).isSameProgram(as: normalize(second))
  }

  public static func isBlank(_ output: String) -> Bool {
    output.unicodeScalars.allSatisfy(javaScriptSpace.contains)
  }

  /// Core's `normalizeProgramOutput`, with JavaScript's line ends and `trim`, whose whitespace
  /// isn't Foundation's.
  private static func normalize(_ output: String) -> String {
    output.replacingOccurrences(
      of: "[\\t ]+(?=[\\n\\r\\u2028\\u2029]|\\z)", with: "", options: .regularExpression
    )
    .trimmingCharacters(in: javaScriptSpace)
  }

  private static let javaScriptSpace = CharacterSet(
    charactersIn:
      "\t\n\u{0B}\u{0C}\r \u{A0}\u{1680}\u{2028}\u{2029}\u{202F}\u{205F}\u{3000}\u{FEFF}"
  )
  .union(CharacterSet(charactersIn: "\u{2000}"..."\u{200A}"))
}
