import Foundation

/// A student's days as squares, a week to a column and a weekday to a row, with only the weekdays
/// there are.
public struct DaySquares<State: Hashable & Sendable>: Hashable, Sendable {
  public struct Square: Hashable, Sendable {
    public let week: Int
    public let row: Int
    public let state: State
  }

  public let squares: [Square]
  public let weeks: Int
  public let rows: Int

  /// `days` are the school's calendar days, `yyyy-MM-dd`, and `firstWeekday` is Sunday's 1.
  public init(_ days: [(date: String, state: State)], firstWeekday: Int) {
    var calendar = Calendar(identifier: .gregorian)
    calendar.timeZone = .gmt
    let placed = days.compactMap { day -> (at: Int, row: Int, state: State)? in
      let parts = day.date.split(separator: "-").compactMap { Int($0) }
      guard parts.count == 3,
        let date = calendar.date(
          from: DateComponents(year: parts[0], month: parts[1], day: parts[2]))
      else {
        return nil
      }

      let weekday = calendar.component(.weekday, from: date)
      return (
        Int(date.timeIntervalSince1970 / 86_400), (weekday - firstWeekday + 7) % 7, day.state
      )
    }
    let weekdays = Set(placed.map(\.row)).sorted()
    let start = placed.map { $0.at - $0.row }.min() ?? 0

    squares = placed.map {
      Square(week: ($0.at - start) / 7, row: weekdays.firstIndex(of: $0.row) ?? 0, state: $0.state)
    }
    weeks = (squares.map(\.week).max() ?? -1) + 1
    rows = weekdays.count
  }
}
