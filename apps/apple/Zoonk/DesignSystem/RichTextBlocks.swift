import SwiftUI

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

/// Main's `RichTable`: a panel with a filled header row and a rule over every other row. Numbers in
/// trailing or centered columns, their headers included, line up on their digits.
struct RichTable: View {
  let header: [String]
  let alignments: [RichTextBlock.ColumnAlignment]
  let rows: [[String]]
  let inline: (String) -> RichInline

  /// Main's `p-2`, and `ps-4`/`pe-4` at the table's edges.
  private let cellPadding: CGFloat = 8
  private let edgePadding: CGFloat = 16

  var body: some View {
    TableScroll(columns: header.count) { cells }
      .clipShape(.rect(cornerRadius: Radius.xl, style: .continuous))
      .panel()
  }

  private var cells: some View {
    Grid(alignment: .topLeading, horizontalSpacing: 0, verticalSpacing: 0) {
      GridRow {
        ForEach(Array(header.enumerated()), id: \.offset) { index, cell in
          self.cell(cell, column: index, style: .body.weight(.semibold))
            .gridColumnAlignment(alignments[index].horizontal)
            .tableHeader()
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
    .tableHeaderBand()
  }

  private func cell(_ markup: String, column: Int, style: TypeStyle) -> some View {
    RichInlineText(inline(markup))
      .typeStyle(alignments[column] == .leading ? style : style.monospacedDigit())
      .fixedSize(horizontal: false, vertical: true)
      .padding(.vertical, cellPadding)
      .padding(.leading, column == 0 ? edgePadding : cellPadding)
      .padding(.trailing, column == header.count - 1 ? edgePadding : cellPadding)
  }
}

/// A table's columns share its width, and it scrolls sideways only when one would get narrower than
/// a short word.
struct TableScroll<Cells: View>: View {
  @ScaledMetric(relativeTo: .subheadline) private var minimumColumnWidth = 88
  @State private var visibleWidth: CGFloat?

  let columns: Int
  @ViewBuilder let cells: Cells

  private static var columnGap: CGFloat { 16 }

  var body: some View {
    Group {
      if let visibleWidth, visibleWidth < narrowestWidth {
        ViewThatFits(in: .horizontal) {
          cells
          HorizontalScroll(keyboardScroll: true) {
            cells
              .frame(width: narrowestWidth, alignment: .leading)
              .fixedSize(horizontal: false, vertical: true)
          }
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
  }

  private var narrowestWidth: CGFloat {
    CGFloat(columns) * minimumColumnWidth + CGFloat(columns + 1) * Self.columnGap
  }
}

extension View {
  /// A cell of the row a table's band fills.
  func tableHeader() -> some View {
    background {
      GeometryReader {
        Color.clear.preference(key: HeaderHeight.self, value: $0.size.height)
      }
    }
  }

  /// A row's cells are as tall as their own lines, so the header's fill spans its tallest cell.
  func tableHeaderBand() -> some View {
    backgroundPreferenceValue(HeaderHeight.self) { height in
      Color.muted
        .frame(height: height)
        .frame(maxHeight: .infinity, alignment: .top)
    }
  }
}

private struct HeaderHeight: PreferenceKey {
  static let defaultValue: CGFloat = 0

  static func reduce(value: inout CGFloat, nextValue: () -> CGFloat) {
    value = max(value, nextValue())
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
