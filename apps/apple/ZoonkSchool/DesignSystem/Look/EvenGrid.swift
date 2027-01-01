import SwiftUI

/// Cells of one width, as many across as fit, in rows as tall as their tallest, which a lazy grid's
/// aren't.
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

  private func rows(_ width: CGFloat, _ subviews: Subviews) -> (cell: CGFloat, heights: [CGFloat]) {
    let count = count(in: width)
    let cell = (width - across * CGFloat(count - 1)) / CGFloat(count)
    let heights = subviews.map {
      $0.sizeThatFits(ProposedViewSize(width: cell, height: nil)).height
    }
    return (
      cell,
      stride(from: 0, to: heights.count, by: count).map {
        heights[$0..<min($0 + count, heights.count)].max() ?? 0
      }
    )
  }

  func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
    let width = proposal.replacingUnspecifiedDimensions().width
    let heights = rows(width, subviews).heights
    return CGSize(
      width: width, height: heights.reduce(0, +) + gap * CGFloat(max(0, heights.count - 1)))
  }

  func placeSubviews(
    in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()
  ) {
    let count = count(in: bounds.width)
    let (cell, heights) = rows(bounds.width, subviews)
    var top = bounds.minY

    for (row, height) in heights.enumerated() {
      for index in (row * count)..<min((row + 1) * count, subviews.count) {
        subviews[index].place(
          at: CGPoint(x: bounds.minX + CGFloat(index % count) * (cell + across), y: top),
          proposal: ProposedViewSize(width: cell, height: height))
      }
      top += height + gap
    }
  }
}
