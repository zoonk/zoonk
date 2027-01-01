import Foundation

/// Days and times as a school says them: a time is the school's own, wherever its reader is.
enum SchoolDay {
  private static let daysANameIsEnough = 6

  /// "Monday". A day further than a week away says its date too, never its year.
  static func coming(_ day: String, today: String) -> String {
    PlanDate.days(from: today, to: day) <= daysANameIsEnough
      ? PlanDate.weekdayName(day)
      : PlanDate.format(day, .row, today: today, weekday: true, year: .never)
  }

  /// "Wed", for under a circle. A day further than a week away is its date: "Jan 14".
  static func short(_ day: String, today: String) -> String {
    guard PlanDate.days(from: today, to: day) <= daysANameIsEnough, let date = PlanDate.date(day)
    else {
      return PlanDate.format(day, .row, today: today, year: .never)
    }
    var calendar = Calendar(identifier: .gregorian)
    calendar.timeZone = .gmt
    return PlanDate.weekdayName(
      number: calendar.component(.weekday, from: date) - 1, short: true, label: true)
  }

  /// The same, where a day that came is there too, such as a fair's.
  static func near(_ day: String, today: String) -> String {
    day == today ? String(localized: "Today", table: "School") : coming(day, today: today)
  }

  /// "today", "tomorrow", or its name, written for the middle of a line.
  static func inLine(_ day: String, today: String) -> String {
    let days = PlanDate.days(from: today, to: day)
    return days == 0 || days == 1 ? PlanDate.nearDay(days) : coming(day, today: today)
  }

  /// "Friday" for the last few days, and with its date before that.
  static func past(_ day: String, today: String) -> String {
    PlanDate.days(from: day, to: today) <= daysANameIsEnough
      ? PlanDate.weekdayName(day)
      : PlanDate.format(day, .row, today: today, weekday: true, year: .never)
  }

  /// "tomorrow at 9:00", from the school's `HH:mm`.
  static func dayAndTime(_ day: String, at starts: String, today: String) -> String {
    String(
      localized: "\(inLine(day, today: today)) at \(time(starts))", table: "School",
      comment: "[date-and-time] A day and the time a class starts, such as Thursday at 9:00.")
  }

  /// When a test is. `last` is its day as its page says one: the only one, or the one it stays open
  /// until. Before it opens, both ends show, and once it did, how long there still is.
  static func test(_ last: String, on day: String, opensOn: String?, today: String) -> String {
    guard let opensOn, day > today else { return last }
    return opensOn > today ? "\(coming(opensOn, today: today)) – \(last)" : until(last)
  }

  /// `last` is written for the middle of a line.
  static func until(_ last: String) -> String {
    String(
      localized: "Until \(last)", table: "School",
      comment: "How long a test stays open. The placeholder is a weekday or a date.")
  }

  /// An hour of the timetable as its reader writes one, from the school's `HH:mm`.
  static func time(_ wire: String) -> String {
    let parts = wire.split(separator: ":").compactMap { Int($0) }
    return parts.count >= 2 ? PlanDate.clockTime(minutes: parts[0] * 60 + parts[1]) : wire
  }

  static func time(_ moment: Date, in zone: String) -> String {
    PlanDate.timeOfDay(moment, in: TimeZone(identifier: zone) ?? .gmt)
  }
}

extension SchoolDay {
  /// "Dec 3", or "Thursday, December 3" in a sentence or a title, on the school's own calendar.
  static func day(_ moment: Date, in zone: String, inFull: Bool = false) -> String {
    PlanDate.moment(
      moment, inFull ? .sentence : .row, weekday: inFull,
      timeZone: TimeZone(identifier: zone) ?? .gmt)
  }

  /// "Thu, Dec 24", or "Dec 24 – 26" for several.
  static func span(from start: String, to end: String, today: String) -> String {
    guard let first = PlanDate.date(start), let last = PlanDate.date(end), first < last else {
      return PlanDate.text(start, today: today, weekday: true)
    }

    let style = Date.IntervalFormatStyle(locale: .appLanguage, timeZone: .gmt)
      .month(.abbreviated).day()
    let isAnotherYear = [start, end].contains { $0.prefix(4) != today.prefix(4) }
    return (first..<last).formatted(isAnotherYear ? style.year() : style)
  }

  /// "Dec 3, 2:15 PM".
  static func moment(_ moment: Date, in zone: String) -> String {
    "\(day(moment, in: zone)), \(time(moment, in: zone))"
  }
}
