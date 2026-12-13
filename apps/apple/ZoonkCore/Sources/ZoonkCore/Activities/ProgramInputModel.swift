import Foundation

/// The lines a code runner's or tracer's program reads, one per typed line, as core's
/// `program-input.ts` defines them.
public enum ProgramInput {
  /// What a learner's run may send, as core's `programInputSchema` takes it.
  public static let maxLines = 100
  public static let maxLineLength = 1000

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

  /// A field's text as the lines a run sends: each line as typed, cut to what a run may send.
  /// The server counts a line's length in UTF-16 units, as JavaScript does.
  public static func lines(_ text: String) -> [String] {
    text.split(omittingEmptySubsequences: false, whereSeparator: \.isNewline)
      .prefix(maxLines)
      .map { String(decoding: $0.utf16.prefix(maxLineLength), as: UTF16.self) }
  }

  /// The lines a run sends for what the field holds: blank lines at the end, such as a Return
  /// pressed after the last line, leave the activity's own lines.
  public static func runLines(_ lines: [String], activity: [String]) -> [String] {
    EditorSource.sameInput(withoutTrailingBlanks(lines), withoutTrailingBlanks(activity))
      ? activity : lines
  }

  private static func withoutTrailingBlanks(_ lines: [String]) -> [String] {
    var lines = lines

    while lines.last?.isEmpty == true {
      lines.removeLast()
    }

    return lines
  }

  public static func text(_ lines: [String]) -> String {
    lines.joined(separator: "\n")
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
