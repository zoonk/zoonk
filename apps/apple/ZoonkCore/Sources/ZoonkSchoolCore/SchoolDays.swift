import Foundation

/// What day it is at each school, by its own clock. A device keeps tomorrow too, and an app may stay
/// open past midnight, so a day is never taken for the one it was read on.
public struct SchoolDays: Equatable, Sendable {
  private let days: [String: String]

  /// `zones` is each school's time zone, by its id.
  public init(at now: Date, zones: [String: String]) {
    days = zones.mapValues { zone in
      let style = Date.ISO8601FormatStyle(timeZone: TimeZone(identifier: zone) ?? .gmt)
      return now.formatted(style.year().month().day())
    }
  }

  public func today(at school: String) -> String? { days[school] }

  public func isToday(_ day: String, at school: String) -> Bool { days[school] == day }

  /// It's still ahead there. One whose day came is among that day's classes.
  public func isAhead(_ day: String, at school: String) -> Bool {
    days[school].map { $0 < day } ?? true
  }
}
