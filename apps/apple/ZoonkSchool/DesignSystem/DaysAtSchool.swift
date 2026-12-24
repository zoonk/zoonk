import SwiftUI
import ZoonkSchoolsAPI

/// A student's attendance this term in squares, a week to a column, on a teacher's page and a
/// family's. Nothing before the first day.
struct DaysAtSchool: View {
  private typealias Day = ZoonkSchoolsAPI.Components.Schemas.SeeStudentDaysOutput
    .DaysPayloadPayload
  private typealias DayState = Day.StatePayload

  private let days: [Day]

  init(_ read: ZoonkSchoolsAPI.Components.Schemas.SeeStudentDaysOutput) {
    days = read.days
  }

  var body: some View {
    if !days.isEmpty {
      let missed = [
        String(
          localized: "\(count(.away)) away", table: "Places", comment: "A student's days this term."
        ),
        String(
          localized: "\(count(.late)) late", table: "Places", comment: "A student's days this term."
        ),
      ].joined(separator: ", ")
      let here = String(
        localized: "\(count(.here)) here", table: "Places", comment: "A student's days this term.")

      Section {
        squares
          .accessibilityHidden(true)
          .listBlock()
      } header: {
        SectionTitle(Text("Days at school", tableName: "Places")) {
          Text(verbatim: missed)
            .accessibilityLabel(Text(verbatim: "\(missed), \(here)"))
        }
      }
    }
  }

  private func count(_ state: DayState) -> Int { days.count { $0.state == state } }

  private var squares: some View {
    let placed = DaySquares(
      days.map { (date: $0.date, state: $0.state) }, firstWeekday: Calendar.current.firstWeekday)

    return SquareGrid(weeks: placed.weeks, rows: placed.rows) {
      ForEach(placed.squares, id: \.self) { square in
        DaySquareMark(state: square.state)
          .layoutValue(key: SquarePlace.self, value: SquarePlace.At(square.week, square.row))
      }
    }
  }

  private struct DaySquareMark: View {
    let state: DayState

    var body: some View {
      let shape = RoundedRectangle(cornerRadius: 2)

      switch state {
      case .away: shape.fill(Color(.foreground))
      case .late: shape.strokeBorder(Color(.foreground), lineWidth: 1.5)
      case .here: shape.fill(Color.success.opacity(0.3))
      case .notTaken: shape.strokeBorder(Color(.border))
      default: shape.fill(.surface3)
      }
    }
  }
}

private struct SquarePlace: LayoutValueKey {
  struct At {
    let week: Int
    let row: Int

    init(_ week: Int, _ row: Int) {
      self.week = week
      self.row = row
    }
  }

  static let defaultValue = At(0, 0)
}

/// As large as fits the width, up to a square a finger's breadth of days still reads as one term.
private struct SquareGrid: Layout {
  private static let gap = 3.0
  private static let largest = 14.0

  let weeks: Int
  let rows: Int

  private func side(_ width: Double) -> Double {
    min((width - Self.gap * Double(weeks - 1)) / Double(max(weeks, 1)), Self.largest)
  }

  func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
    let side = side(proposal.replacingUnspecifiedDimensions().width)
    return CGSize(
      width: side * Double(weeks) + Self.gap * Double(max(weeks - 1, 0)),
      height: side * Double(rows) + Self.gap * Double(max(rows - 1, 0)))
  }

  func placeSubviews(
    in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()
  ) {
    let side = side(proposal.replacingUnspecifiedDimensions().width)

    for subview in subviews {
      let at = subview[SquarePlace.self]
      subview.place(
        at: CGPoint(
          x: bounds.minX + Double(at.week) * (side + Self.gap),
          y: bounds.minY + Double(at.row) * (side + Self.gap)),
        proposal: ProposedViewSize(width: side, height: side))
    }
  }
}
