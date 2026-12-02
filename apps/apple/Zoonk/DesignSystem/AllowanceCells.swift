import SwiftUI

/// How much of something a learner gets, and how much of it is left.
struct Allowance: Equatable, Sendable {
  let left: Int
  let total: Int

  fileprivate var used: Int { min(total, max(0, total - left)) }
}

/// Main's `AllowanceCells`: a cell for each use, the used ones in ink (never progress blue) and the
/// ones left pale. In a `row`, more than ten are a short meter instead; on a `screen` they are rows
/// of ten across the column.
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
      if total == 0 {
        EmptyView()
      } else if size == .screen {
        VStack(spacing: 4) {
          ForEach(Array(stride(from: 0, to: total, by: Self.mostCells)), id: \.self) { start in
            AllowanceCellRow(
              count: min(Self.mostCells, total - start),
              slots: total > Self.mostCells ? Self.mostCells : nil,
              used: max(0, allowance.used - start), height: 8
            )
          }
        }
      } else if total > Self.mostCells {
        Meter(
          value: Double(allowance.used), total: Double(total), fill: AllowanceCellRow.usedColor
        )
        .frame(width: 48)
      } else {
        AllowanceCellRow(count: total, used: allowance.used, height: 6, cellWidth: 14)
      }
    }
    .accessibilityHidden(true)
  }
}

/// One row of cells. `slots` keeps a short last row's cells the width of a full row's.
private struct AllowanceCellRow: View {
  static let usedColor = Color(.foreground).opacity(0.6)

  let count: Int
  var slots: Int?
  let used: Int
  let height: CGFloat
  var cellWidth: CGFloat?

  var body: some View {
    HStack(spacing: 2) {
      ForEach(0..<(slots ?? count), id: \.self) { index in
        RoundedRectangle(cornerRadius: height / 2, style: .continuous)
          .fill(index < used ? Self.usedColor : .surface3)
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

  @Environment(\.dynamicTypeSize) private var dynamicTypeSize
  @Environment(\.legibilityWeight) private var legibilityWeight

  var body: some View {
    VStack(alignment: .leading, spacing: 10) {
      ViewThatFits(in: .horizontal) {
        HStack(alignment: .lastTextBaseline) {
          line(left, figure: .momentReadout)
          Spacer(minLength: 12)
          back.map { line($0, figure: .readout) }
        }

        VStack(alignment: .leading, spacing: 4) {
          line(left, figure: .momentReadout)
          back.map { line($0, figure: .readout) }
        }
      }

      AllowanceCells(allowance: allowance, size: .screen)
    }
    .accessibilityElement(children: .combine)
  }

  private func line(_ text: AttributedString, figure: TypeStyle) -> Text {
    var environment = EnvironmentValues()
    environment.dynamicTypeSize = dynamicTypeSize
    environment.legibilityWeight = legibilityWeight
    let figureFont = figure.font(in: environment)
    let wordsFont = TypeStyle.smallButton.font(in: environment)

    return text.runs[\.inlinePresentationIntent].reduce(Text(verbatim: "")) { line, run in
      let (intent, range) = run
      var piece = AttributedString(text[range])
      piece.inlinePresentationIntent = nil

      return intent?.contains(.stronglyEmphasized) == true
        ? Text("\(line)\(Text(piece).font(figureFont).foregroundStyle(Color(.foreground)))")
        : Text("\(line)\(Text(piece).font(wordsFont).foregroundStyle(.mutedForeground))")
    }
  }
}
