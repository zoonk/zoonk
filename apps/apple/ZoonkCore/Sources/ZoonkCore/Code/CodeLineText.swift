import CoreGraphics
import Foundation

/// Main's `indentStep`: how wide one column of indentation is drawn in code whose deepest line is
/// `deepest` columns in, on lines `width` wide. A character's width, narrowed only when the deepest
/// line would leave less than `codeRoom` columns for its code (large text on a phone), so every
/// level keeps its own depth and a short word never splits. Below that, the indentation still gets
/// a third of the width.
public enum CodeIndent {
  public static let continuation: CGFloat = 2
  public static let codeRoom: CGFloat = 10

  public static func step(deepest: Int, column: CGFloat, across width: CGFloat?) -> CGFloat {
    guard let width, width.isFinite, width > 0, deepest > 0, column > 0 else {
      return column
    }

    let room = max(width - codeRoom * column, width / 3)
    return min(column, room / CGFloat(deepest))
  }

  public static func rows(indent: Int, step: CGFloat, column: CGFloat) -> CGFloat {
    CGFloat(indent) * step + continuation * column
  }
}

/// A line of code as drawn: its indentation in columns, then its runs, each tab reaching the next
/// of main's 4-column stops.
public struct CodeLineText {
  public static let tabSize = 4

  public let indent: Int
  public let runs: [CodeHighlight.Token]
  /// As written, for VoiceOver.
  public let written: String

  public init(_ tokens: [CodeHighlight.Token]) {
    var column = 0
    var expanded: [CodeHighlight.Token] = []

    for token in tokens {
      var text = ""

      for character in token.text {
        if character == "\t" {
          let spaces = Self.tabSize - column % Self.tabSize
          text += String(repeating: " ", count: spaces)
          column += spaces
        } else {
          text.append(character)
          column += 1
        }
      }

      var run = token
      run.text = text
      expanded.append(run)
    }

    var indent = 0

    while let first = expanded.first, first.gap == nil, first.text.first == " " {
      let spaces = first.text.prefix { $0 == " " }.count
      indent += spaces
      expanded[0].text.removeFirst(spaces)

      if expanded[0].text.isEmpty {
        expanded.removeFirst()
      }
    }

    self.indent = indent
    self.runs = expanded
    self.written = tokens.map(\.text).joined()
  }
}
