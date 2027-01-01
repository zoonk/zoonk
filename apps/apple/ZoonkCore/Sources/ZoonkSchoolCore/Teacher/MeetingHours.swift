import Foundation

/// One hour of a week, by the school's clock.
public struct WeekHour: Hashable, Identifiable, Sendable {
  /// `yyyy-MM-dd`.
  public let day: String
  public let hour: Int
  public var id: Self { self }

  public init(day: String, hour: Int) {
    self.day = day
    self.hour = hour
  }
}

/// A part of one day a teacher can meet families in, as `HH:mm`.
public struct Evening: Hashable, Sendable {
  public let day: String
  public let starts: String
  public let ends: String

  /// From one minute of the day to another.
  public init(day: String, from: Int, to: Int) {
    self.day = day
    starts = Self.clock(from)
    // A day has no 24:00, so its last hour ends a minute before.
    ends = Self.clock(Swift.min(to, 24 * 60 - 1))
  }

  private static func clock(_ minutes: Int) -> String {
    [minutes / 60, minutes % 60].map { ($0 < 10 ? "0" : "") + "\($0)" }.joined(separator: ":")
  }
}

/// A week of hours a teacher can meet families in, and what they have in it already.
public struct MeetingWeekDays: Equatable, Sendable {
  /// The last hour offered to families. Whatever they have after it widens the week.
  private static let lastHour = 20

  /// The days somebody works of the seven, and any other they already meet a family on.
  public let days: [String]
  public let hours: ClosedRange<Int>
  private let now: WeekHour

  /// `after` is the hour their classes are over by. The first week starts today, while there's an
  /// hour left of it or a family still to come.
  public init(now: WeekHour, weeksAhead: Int, after: Int, meetings: [WeekHour]) {
    let hasToday = now.hour < Self.lastHour || meetings.contains { $0.day == now.day }
    let first = (hasToday ? 0 : 1) + weeksAhead * 7
    let days = (first..<first + 7).map { Self.day(now.day, plus: $0) }.filter { day in
      !Self.isWeekend(day) || meetings.contains { $0.day == day }
    }
    let taken = meetings.filter { days.contains($0.day) }.map(\.hour)

    self.now = now
    self.days = days
    let last = max(Self.lastHour, taken.max() ?? 0)
    hours = min(after, taken.min() ?? after, last)...last
  }

  /// It has begun, so nobody can be asked for it anymore.
  public func hasBegun(_ one: WeekHour) -> Bool { one.day == now.day && one.hour <= now.hour }

  /// The next Saturday, which the week doesn't offer by itself.
  public static func saturday(after day: String) -> String {
    (1...7).lazy.map { Self.day(day, plus: $0) }.first { weekday($0) == 7 } ?? day
  }

  private static let calendar: Calendar = {
    var calendar = Calendar(identifier: .gregorian)
    calendar.timeZone = .gmt
    return calendar
  }()

  private static let style = Date.ISO8601FormatStyle(timeZone: .gmt).year().month().day()

  private static func day(_ day: String, plus days: Int) -> String {
    guard let date = try? style.parse(day) else { return day }
    return date.addingTimeInterval(Double(days) * 86_400).formatted(style)
  }

  private static func weekday(_ day: String) -> Int {
    (try? style.parse(day)).map { calendar.component(.weekday, from: $0) } ?? 0
  }

  private static func isWeekend(_ day: String) -> Bool { [1, 7].contains(weekday(day)) }
}

extension Collection<WeekHour> {
  /// Hours one after the other are one evening, so talks go on across them without a gap. As the web's
  /// `toEvenings`.
  public var evenings: [Evening] {
    var spans: [(day: String, from: Int, to: Int)] = []

    for one in sorted(by: { ($0.day, $0.hour) < ($1.day, $1.hour) }) {
      if let last = spans.last, last.day == one.day, last.to == one.hour {
        spans[spans.count - 1].to = one.hour + 1
      } else {
        spans.append((one.day, one.hour, one.hour + 1))
      }
    }

    return spans.map { Evening(day: $0.day, from: $0.from * 60, to: $0.to * 60) }
  }
}
