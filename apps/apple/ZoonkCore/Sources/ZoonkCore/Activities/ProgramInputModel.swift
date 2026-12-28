import Foundation

/// The lines a code runner's or tracer's program reads, one per typed line, as core's
/// `program-input.ts` defines them.
public enum ProgramInput {
  /// Core's `READ_CALLS`, with JavaScript's ASCII `\w`.
  private static let readCalls: [String: NSRegularExpression] = [
    "javascript": try! NSRegularExpression(pattern: #"(?<![A-Za-z0-9_$.])prompt\s*\("#),
    "python": try! NSRegularExpression(pattern: #"(?<![A-Za-z0-9_.])input\s*\("#),
  ]

  /// Core's `STRINGS` and `COMMENTS`: a read call written in a string or a comment reads nothing.
  private static let strings = try! NSRegularExpression(
    pattern: #""(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`"#)
  private static let comments: [String: NSRegularExpression] = [
    "javascript": try! NSRegularExpression(pattern: #"//.*"#),
    "python": try! NSRegularExpression(pattern: #"#.*"#),
  ]

  private static func replacing(
    _ regex: NSRegularExpression?, in text: String, with template: String
  )
    -> String
  {
    guard let regex else { return text }
    return regex.stringByReplacingMatches(
      in: text, range: NSRange(text.startIndex..., in: text), withTemplate: template)
  }

  /// Core's `inputReadByStep`: how many input lines the program has read once each trace step's
  /// line has run. Each `input(` (Python) or `prompt(` (JavaScript) on a line, outside its strings
  /// and comments, reads one, and the
  /// checker holds a trace to what the program really read.
  public static func readByStep(code: String, language: String, lines traced: [Int]) -> [Int] {
    guard let calls = readCalls[language] else {
      return traced.map { _ in 0 }
    }

    let lines = code.components(separatedBy: "\n")
    var total = 0

    return traced.map { line in
      let source = lines.indices.contains(line - 1) ? lines[line - 1] : ""
      let text = replacing(
        comments[language], in: replacing(strings, in: source, with: "\"\""), with: "")
      total += calls.numberOfMatches(in: text, range: NSRange(text.startIndex..., in: text))
      return total
    }
  }

}

/// Where a tracer's input line is at the step shown.
public enum ProgramInputMark: Equatable, Sendable {
  case unread, readNow, read

  /// `readNow` is the lines the step's own line read; every line before them was read earlier.
  public static func marks(count: Int, readNow: Range<Int>) -> [Self] {
    (0..<count).map { index in
      index < readNow.lowerBound ? .read : readNow.contains(index) ? .readNow : .unread
    }
  }
}
