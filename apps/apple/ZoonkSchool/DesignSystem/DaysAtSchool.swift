import SwiftUI
import ZoonkSchoolsAPI

typealias StudentDays = ZoonkSchoolsAPI.Components.Schemas.SeeStudentDaysOutput

/// A student's attendance this term in squares, a week to a column, on a teacher's page and a
/// family's. Nothing before the first day.
struct DaysAtSchool: View {
  typealias DayState = StudentDays.DaysPayloadPayload.StatePayload

  let read: StudentDays

  var body: some View {
    if !read.days.isEmpty {
      let away = count(.away)
      let late = count(.late)

      Section {
        DayCells(days: read.days)
          .listBlock()
      } header: {
        SectionTitle(Text("Days at school", tableName: "School")) {
          Text(
            "\(away) away, \(late) late", tableName: "School",
            comment: "A student's days this term."
          )
          .accessibilityLabel(
            Text(
              verbatim: [
                String(
                  localized: "\(away) away, \(late) late", table: "School",
                  comment: "A student's days this term."),
                String(localized: "\(count(.here)) here", table: "School"),
              ].joined(separator: ", ")))
        }
      }
    }
  }

  private func count(_ state: DayState) -> Int {
    read.days.count { $0.state == state }
  }
}

/// The page says them in words, so VoiceOver hears nothing here.
private struct DayCells: View {
  private static let gap = 3.0
  private static let corner = 2.0

  let squares: DaySquares<DaysAtSchool.DayState>
  @Environment(\.layoutDirection) private var direction
  @ScaledMetric(relativeTo: .body) private var largest = 14.0
  @State private var width = 0.0

  init(days: [StudentDays.DaysPayloadPayload]) {
    var calendar = Calendar(identifier: .gregorian)
    calendar.locale = .current
    squares = DaySquares(
      days.map { (date: $0.date, state: $0.state) }, firstWeekday: calendar.firstWeekday)
  }

  var body: some View {
    let weeks = Double(max(squares.weeks, 1))
    let side = min(largest, max(0, (width - Self.gap * (weeks - 1)) / weeks))
    let step = side + Self.gap

    // One drawing: a term is a hundred squares, on a page that scrolls.
    Canvas { context, size in
      for square in squares.squares {
        let column = direction == .rightToLeft ? squares.weeks - 1 - square.week : square.week
        let rect = CGRect(
          x: Double(column) * step, y: Double(square.row) * step, width: side, height: side)

        switch square.state {
        case .late: ring(rect, 1.5, Color(.foreground), in: context)
        case .notTaken: ring(rect, 1, Color(.input), in: context)
        case .away: fill(rect, Color(.foreground), in: context)
        case .here: fill(rect, Color.success.opacity(0.3), in: context)
        case .ahead, .unrecognized: fill(rect, .surface3, in: context)
        }
      }
    }
    .frame(
      width: max(0, step * weeks - Self.gap), height: max(0, step * Double(squares.rows) - Self.gap)
    )
    .frame(maxWidth: .infinity, alignment: .leading)
    .onGeometryChange(for: CGFloat.self, of: \.size.width) { width = $0 }
    .accessibilityHidden(true)
  }

  private func fill(_ rect: CGRect, _ color: Color, in context: GraphicsContext) {
    context.fill(Path(roundedRect: rect, cornerRadius: Self.corner), with: .color(color))
  }

  private func ring(_ rect: CGRect, _ line: Double, _ color: Color, in context: GraphicsContext) {
    context.stroke(
      Path(
        roundedRect: rect.insetBy(dx: line / 2, dy: line / 2), cornerRadius: Self.corner),
      with: .color(color), lineWidth: line)
  }
}
