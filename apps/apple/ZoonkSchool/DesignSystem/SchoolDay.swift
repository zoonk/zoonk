import Foundation

/// Days and times as a school says them: a time is the school's own, wherever its reader is.
enum SchoolDay {
  private static let daysANameIsEnough = 6

  /// "Monday". A day further than a week away says its date too.
  static func coming(_ day: String, today: String) -> String {
    PlanDate.days(from: today, to: day) <= daysANameIsEnough
      ? PlanDate.weekdayName(day) : PlanDate.text(day, today: today, weekday: true)
  }

  /// A time of day as its reader writes one, from the school's `HH:mm`.
  static func time(_ wire: String) -> String {
    let parts = wire.split(separator: ":").compactMap { Int($0) }
    return parts.count >= 2 ? PlanDate.timeOfDay(minutes: parts[0] * 60 + parts[1]) : wire
  }

  static func time(_ moment: Date, in zone: String) -> String {
    PlanDate.timeOfDay(moment, in: TimeZone(identifier: zone) ?? .gmt)
  }
}
