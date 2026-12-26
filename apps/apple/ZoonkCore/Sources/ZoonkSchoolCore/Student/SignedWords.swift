import Foundation
import ZoonkCore

/// What's sent to a country's sign language translator, as the web's `signed-words.ts` writes it:
/// words of ours, from the data and never from the screen, where a child writes too.
public enum SignedWords {
  private static let marks: [(NSRegularExpression, String)] = [
    (#"\\[dt]?frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}"#, "$1/$2"),
    (#"\\(?:times|cdot)(?![a-zA-Z])"#, " x "),
    (#"\\div(?![a-zA-Z])"#, " ÷ "),
    (#"\\(?:text|mathrm|operatorname)\s*\{([^{}]*)\}"#, "$1"),
    (#"\\(?:left|right|,|;|!|quad)"#, " "),
    (#"[{}]|\\(?=[%$ ])"#, ""),
  ].map { (try! NSRegularExpression(pattern: $0), $1) }

  /// Everything said, one part to a line, or nil for nothing. `plain` takes a line's own marks away.
  public static func join(_ parts: [String?], plain: (String) -> String) -> String? {
    let said = parts.compactMap(\.self).flatMap(RichTextBlock.parse).flatMap { block -> [String] in
      switch block {
      case .paragraph(let lines): lines
      case .list(let items, _): items
      case .table, .code: []
      }
    }
    .map { line in
      LessonMathSegment.split(line).map { $0.kind == .text ? plain($0.text) : formula($0.text) }
        .joined()
    }
    .filter { !$0.isEmpty }

    return said.isEmpty ? nil : said.joined(separator: "\n")
  }

  /// A formula as digits. The translator signs "1/4" as a fraction and "um quarto" as a bedroom, so
  /// it never gets the words a screen reader would say.
  public static func formula(_ latex: String) -> String {
    marks.reduce(latex) { text, mark in
      mark.0.stringByReplacingMatches(
        in: text, range: NSRange(text.startIndex..., in: text), withTemplate: mark.1)
    }
    .split(whereSeparator: \.isWhitespace).joined(separator: " ")
  }

  private static let tops = [
    "cinco": 5, "dez": 10, "dois": 2, "nove": 9, "oito": 8, "onze": 11, "quatro": 4, "seis": 6,
    "sete": 7, "três": 3, "um": 1,
  ]
  private static let parts = [
    "centésimo": 100, "décimo": 10, "meio": 2, "milésimo": 1000, "nono": 9, "oitavo": 8,
    "quarto": 4, "quinto": 5, "sexto": 6, "sétimo": 7, "terço": 3,
  ]
  private static let written = try! NSRegularExpression(
    pattern: "(?<!\\p{L})(\(tops.keys.sorted().joined(separator: "|"))) +"
      + "(\(parts.keys.sorted().joined(separator: "|")))(s?)(?!\\p{L})",
    options: .caseInsensitive)

  /// "Dois terços" as "2/3", only for mathematics: Brazil's translator signs "um quarto" as a
  /// bedroom. Said of one it's singular and of more it's plural, so "um quartos" is nobody's fraction
  /// and stays.
  public static func fractions(in words: String) -> String {
    var words = words

    for match in written.matches(in: words, range: NSRange(words.startIndex..., in: words))
      .reversed()
    {
      let said = (1...3).map { index in
        Range(match.range(at: index), in: words).map { words[$0].lowercased() } ?? ""
      }

      guard let top = tops[said[0]], let part = parts[said[1]], (top == 1) == said[2].isEmpty,
        let range = Range(match.range, in: words)
      else {
        continue
      }

      words.replaceSubrange(range, with: "\(top)/\(part)")
    }

    return words
  }
}
