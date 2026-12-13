import SwiftUI

/// A line of rich text as drawn, and what VoiceOver says for it when that differs, such as a
/// formula in words ("1 over 4").
struct RichInline {
  var text: AttributedString
  var spoken: String? = nil
  /// A text that is one code block, such as an option that is a program: a view with room draws it
  /// as a `CodeSnippet`, and `text` reads it on one line.
  var snippet: CodeFence? = nil

  /// For a label or an announcement.
  var said: String {
    spoken ?? String(text.characters)
  }

  static func + (lhs: RichInline, rhs: RichInline) -> RichInline {
    RichInline(
      text: lhs.text + rhs.text,
      spoken: lhs.spoken == nil && rhs.spoken == nil ? nil : lhs.said + rhs.said)
  }

  static func += (lhs: inout RichInline, rhs: RichInline) {
    lhs = lhs + rhs
  }

  /// For quoting it inside another `Text`, which drops a quoted Text's own label: draw it, then
  /// give the whole line a label that quotes it spoken.
  func quoted(spoken: Bool, legibility: LegibilityWeight?) -> Text {
    spoken ? Text(verbatim: said) : Text(text, legibility: legibility)
  }
}

extension RichInline {
  /// Localizing the values themselves would parse their Markdown again, even a learner's literal answer.
  init(
    localized resource: LocalizedStringResource, inserting values: [RichInline],
    styleLabel: ((inout AttributedString) -> Void)? = nil
  ) {
    var options = AttributedString.LocalizationOptions()
    options.applyReplacementIndexAttribute = true
    options.replacements = values.map { _ in "…" }
    let line = AttributedString(localized: resource, options: options)

    self.init(text: AttributedString())
    for (index, range) in line.runs[\.replacementIndex] {
      if let index {
        self += values[index - 1]
      } else {
        var label = AttributedString(line[range])
        styleLabel?(&label)
        self += RichInline(text: label)
      }
    }
  }
}

extension Text {
  init(_ inline: RichInline, legibility: LegibilityWeight?) {
    let text = Text(inline.text, legibility: legibility)
    self = inline.spoken.map { text.accessibilityLabel($0) } ?? text
  }
}

/// Anything beyond paragraphs, lists, GFM tables and fenced code blocks stays text, so a stray
/// marker never changes a screen's layout.
struct RichTextBlocks: View {
  let text: String
  /// A quote of the text, in its markup, to highlight where it first shows.
  let mark: String?
  let marks: RichTextMarks?
  /// For the words only, as main's heading holds a question's paragraphs and not its code.
  let wordTraits: AccessibilityTraits
  let inline: (String) -> RichInline

  init(
    _ text: String, mark: String? = nil, marks: RichTextMarks? = nil,
    wordTraits: AccessibilityTraits = [], inline: @escaping (String) -> RichInline
  ) {
    self.text = text
    self.mark = mark
    self.marks = marks
    self.wordTraits = wordTraits
    self.inline = inline
  }

  var body: some View {
    let blocks = RichTextBlock.parse(text)
    let shown = { (markup: String) in String(inline(markup).text.characters) }
    let marked = mark.flatMap { RichTextBlock.mark($0, in: blocks, shown: shown) }
    let underlined = marks?.underline.flatMap { RichTextBlock.mark($0, in: blocks, shown: shown) }

    VStack(alignment: .leading, spacing: 12) {
      ForEach(Array(blocks.enumerated()), id: \.offset) { index, block in
        let mark = marked?.block == index ? marked : nil
        let underline = underlined?.block == index ? underlined : nil

        switch block {
        case .paragraph(let lines):
          line(inline(lines.joined(separator: "\n")), mark: mark, underline: underline)
            .accessibilityAddTraits(wordTraits)
        case .list(let items, let start):
          list(items, start: start, mark: mark, underline: underline)
            .accessibilityAddTraits(wordTraits)
        case .table(let header, let alignments, let rows):
          RichTable(header: header, alignments: alignments, rows: rows, inline: inline)
        case .code(let code, let language):
          CodeBlock(code: code, language: language)
        }
      }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
  }

  private func list(
    _ items: [String], start: Int?, mark: RichTextBlock.Mark?, underline: RichTextBlock.Mark?
  ) -> some View {
    VStack(alignment: .leading, spacing: 6) {
      ForEach(Array(items.enumerated()), id: \.offset) { index, item in
        HStack(alignment: .firstTextBaseline, spacing: 8) {
          Text(start.map { "\($0 + index)." } ?? "•")
            .monospacedDigit()
            .accessibilityHidden(start == nil)

          line(
            inline(item), mark: mark?.item == index ? mark : nil,
            underline: underline?.item == index ? underline : nil)
        }
        .accessibilityElement(children: .combine)
      }
    }
  }

  private func line(
    _ inline: RichInline, mark: RichTextBlock.Mark?, underline: RichTextBlock.Mark?
  ) -> some View {
    RichInlineText(
      highlighting(inline, mark), underline: underline?.text,
      highlightsTerms: marks?.highlightsTerms == true
    )
    .fixedSize(horizontal: false, vertical: true)
  }

  private func highlighting(_ inline: RichInline, _ mark: RichTextBlock.Mark?) -> RichInline {
    guard let mark, let range = inline.text.range(of: mark.text) else {
      return inline
    }

    var marked = inline
    marked.text[range].backgroundColor = .warning.opacity(0.15)
    return marked
  }
}

/// Main's `RichTable`: a panel with a filled header row and a rule over every other row. The columns
/// share the width the way an HTML table's do, their cells wrapping, and the table scrolls sideways
/// inside the panel only when a column would get narrower than a short word. Numbers in trailing or
/// centered columns, their headers included, line up on their digits.
private struct RichTable: View {
  let header: [String]
  let alignments: [RichTextBlock.ColumnAlignment]
  let rows: [[String]]
  let inline: (String) -> RichInline

  @ScaledMetric(relativeTo: .subheadline) private var minimumColumnWidth = 88
  @State private var visibleWidth: CGFloat?

  /// Main's `p-2`, and `ps-4`/`pe-4` at the table's edges.
  private let cellPadding: CGFloat = 8
  private let edgePadding: CGFloat = 16

  var body: some View {
    Group {
      if let visibleWidth, visibleWidth < narrowestWidth {
        HorizontalScroll {
          cells
            .frame(width: narrowestWidth, alignment: .leading)
            .fixedSize(horizontal: false, vertical: true)
        }
      } else {
        cells
      }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .onGeometryChange(for: CGFloat.self) {
      $0.size.width
    } action: {
      visibleWidth = $0
    }
    .clipShape(.rect(cornerRadius: Radius.xl, style: .continuous))
    .panel()
  }

  private var cells: some View {
    Grid(alignment: .topLeading, horizontalSpacing: 0, verticalSpacing: 0) {
      GridRow {
        ForEach(Array(header.enumerated()), id: \.offset) { index, cell in
          self.cell(cell, column: index, style: .body.weight(.semibold))
            .gridColumnAlignment(alignments[index].horizontal)
            .background {
              GeometryReader {
                Color.clear.preference(key: HeaderHeight.self, value: $0.size.height)
              }
            }
        }
      }

      ForEach(Array(rows.enumerated()), id: \.offset) { _, row in
        Divider()

        GridRow {
          ForEach(Array(row.enumerated()), id: \.offset) { index, cell in
            self.cell(cell, column: index, style: .body)
          }
        }
      }
    }
    // A row's cells are as tall as their own lines, so the header's fill spans its tallest cell.
    .backgroundPreferenceValue(HeaderHeight.self) { height in
      Color.muted
        .frame(height: height)
        .frame(maxHeight: .infinity, alignment: .top)
    }
  }

  private func cell(_ markup: String, column: Int, style: TypeStyle) -> some View {
    RichInlineText(inline(markup))
      .typeStyle(alignments[column] == .leading ? style : style.monospacedDigit())
      .fixedSize(horizontal: false, vertical: true)
      .padding(.vertical, cellPadding)
      .padding(.leading, column == 0 ? edgePadding : cellPadding)
      .padding(.trailing, column == header.count - 1 ? edgePadding : cellPadding)
  }

  private var narrowestWidth: CGFloat {
    let columns = CGFloat(header.count)
    return columns * minimumColumnWidth + (columns + 1) * 2 * cellPadding
  }
}

private struct HeaderHeight: PreferenceKey {
  static let defaultValue: CGFloat = 0

  static func reduce(value: inout CGFloat, nextValue: () -> CGFloat) {
    value = max(value, nextValue())
  }
}

enum RichTextBlock: Equatable {
  enum ColumnAlignment: Equatable {
    case leading
    case center
    case trailing
  }

  case paragraph(lines: [String])
  /// A numbered list starts at its first item's number, as in CommonMark, so steps split by a code
  /// block or an example's frame number on; `start` is nil for bullets.
  case list(items: [String], start: Int?)
  case table(header: [String], alignments: [ColumnAlignment], rows: [[String]])
  case code(code: String, language: String?)

  var scrollsSideways: Bool {
    switch self {
    case .table, .code: true
    case .paragraph, .list: false
    }
  }

  /// Mirrors main's `parseRichBlocks`. A code block is read before a table, so a `|` line inside one
  /// stays code.
  static func parse(_ text: String) -> [RichTextBlock] {
    let lines = Self.lines(text)
    var blocks: [RichTextBlock] = []
    var previous: Line?
    var index = 0

    while index < lines.count {
      if let fence = CodeFence.read(lines, at: index) {
        blocks.append(.code(code: fence.code, language: fence.language))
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

  static var orderedItem: Regex<(Substring, Substring, Substring)> { /\s*(\d{1,3})[.)]\s+(.+)/ }

  static func lines(_ text: String) -> [String] {
    text.replacingOccurrences(of: "\r\n", with: "\n").components(separatedBy: "\n")
  }

  /// The lines `parse` draws as tables.
  static func tableLines(_ lines: [String]) -> IndexSet {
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

  struct Mark: Equatable {
    let block: Int
    /// The list item it's in; 0 in a paragraph.
    let item: Int
    let text: String
  }

  /// Main's `markRichBlocks`: the quote is read as one line of the text, list marker and all, and only
  /// the first paragraph or list item that shows it is marked, never code. `shown` turns markup into
  /// what it displays.
  static func mark(_ quote: String, in blocks: [RichTextBlock], shown: (String) -> String) -> Mark?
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
      case .paragraph(let lines) where shown(lines.joined(separator: "\n")).contains(text):
        return Mark(block: index, item: 0, text: text)
      case .list(let items, _):
        if let item = items.firstIndex(where: { shown($0).contains(text) }) {
          return Mark(block: index, item: item, text: text)
        }
      case .paragraph, .table, .code:
        break
      }
    }

    return nil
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

extension RichTextBlock.ColumnAlignment {
  fileprivate var horizontal: HorizontalAlignment {
    switch self {
    case .leading: .leading
    case .center: .center
    case .trailing: .trailing
    }
  }
}
