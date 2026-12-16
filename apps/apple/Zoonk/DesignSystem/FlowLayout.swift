import SwiftUI

/// Items in rows that wrap like words. An item wider than the row wraps inside it.
struct FlowLayout: Layout {
  var spacing: CGFloat = 8

  struct Separator: LayoutValueKey {
    static let defaultValue = false
  }
  /// How the items of a row line up: `.firstTextBaseline` keeps a sentence's pieces on one line
  /// when one of them wraps.
  var alignment: VerticalAlignment = .center
  var rowAlignment: HorizontalAlignment = .leading
  /// `nil` spaces rows by `spacing`.
  var rowSpacing: CGFloat?
  /// Each row's items share its spare width, as main's panel actions grow to fill their row.
  var fills = false

  func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
    let rows = arrange(subviews, for: proposal)
    let width = rows.map { $0.width }.max() ?? 0
    let height =
      rows.reduce(0) { $0 + $1.height } + (rowSpacing ?? spacing) * CGFloat(max(rows.count - 1, 0))
    let used = fills ? proposal.width ?? width : width
    return CGSize(width: min(used, proposal.width ?? used), height: height)
  }

  func placeSubviews(
    in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()
  ) {
    for subview in subviews where subview[Separator.self] {
      subview.place(at: bounds.origin, proposal: .zero)
    }
    var y = bounds.minY

    for row in arrange(subviews, for: proposal) {
      let room = bounds.width - row.width
      let extra = fills ? max(room, 0) / CGFloat(row.items.count) : 0
      var x =
        fills
        ? bounds.minX
        : bounds.minX + (rowAlignment == .trailing ? room : rowAlignment == .center ? room / 2 : 0)

      for item in row.items {
        let proposal =
          fills ? ProposedViewSize(width: item.size.width + extra, height: nil) : item.proposal
        subviews[item.index].place(
          at: CGPoint(x: x, y: y + row.line - item.line), proposal: proposal)
        x += item.size.width + extra + spacing
      }

      y += row.height + (rowSpacing ?? spacing)
    }
  }

  func explicitAlignment(
    of guide: VerticalAlignment, in bounds: CGRect, proposal: ProposedViewSize,
    subviews: Subviews, cache: inout ()
  ) -> CGFloat? {
    guard guide == .firstTextBaseline || guide == .lastTextBaseline else { return nil }
    var baselines: [CGFloat] = []
    var y = bounds.minY
    for row in arrange(subviews, for: proposal) {
      for item in row.items where !subviews[item.index][Separator.self] {
        if let baseline = subviews[item.index].dimensions(in: item.proposal)[explicit: guide] {
          baselines.append(y + row.line - item.line + baseline)
        }
      }
      y += row.height + (rowSpacing ?? spacing)
    }
    return guide == .firstTextBaseline ? baselines.min() : baselines.max()
  }

  private struct Item {
    let index: Int
    /// What the item was measured with, and so is placed with: proposing exactly its measured size
    /// can cut off its last text, as rounding inside it leaves that text a fraction short.
    let proposal: ProposedViewSize
    let size: CGSize
    /// Where the alignment guide crosses the item, from its top.
    let line: CGFloat
  }

  private struct Row {
    var items: [Item] = []
    var width: CGFloat = 0
    /// Where the items' alignment guides meet, from the row's top.
    var line: CGFloat = 0
    var height: CGFloat = 0
  }

  private func item(_ index: Int, of subviews: Subviews, width: CGFloat) -> Item {
    let subview = subviews[index]
    let ideal = subview.sizeThatFits(.unspecified)
    let proposal =
      ideal.width > width ? ProposedViewSize(width: width, height: nil) : .unspecified
    let size = proposal == .unspecified ? ideal : subview.sizeThatFits(proposal)

    return Item(
      index: index, proposal: proposal, size: size,
      line: subview.dimensions(in: proposal)[alignment])
  }

  private func append(_ item: Item, to row: inout Row) {
    let below = max(row.height - row.line, item.size.height - item.line)
    row.width = row.items.isEmpty ? item.size.width : row.width + spacing + item.size.width
    row.line = max(row.line, item.line)
    row.height = row.line + below
    row.items.append(item)
  }

  /// Rows for the proposal the parent measured, never for the placed bounds: the bounds are the
  /// reported width, and a row arranged again in exactly its own width can miss it by a rounding
  /// error and wrap to a line the reported height has no room for.
  private func arrange(_ subviews: Subviews, for proposal: ProposedViewSize) -> [Row] {
    arrange(subviews, width: proposal.width ?? .infinity)
  }

  private func arrange(_ subviews: Subviews, width: CGFloat) -> [Row] {
    var rows: [Row] = []
    var row = Row()

    var separator: Item?
    for index in subviews.indices {
      let item = item(index, of: subviews, width: width)
      if subviews[index][Separator.self] {
        separator = item
        continue
      }
      let separation = separator.map { $0.size.width + spacing } ?? 0
      let needed =
        row.items.isEmpty ? item.size.width : row.width + spacing + separation + item.size.width

      if needed > width, !row.items.isEmpty {
        rows.append(row)
        row = Row()
      }
      if !row.items.isEmpty, let separator {
        append(separator, to: &row)
      }
      append(item, to: &row)
      separator = nil
    }

    if !row.items.isEmpty {
      rows.append(row)
    }

    return rows
  }
}
