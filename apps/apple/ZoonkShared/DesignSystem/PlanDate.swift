import Foundation
import SwiftUI

/// Read and shown in UTC, so the day never moves with the device's zone. Every day shown in words
/// goes through here: a day in another year names it, one in this year doesn't (main's rule).
enum PlanDate {
  private static let calendar: Calendar = {
    var calendar = Calendar(identifier: .gregorian)
    calendar.timeZone = .gmt
    return calendar
  }()

  static func date(_ isoDate: String) -> Date? {
    let parts = isoDate.split(separator: "-").compactMap { Int($0) }

    guard parts.count == 3 else {
      return nil
    }

    return calendar.date(from: DateComponents(year: parts[0], month: parts[1], day: parts[2]))
  }

  static func days(from start: String, to end: String) -> Int {
    guard let start = date(start), let end = date(end) else {
      return 0
    }

    return calendar.dateComponents([.day], from: start, to: end).day ?? 0
  }

  /// A calendar day by its place on the screen (main's `getIsoDateOptions`): a data row's "Nov 20",
  /// a sentence's "November 20", a month, or a weekday's name; with its weekday before it when
  /// asked, and its year in another year than `today`'s, or as `year` says.
  static func format(
    _ isoDate: String, _ role: DateRole = .row, today: String, weekday: Bool = false,
    year: DateYear = .inAnotherYear
  ) -> String {
    guard let date = date(isoDate) else {
      return isoDate
    }

    var style = role.style(weekday: weekday)

    if role != .weekday,
      year == .always || (year == .inAnotherYear && inAnotherYear(isoDate, today: today))
    {
      style = style.year()
    }

    return date.formatted(style)
  }

  /// An instant's day in the learner's zone, by role, with its year when that day isn't in this
  /// year (main's `useFormatMomentDate`).
  static func moment(
    _ moment: Date, _ role: DateRole = .row, weekday: Bool = false,
    year: DateYear = .inAnotherYear, now: Date = .now, timeZone: TimeZone = .current,
    locale: Locale = .appLanguage
  ) -> String {
    var calendar = Calendar(identifier: .gregorian)
    calendar.timeZone = timeZone
    let anotherYear =
      calendar.component(.year, from: moment) != calendar.component(.year, from: now)
    var style = role.style(weekday: weekday, timeZone: timeZone, locale: locale)

    if role != .weekday, year == .always || (year == .inAnotherYear && anotherYear) {
      style = style.year()
    }

    return moment.formatted(style)
  }

  /// "Nov 20", with the year when it isn't this year's, as main's plan dates.
  static func text(
    _ isoDate: String, today: String, month: Bool = false, weekday: Bool = false
  ) -> String {
    text(isoDate, today: today, grain: month ? .month : .day, weekday: weekday)
  }

  /// "Nov 20", "Nov 2027" or "2031", a day with its year when it isn't this year's (main's
  /// `useFormatPlanDate`): an estimate names only what it can tell.
  static func text(
    _ isoDate: String, today: String, grain: DateGrain, weekday: Bool = false
  ) -> String {
    switch grain {
    case .day: format(isoDate, .row, today: today, weekday: weekday)
    case .month: format(isoDate, .rowMonth, today: today, year: .always)
    case .year: format(isoDate, .year, today: today, year: .never)
    }
  }

  /// Main's "long" date: "May 5", with the year when it isn't this year's.
  static func longDay(_ isoDate: String, today: String) -> String {
    format(isoDate, .sentence, today: today)
  }

  /// The learner's own calendar day, for a screen whose response carries no `today`.
  static func today(_ now: Date = .now, in timeZone: TimeZone = .current) -> String {
    LessonTodayChoices.day(of: now, in: timeZone)
  }

  /// A moment's day in the learner's zone, such as when a mock was finished: `style` without the
  /// year, which it gets when the day isn't in this year (main's `useFormatMomentDay`).
  static func momentDay(
    _ moment: Date, style: Date.FormatStyle = .dateTime.month(.abbreviated).day(),
    now: Date = .now, calendar: Calendar = .current
  ) -> String {
    let thisYear = calendar.component(.year, from: moment) == calendar.component(.year, from: now)
    return moment.formatted((thisYear ? style : style.year()).locale(.appLanguage))
  }

  /// A chart's axis (main's `axis` role): the day in figures ("3/28", "28/03"), so it fits under a
  /// column in any language, and its year apart once it isn't the learner's year today, for a line
  /// of its own. `timeZone` reads the day (GMT for a stored calendar day); today is the learner's.
  static func axis(
    _ date: Date, timeZone: TimeZone = .current, now: Date = .now, locale: Locale = .appLanguage
  ) -> (day: String, year: String?) {
    var calendar = Calendar(identifier: .gregorian)
    calendar.timeZone = timeZone
    var learner = Calendar(identifier: .gregorian)
    learner.timeZone = .current
    let style = Date.FormatStyle(locale: locale, timeZone: timeZone)
    let thisYear = calendar.component(.year, from: date) == learner.component(.year, from: now)
    return (
      date.formatted(style.day().month(.defaultDigits)),
      thisYear ? nil : date.formatted(style.year())
    )
  }

  /// "November", with the year when it isn't this year's.
  static func monthText(_ isoDate: String, today: String) -> String {
    format(isoDate, .sentenceMonth, today: today)
  }

  private static func inAnotherYear(_ isoDate: String, today: String) -> Bool {
    isoDate.prefix(4) != today.prefix(4)
  }

  /// For a day picked in a GMT calendar.
  static func isoDate(_ date: Date) -> String {
    let parts = calendar.dateComponents([.year, .month, .day], from: date)
    return String(format: "%04d-%02d-%02d", parts.year ?? 0, parts.month ?? 0, parts.day ?? 0)
  }

  static func longText(_ isoDate: String, month: Bool = false) -> String {
    format(isoDate, month ? .sentenceMonth : .sentence, today: isoDate, year: .always)
  }

  /// A wall-clock time in the app's language, such as "7:30 AM" or "19:05".
  static func timeOfDay(minutes: Int, locale: Locale = .appLanguage) -> String {
    let time = calendar.date(
      from: DateComponents(year: 2000, month: 1, day: 1, hour: minutes / 60, minute: minutes % 60))

    return (time ?? .distantPast).formatted(
      Date.FormatStyle(date: .omitted, time: .shortened, locale: locale, timeZone: .gmt))
  }

  /// An hour of a timetable, such as "9:30": they all fall in one day, so none says AM or PM.
  static func clockTime(minutes: Int) -> String {
    Date(timeIntervalSince1970: Double(minutes) * 60).formatted(
      Date.FormatStyle(locale: .appLanguage, timeZone: .gmt)
        .hour(.defaultDigits(amPM: .omitted)).minute(.twoDigits))
  }

  /// An instant's time of day in the learner's zone, written in the app's language.
  static func timeOfDay(_ moment: Date, in timeZone: TimeZone = .current) -> String {
    moment.formatted(
      Date.FormatStyle(date: .omitted, time: .shortened, locale: .appLanguage, timeZone: timeZone))
  }

  /// "07:30": a time of day as the server reads and writes it, never shown.
  static func wireTime(minutes: Int) -> String {
    String(format: "%02d:%02d", minutes / 60, minutes % 60)
  }

  /// A zone named in the app's language, as in "Brasília Time".
  static func zoneName(_ identifier: String) -> String? {
    TimeZone(identifier: identifier)?.localizedName(for: .generic, locale: .appLanguage)
  }

  /// "GMT-4", for times from places that don't keep the same one.
  static func zoneOffset(_ identifier: String, at moment: Date) -> String? {
    guard let zone = TimeZone(identifier: identifier) else { return nil }
    return TimeZone(secondsFromGMT: zone.secondsFromGMT(for: moment))?.localizedName(
      for: .shortStandard, locale: .appLanguage)
  }

  /// "0:52", or "1:02:05" from an hour: a clock of minutes and seconds (main's `formatClock`).
  static func clock(seconds: Int) -> String {
    let seconds = max(seconds, 0)
    return Duration.seconds(seconds).formatted(
      .time(pattern: seconds >= 3600 ? .hourMinuteSecond : .minuteSecond).locale(.appLanguage))
  }

  /// A month and its year, for a screen that sets the year apart (main's `getMonthYearParts`): "Jul
  /// 2027", with the year as the language writes it alone ("2027", "2027년", "2027年"), its gap,
  /// and any word that joins the month to it ("dez. de 2027") as `year`.
  static func monthAndYear(_ isoDate: String, locale: Locale = .appLanguage) -> (
    text: String, year: Range<String.Index>?
  ) {
    withYear(isoDate, role: .rowMonth, locale: locale)
  }

  /// A day and its year, as main's `useDayYearParts` sets them apart: a year written last drops
  /// what joins it ("Nov 14" "2027"), one written first keeps its own ("2027年" "11月14日").
  static func dayAndYear(_ isoDate: String, locale: Locale = .appLanguage) -> (
    text: String, year: Range<String.Index>?
  ) {
    guard let date = date(isoDate) else {
      return (isoDate, nil)
    }

    let dayStyle = DateRole.row.style(weekday: false, locale: locale)
    let full = date.formatted(dayStyle.year())
    let year = date.formatted(DateRole.year.style(weekday: false, locale: locale))

    guard let found = full.range(of: year) else {
      return (full, nil)
    }

    if found.lowerBound == full.startIndex {
      return withYear(isoDate, role: .row, locale: locale)
    }

    let text = "\(date.formatted(dayStyle)) \(year)"
    return (text, text.range(of: year, options: .backwards))
  }

  private static func withYear(_ isoDate: String, role: DateRole, locale: Locale) -> (
    text: String, year: Range<String.Index>?
  ) {
    guard let date = date(isoDate) else {
      return (isoDate, nil)
    }

    let monthStyle = role.style(weekday: false, locale: locale)
    let text = date.formatted(monthStyle.year())
    let year = date.formatted(DateRole.year.style(weekday: false, locale: locale))

    guard let found = text.range(of: year) else {
      return (text, nil)
    }

    var start = found.lowerBound
    var end = found.upperBound

    while start > text.startIndex, text[text.index(before: start)].isWhitespace {
      start = text.index(before: start)
    }

    while end < text.endIndex, text[end].isWhitespace {
      end = text.index(after: end)
    }

    let month = date.formatted(monthStyle)
    let beforeYear = text[..<start]

    if beforeYear.hasPrefix(month) {
      let joining = beforeYear.dropFirst(month.count)
      let word = joining.drop(while: \.isWhitespace)

      if joining.first?.isWhitespace == true, !word.isEmpty, word.allSatisfy(\.isLetter) {
        start = joining.startIndex
      }
    }

    return (text, start..<end)
  }

  /// A clock counting down to `deadline`, which the system keeps current.
  static func countdown(to deadline: Date, from start: Date = .now) -> Text {
    Text(timerInterval: start...max(deadline, start), countsDown: true)
  }

  /// A clock counting up from `start`, which the system keeps current, stopping at `end`.
  static func stopwatch(from start: Date, to end: Date) -> Text {
    Text(timerInterval: start...max(end, start), countsDown: false)
  }

  /// A length to the second, where a rounded one would be wrong, such as an exam's preparation
  /// time: "1 min, 30 sec".
  static func exactDuration(seconds: Int) -> String {
    Duration.seconds(max(seconds, 0)).formatted(
      .units(allowed: [.hours, .minutes, .seconds], width: .abbreviated).locale(.appLanguage))
  }

  /// "Monday".
  static func weekdayName(_ isoDate: String) -> String {
    format(isoDate, .weekday, today: isoDate)
  }

  /// A weekday's name from its number, Sunday 0: "Tuesday", or "Tue" when `short` (main's
  /// `formatWeekdayName`), or "T" when `narrow`. A `label` starts with a capital, as a control's name
  /// does in every language; inside a sentence it's written as the language writes it there.
  static func weekdayName(
    number: Int, short: Bool = false, narrow: Bool = false, label: Bool = false,
    locale: Locale = .appLanguage
  ) -> String {
    var calendar = Calendar(identifier: .gregorian)
    calendar.locale = locale
    let symbols =
      narrow
      ? calendar.veryShortStandaloneWeekdaySymbols
      : label
        ? (short ? calendar.shortStandaloneWeekdaySymbols : calendar.standaloneWeekdaySymbols)
        : (short ? calendar.shortWeekdaySymbols : calendar.weekdaySymbols)
    let name = symbols[((number % 7) + 7) % 7]
    return label ? name.labelCased(locale) : name
  }

  static func hour(_ hour: Double, locale: Locale = .appLanguage) -> String {
    // Geist draws the formatter's narrow no-break space almost shut ("10am"); a full one keeps
    // "10 am" apart, as main shows it.
    Date(timeIntervalSince1970: hour * 3600).formatted(
      Date.FormatStyle(locale: locale, timeZone: .gmt).hour()
    ).replacingOccurrences(of: "\u{202F}", with: "\u{00A0}")
  }

  /// A span of whole hours in the locale's clock: "06–12", or on a 12-hour clock each end as the
  /// language writes an hour ("6 AM–12 PM", "오전 6시–오후 12시"), kept whole so a narrow column
  /// wraps the span after its dash.
  static func hourRange(from start: Int, to end: Int, locale: Locale = .appLanguage)
    -> String
  {
    let clockFormat = DateFormatter.dateFormat(fromTemplate: "j", options: 0, locale: locale) ?? "H"

    guard clockFormat.contains("a") else {
      let hours = IntegerFormatStyle<Int>.number.precision(.integerLength(2)).locale(locale)
      return "\(start.formatted(hours))–\(end.formatted(hours))"
    }

    let formatter = DateFormatter()
    formatter.locale = locale
    formatter.timeZone = .gmt
    formatter.dateFormat = clockFormat

    return [start, end].map { hour in
      formatter.string(from: Date(timeIntervalSince1970: Double(hour) * 3600))
        .replacing(/\s/, with: "\u{00A0}")
    }.joined(separator: "–")
  }

  /// "M": a weekday's letter, as a week row draws it.
  static func weekdayLetter(_ isoDate: String) -> String {
    date(isoDate)?.formatted(
      Date.FormatStyle(locale: .appLanguage, timeZone: .gmt).weekday(.narrow))
      ?? ""
  }

  static func weekday(_ isoDate: String) -> String {
    date(isoDate)?
      .formatted(Date.FormatStyle(locale: .appLanguage, timeZone: .gmt).weekday(.abbreviated)) ?? ""
  }

  static func leaf(
    _ isoDate: String, today: String? = nil
  ) -> (month: String, day: String, weekday: String, year: String?) {
    guard let date = date(isoDate) else {
      return ("", "", "", nil)
    }

    let style = Date.FormatStyle(locale: .appLanguage, timeZone: .gmt)
    return (
      date.formatted(style.month(.abbreviated)).uppercased(),
      date.formatted(style.day()),
      date.formatted(style.weekday(.abbreviated)),
      today.flatMap { inAnotherYear(isoDate, today: $0) ? date.formatted(style.year()) : nil }
    )
  }

  /// "2027": the year of a moment, in the learner's time zone.
  static func year(_ moment: Date) -> String {
    moment.formatted(.dateTime.year().locale(.appLanguage))
  }
}

/// Where a date sits on the screen (main's `DateRole`), so a screen asks by role and every screen
/// writes the date one way.
enum DateRole {
  /// A data row or a facts line: "Nov 20".
  case row
  /// A month in a row: "Nov".
  case rowMonth
  /// A date inside a sentence: "November 20".
  case sentence
  /// A month inside a sentence: "November".
  case sentenceMonth
  /// A weekday's name: "Friday".
  case weekday
  /// A year alone: "2031".
  case year

  /// A calendar day is read in UTC, so it never moves with the device's zone; an instant in the
  /// learner's.
  fileprivate func style(
    weekday: Bool, timeZone: TimeZone = .gmt, locale: Locale = .appLanguage
  ) -> Date.FormatStyle {
    let style = Date.FormatStyle(locale: locale, timeZone: timeZone)

    switch self {
    case .row:
      return weekday
        ? style.weekday(.abbreviated).month(.abbreviated).day() : style.month(.abbreviated).day()
    case .rowMonth:
      return style.month(.abbreviated)
    case .sentence:
      return weekday ? style.weekday(.wide).month(.wide).day() : style.month(.wide).day()
    case .sentenceMonth:
      return style.month(.wide)
    case .weekday:
      return style.weekday(.wide)
    case .year:
      return style.year()
    }
  }
}

/// How finely a date is said: an estimate far away names its month, or only its year.
enum DateGrain {
  case day
  case month
  case year
}

/// Whether a date names its year: by default only in another year than today's (main's rule).
enum DateYear {
  case always
  case inAnotherYear
  case never
}
