import Foundation

/// Main's `readCommands`: a line of what someone types in a terminal.
public struct CommandLine: Equatable, Sendable {
  /// Starts a command, as opposed to going on with the one above or saying what it's for.
  public let isStart: Bool
  public let text: String

  public init(isStart: Bool, text: String) {
    self.isStart = isStart
    self.text = text
  }

  /// Nil for a shell's own program.
  public static func read(_ code: String) -> [CommandLine]? {
    guard !code.contains(scriptPattern) else { return nil }

    var heredoc: String?
    var quote: Character?
    var goesOn = false

    return code.components(separatedBy: "\n").map { text in
      let trimmed = text.trimmingCharacters(in: .whitespaces)
      let isComment = trimmed.hasPrefix("#")
      let isStart = !goesOn && !trimmed.isEmpty && !isComment

      if goesOn || !isComment {
        if let end = heredoc {
          heredoc = trimmed == end ? nil : end
        } else {
          quote = openQuote(in: text, from: quote)
          heredoc =
            quote == nil ? text.firstMatch(of: heredocPattern).map { String($0.output.1) } : nil
        }
        goesOn = heredoc != nil || quote != nil || text.hasSuffix("\\")
      }

      return CommandLine(isStart: isStart, text: text)
    }
  }

  private static func openQuote(in line: String, from quote: Character?) -> Character? {
    var open = quote
    var isEscaped = false

    for character in line {
      if isEscaped {
        isEscaped = false
      } else if character == "\\", open != "'" {
        isEscaped = true
      } else if open == nil, character == "\"" || character == "'" {
        open = character
      } else if character == open {
        open = nil
      }
    }

    return open
  }

  // Regex isn't Sendable, but these are built once and never mutated: matching only reads them.
  nonisolated(unsafe) private static let scriptPattern =
    /^#!|^\s*(?:case|for|function|if|select|until|while)\b|^\s*[\w\-]+\s*\(\)\s*(?:\{|$)/
    .anchorsMatchLineEndings().wordBoundaryKind(.simple)
  nonisolated(unsafe) private static let heredocPattern = /(?:^|[^<])<<-?\s*["']?(\w+)["']?/
}
