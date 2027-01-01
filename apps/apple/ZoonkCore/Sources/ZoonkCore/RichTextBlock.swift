import Foundation

/// A line of rich text as drawn, and what VoiceOver says for it when that differs, such as a
/// formula in words ("1 over 4").
public struct RichInline {
  public var text: AttributedString
  public var spoken: String?
  /// A text that is one code block, such as an option that is a program: a view with room draws it
  /// as a `CodeSnippet`, and `text` reads it on one line.
  public var snippet: FencedCode?

  public init(text: AttributedString, spoken: String? = nil, snippet: FencedCode? = nil) {
    self.text = text
    self.spoken = spoken
    self.snippet = snippet
  }

  /// For a label or an announcement.
  public var said: String {
    spoken ?? String(text.characters)
  }

  public static func + (lhs: RichInline, rhs: RichInline) -> RichInline {
    RichInline(
      text: lhs.text + rhs.text,
      spoken: lhs.spoken == nil && rhs.spoken == nil ? nil : lhs.said + rhs.said)
  }

  public static func += (lhs: inout RichInline, rhs: RichInline) {
    lhs = lhs + rhs
  }
}

public enum RichTextBlock: Equatable {
  public enum ColumnAlignment: Equatable {
    case leading
    case center
    case trailing
  }

  case paragraph(lines: [String])
  /// A numbered list starts at its first item's number, as in CommonMark, so steps split by a code
  /// block or an example's frame number on; `start` is nil for bullets.
  case list(items: [String], start: Int?)
  case table(header: [String], alignments: [ColumnAlignment], rows: [[String]])
  case code(FencedCode)

  public var scrollsSideways: Bool {
    switch self {
    case .table, .code: true
    case .paragraph, .list: false
    }
  }

  /// Mirrors main's `parseRichBlocks`. A code block is read before a table, so a `|` line inside one
  /// stays code.
  public static func parse(_ text: String) -> [RichTextBlock] {
    let lines = Self.lines(text)
    var blocks: [RichTextBlock] = []
    var previous: Line?
    var index = 0

    while index < lines.count {
      if let fence = CodeFence.read(lines, at: index) {
        blocks.append(.code(fence.block))
        previous = nil
        index = fence.end
        continue
      }

      if let table = Table(lines: lines, at: index) {
        blocks.append(
          .table(header: table.header, alignments: table.alignments, rows: table.rows))
        previous = nil
        index = table.end
        continue
      }

      let line = Line(lines[index])
      blocks = appending(line, after: previous, to: blocks)
      previous = line
      index += 1
    }

    return blocks
  }

  /// A text with one run of code and tables, as what they are and the words before and after them.
  public struct Split: Equatable {
    public let words: String
    public let figures: String
    public let after: String

    /// As many lines of code as stand under large words on a phone, and how much of one fits there.
    private static let briefLines = 6
    private static let briefCharacters = 40

    /// A prompt or a command, which stands under its words, and never a table or a file someone reads
    /// through.
    public var isBrief: Bool {
      var shown = 0
      for block in RichTextBlock.parse(figures) {
        guard case .code(let fence) = block else { return false }
        for line in fence.code.components(separatedBy: "\n") {
          shown += max(1, (line.utf16.count + Self.briefCharacters - 1) / Self.briefCharacters)
        }
      }
      return shown <= Self.briefLines
    }
  }

  /// Main's `splitAtFigures`. Nil for any other text.
  public static func splitAtFigures(_ text: String) -> Split? {
    let lines = Self.lines(text)
    let figureEnd = { (index: Int) in
      CodeFence.read(lines, at: index)?.end ?? Table(lines: lines, at: index)?.end
    }
    let isBlank = { (index: Int) in lines[index].allSatisfy(\.isWhitespace) }

    guard let start = lines.indices.first(where: { figureEnd($0) != nil }) else { return nil }

    var end = start
    while let next = lines.indices[end...].first(where: { !isBlank($0) }),
      let after = figureEnd(next)
    {
      end = after
    }

    let join = { (part: ArraySlice<String>) in
      part.joined(separator: "\n").trimmingCharacters(in: .whitespacesAndNewlines)
    }
    let split = Split(
      words: join(lines[..<start]), figures: lines[start..<end].joined(separator: "\n"),
      after: join(lines[end...]))

    return split.words.isEmpty || parse(split.after).contains(where: \.scrollsSideways)
      ? nil : split
  }

  public static var orderedItem: Regex<(Substring, Substring, Substring)> {
    /\s*(\d{1,3})[.)]\s+(.+)/
  }

  public static func lines(_ text: String) -> [String] {
    text.replacingOccurrences(of: "\r\n", with: "\n").components(separatedBy: "\n")
  }

  /// The lines `parse` draws as tables.
  public static func tableLines(_ lines: [String]) -> IndexSet {
    var found = IndexSet()
    var index = 0

    while index < lines.count {
      guard let table = Table(lines: lines, at: index) else {
        index += 1
        continue
      }

      found.insert(integersIn: index..<table.end)
      index = table.end
    }

    return found
  }

  public struct Mark: Equatable {
    public let block: Int
    /// The list item it's in; 0 in a paragraph.
    public let item: Int
    public let text: String

    public init(block: Int, item: Int, text: String) {
      self.block = block
      self.item = item
      self.text = text
    }
  }

  /// Main's `markRichBlocks`: the quote is read as one line of the text, list marker and all, and only
  /// the first paragraph or list item that shows it is marked, never code. `shown` turns markup into
  /// what it displays.
  public static func mark(_ quote: String, in blocks: [RichTextBlock], shown: (String) -> String)
    -> Mark?
  {
    let text: String

    switch Line(quote.trimmingCharacters(in: .whitespacesAndNewlines)) {
    case .blank: return nil
    case .item(let item, _): text = shown(item)
    case .text(let line): text = shown(line)
    }

    guard !text.isEmpty else {
      return nil
    }

    for (index, block) in blocks.enumerated() {
      switch block {
      case .paragraph(let lines):
        if let found = displayed(text, in: shown(lines.joined(separator: "\n"))) {
          return Mark(block: index, item: 0, text: found)
        }
      case .list(let items, _):
        for (item, line) in items.enumerated() {
          if let found = displayed(text, in: shown(line)) {
            return Mark(block: index, item: item, text: found)
          }
        }
      case .table, .code:
        break
      }
    }

    return nil
  }

  /// The quote as the text draws it: a calculation keeps its spaces from breaking by what's around it,
  /// so the same words can be spaced differently in the quote and in the text.
  private static func displayed(_ quote: String, in text: String) -> String? {
    let pattern =
      quote
      .split { " \u{00A0}\u{2060}".contains($0) }
      .map { NSRegularExpression.escapedPattern(for: String($0)) }
      .joined(separator: "[ \u{00A0}\u{2060}]+")

    return text.range(of: pattern, options: .regularExpression).map { String(text[$0]) }
  }

  private static func appending(_ line: Line, after previous: Line?, to blocks: [RichTextBlock])
    -> [RichTextBlock]
  {
    var blocks = blocks

    switch (line, blocks.last, previous) {
    case (.blank, _, _):
      break
    case (.item(let text, let number), .list(let items, let start)?, .item?)
    where (number == nil) == (start == nil):
      blocks[blocks.count - 1] = .list(items: items + [text], start: start)
    case (.item(let text, let number), _, _):
      blocks.append(.list(items: [text], start: number))
    case (.text(let text), .paragraph(let lines)?, .text?):
      blocks[blocks.count - 1] = .paragraph(lines: lines + [text])
    case (.text(let text), _, _):
      blocks.append(.paragraph(lines: [text]))
    }

    return blocks
  }

  private enum Line {
    case blank
    case item(String, number: Int?)
    case text(String)

    init(_ line: String) {
      if let match = line.wholeMatch(of: /\s*[-*•]\s+(.+)/) {
        self = .item(String(match.output.1), number: nil)
      } else if let match = line.wholeMatch(of: RichTextBlock.orderedItem) {
        self = .item(String(match.output.2), number: Int(match.output.1))
      } else {
        let trimmed = line.trimmingCharacters(in: .whitespaces)
        self = trimmed.isEmpty ? .blank : .text(trimmed)
      }
    }
  }

  private struct Table {
    let header: [String]
    let alignments: [ColumnAlignment]
    let rows: [[String]]
    let end: Int

    init?(lines: [String], at index: Int) {
      guard index + 1 < lines.count, lines[index].contains("|"), lines[index + 1].contains("|")
      else {
        return nil
      }

      let header = Self.cells(lines[index])
      let delimiter = Self.cells(lines[index + 1])

      guard header.count == delimiter.count,
        delimiter.allSatisfy({ $0.wholeMatch(of: /:?-+:?/) != nil })
      else {
        return nil
      }

      var end = index + 2

      while end < lines.count, lines[end].contains("|") {
        end += 1
      }

      self.header = header
      self.alignments = delimiter.map(Self.alignment)
      self.rows = lines[(index + 2)..<end].map { line in
        let cells = Self.cells(line)
        return header.indices.map { $0 < cells.count ? cells[$0] : "" }
      }
      self.end = end
    }

    private static func alignment(_ delimiter: String) -> ColumnAlignment {
      switch (delimiter.hasPrefix(":"), delimiter.hasSuffix(":")) {
      case (true, true): .center
      case (false, true): .trailing
      default: .leading
      }
    }

    private static func cells(_ line: String) -> [String] {
      var row = line.trimmingCharacters(in: .whitespaces)

      if row.hasPrefix("|") { row.removeFirst() }
      if row.hasSuffix("|"), !row.hasSuffix("\\|") { row.removeLast() }

      return row.replacingOccurrences(of: "\\|", with: "\u{FFFC}")
        .components(separatedBy: "|")
        .map {
          $0.replacingOccurrences(of: "\u{FFFC}", with: "|").trimmingCharacters(in: .whitespaces)
        }
    }
  }
}
