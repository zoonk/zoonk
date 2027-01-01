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
  /// Its code has a button that copies it, for what someone takes to their own editor.
  let canCopy: Bool
  let inline: (String) -> RichInline

  init(
    _ text: String, mark: String? = nil, marks: RichTextMarks? = nil,
    wordTraits: AccessibilityTraits = [], canCopy: Bool = false,
    inline: @escaping (String) -> RichInline
  ) {
    self.text = text
    self.mark = mark
    self.marks = marks
    self.wordTraits = wordTraits
    self.canCopy = canCopy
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
        case .code(let code):
          if output(at: index, in: blocks) == nil {
            CodeBlock(code, output: output(at: index + 1, in: blocks), canCopy: canCopy)
          }
        }
      }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
  }

  /// What a terminal prints goes with the commands right above it.
  private func output(at index: Int, in blocks: [RichTextBlock]) -> String? {
    guard blocks.indices.contains(index), index > 0, case .code(let output) = blocks[index],
      output.isOutput, case .code(let above) = blocks[index - 1], above.commands != nil
    else { return nil }
    return output.code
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
struct RichTable: View {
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
    .clipShape(.rect(cornerRadius: Radius.xl, style: .continuous))
    .panel()
  }

  private var cells: some View {
    TableLayout(columns: header.count) {
      Color.muted
      ForEach(rows.indices, id: \.self) { _ in Divider() }

      ForEach(Array(header.enumerated()), id: \.offset) { index, cell in
        self.cell(cell, column: index, style: .body.weight(.semibold))
      }
      ForEach(Array(rows.joined().enumerated()), id: \.offset) { index, cell in
        self.cell(cell, column: index % header.count, style: .body)
      }
    }
  }

  private func cell(_ markup: String, column: Int, style: TypeStyle) -> some View {
    RichInlineText(inline(markup))
      .typeStyle(alignments[column] == .leading ? style : style.monospacedDigit())
      .fixedSize(horizontal: false, vertical: true)
      .frame(
        maxWidth: .infinity,
        alignment: Alignment(horizontal: alignments[column].horizontal, vertical: .top)
      )
      .padding(.vertical, cellPadding)
      .padding(.leading, column == 0 ? edgePadding : cellPadding)
      .padding(.trailing, column == header.count - 1 ? edgePadding : cellPadding)
  }

  private var narrowestWidth: CGFloat {
    let columns = CGFloat(header.count)
    return columns * minimumColumnWidth + (columns + 1) * 2 * cellPadding
  }
}

/// A table's columns and rows: what lies behind each row (the header's fill, a rule over every other),
/// then the cells, row by row. Every row is as tall as its cells at the width their columns end up
/// with. `Grid` sizes a row before that, which leaves an empty line under it.
private struct TableLayout: Layout {
  let columns: Int

  func sizeThatFits(
    proposal: ProposedViewSize, subviews: Subviews, cache: inout ()
  ) -> CGSize {
    let widths = widths(of: subviews, in: proposal.width)
    return CGSize(
      width: widths.reduce(0, +),
      height: rows(of: subviews).map { height(of: $0, widths) }.reduce(0, +))
  }

  func placeSubviews(
    in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()
  ) {
    let widths = widths(of: subviews, in: bounds.width)
    var corner = bounds.origin

    for (row, ground) in zip(rows(of: subviews), subviews) {
      let height = height(of: row, widths)
      ground.place(at: corner, proposal: ProposedViewSize(width: bounds.width, height: height))

      for (cell, width) in zip(row, widths) {
        cell.place(at: corner, proposal: ProposedViewSize(width: width, height: nil))
        corner.x += width
      }

      corner = CGPoint(x: bounds.minX, y: corner.y + height)
    }
  }

  private func rows(of subviews: Subviews) -> [Subviews.SubSequence] {
    let count = subviews.count / (columns + 1)
    return (0..<count).map { row in
      let start = count + row * columns
      return subviews[start..<start + columns]
    }
  }

  private func height(of row: Subviews.SubSequence, _ widths: [CGFloat]) -> CGFloat {
    zip(row, widths)
      .map { $0.sizeThatFits(ProposedViewSize(width: $1, height: nil)).height }
      .max() ?? 0
  }

  /// The same share each. A column that needs less leaves the rest to the others, and what nobody needs
  /// is shared again.
  private func widths(of subviews: Subviews, in room: CGFloat?) -> [CGFloat] {
    let rows = rows(of: subviews)
    var widths = (0..<columns).map { column in
      rows.map { $0[$0.startIndex + column].sizeThatFits(.unspecified).width }.max() ?? 0
    }
    guard let room, room.isFinite else { return widths }

    var left = room
    for (taken, column) in widths.indices.sorted(by: { widths[$0] < widths[$1] }).enumerated() {
      widths[column] = min(widths[column], left / CGFloat(columns - taken))
      left -= widths[column]
    }
    return widths.map { $0 + left / CGFloat(columns) }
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
