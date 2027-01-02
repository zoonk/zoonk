import SwiftUI

/// Cells of one width, as many across as fit, in rows as tall as their tallest, which a lazy grid's
/// aren't. A cell that `keepsOwnHeight` makes its row taller and not its neighbors.
struct EvenGrid: Layout {
  /// Between cells, and between rows.
  let across: CGFloat
  let gap: CGFloat
  /// What a cell asks for.
  let least: CGFloat
  let columns: ClosedRange<Int>

  private func count(in width: CGFloat) -> Int {
    min(max(Int((width + across) / (least + across)), columns.lowerBound), columns.upperBound)
  }

  private struct Row {
    let height: CGFloat
    /// What its cells stretch to.
    let shared: CGFloat
  }

  private func rows(_ width: CGFloat, _ subviews: Subviews) -> (cell: CGFloat, rows: [Row]) {
    let count = count(in: width)
    let cell = (width - across * CGFloat(count - 1)) / CGFloat(count)
    let cells = subviews.map {
      (
        height: $0.sizeThatFits(ProposedViewSize(width: cell, height: nil)).height,
        isOwn: $0[OwnHeight.self]
      )
    }
    return (
      cell,
      stride(from: 0, to: cells.count, by: count).map {
        let row = cells[$0..<min($0 + count, cells.count)]
        return Row(
          height: row.map(\.height).max() ?? 0,
          shared: row.filter { !$0.isOwn }.map(\.height).max() ?? 0)
      }
    )
  }

  func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
    let width = proposal.replacingUnspecifiedDimensions().width
    let heights = rows(width, subviews).rows.map(\.height)
    return CGSize(
      width: width, height: heights.reduce(0, +) + gap * CGFloat(max(0, heights.count - 1)))
  }

  func placeSubviews(
    in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()
  ) {
    let count = count(in: bounds.width)
    let (cell, rows) = rows(bounds.width, subviews)
    var top = bounds.minY

    for (number, row) in rows.enumerated() {
      for index in (number * count)..<min((number + 1) * count, subviews.count) {
        let one = subviews[index]
        one.place(
          at: CGPoint(x: bounds.minX + CGFloat(index % count) * (cell + across), y: top),
          proposal: ProposedViewSize(width: cell, height: one[OwnHeight.self] ? nil : row.shared))
      }
      top += row.height + gap
    }
  }
}

private struct OwnHeight: LayoutValueKey {
  static let defaultValue = false
}

extension View {
  /// In an `EvenGrid`, a cell with more to say than its neighbors.
  func keepsOwnHeight(_ keeps: Bool) -> some View { layoutValue(key: OwnHeight.self, value: keeps) }
}
