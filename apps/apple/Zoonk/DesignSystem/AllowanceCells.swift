import SwiftUI

/// How much of something a learner gets, and how much of it is left.
struct Allowance: Equatable, Sendable {
  let left: Int
  let total: Int

  fileprivate var filled: Int { min(total, max(0, left)) }
}

/// Ink counts what's left. A row omits a spent allowance and uses a meter above ten cells.
struct AllowanceCells: View {
  enum Size {
    case row
    case screen
  }

  /// More than this many cells in a row read as a texture.
  private static let mostCells = 10

  let allowance: Allowance
  var size = Size.row

  var body: some View {
    let total = max(0, allowance.total)

    Group {
      if total == 0 || (size == .row && allowance.filled == 0) {
        EmptyView()
      } else if size == .screen {
        VStack(spacing: 4) {
          ForEach(Array(stride(from: 0, to: total, by: Self.mostCells)), id: \.self) { start in
            AllowanceCellRow(
              count: min(Self.mostCells, total - start),
              slots: total > Self.mostCells ? Self.mostCells : nil,
              filled: max(0, allowance.filled - start), height: 8
            )
          }
        }
      } else if total > Self.mostCells {
        Meter(
          value: Double(allowance.filled), total: Double(total), fill: AllowanceCellRow.filledColor
        )
        .frame(width: 48)
      } else {
        AllowanceCellRow(count: total, filled: allowance.filled, height: 6, cellWidth: 14)
      }
    }
    .accessibilityHidden(true)
  }
}

/// One row of cells. `slots` keeps a short last row's cells the width of a full row's.
private struct AllowanceCellRow: View {
  static let filledColor = Color(.foreground).opacity(0.6)

  let count: Int
  var slots: Int?
  let filled: Int
  let height: CGFloat
  var cellWidth: CGFloat?

  var body: some View {
    HStack(spacing: 2) {
      ForEach(0..<(slots ?? count), id: \.self) { index in
        RoundedRectangle(cornerRadius: height / 2, style: .continuous)
          .fill(index < filled ? Self.filledColor : .surface3)
          .frame(width: cellWidth, height: height)
          .frame(maxWidth: cellWidth == nil ? .infinity : nil)
          .opacity(index < count ? 1 : 0)
      }
    }
  }
}

/// Main's `AllowanceReadout`: an allowance on the screen a refusal takes, what's left ("0 of 20
/// left") and the day more comes back beside it ("more on Dec 27"), over the cells. In each line the
/// strong run (Markdown `**…**`) is the figure.
struct AllowanceReadout: View {
  let allowance: Allowance
  let left: AttributedString
  var back: AttributedString?

  var body: some View {
    VStack(alignment: .leading, spacing: 10) {
      ViewThatFits(in: .horizontal) {
        HStack(alignment: .lastTextBaseline) {
          FigureLine(left)
          Spacer(minLength: 12)
          back.map { FigureLine($0, figure: .readout) }
        }

        VStack(alignment: .leading, spacing: 4) {
          FigureLine(left)
          back.map { FigureLine($0, figure: .readout) }
        }
      }

      AllowanceCells(allowance: allowance, size: .screen)
    }
    .accessibilityElement(children: .combine)
  }
}
