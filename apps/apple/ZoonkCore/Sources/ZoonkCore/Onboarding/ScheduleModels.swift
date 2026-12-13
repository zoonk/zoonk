import Foundation

/// When a plan without a date finishes at a pace, as core forecasts it: by its month while it's
/// near, by its year once it's far, and with no date once it's past the years a plan lays out.
public enum PlanForecast: Equatable, Sendable {
  public enum Precision: String, Decodable, Sendable {
    case month
    case year
  }

  /// Why a forecast has no date. Only `beyondHorizon` is a finish to show.
  public enum Reason: String, Decodable, Sendable {
    case beyondHorizon
    case noStudyDays
    case nothingLeft
  }

  case month(String)
  case year(String)
  case beyond

  public init?(date: String?, precision: Precision?, reason: Reason?) {
    if let date {
      self = precision == .year ? .year(date) : .month(date)
    } else if reason == .beyondHorizon {
      self = .beyond
    } else {
      return nil
    }
  }

  public var isoDate: String? {
    switch self {
    case .month(let date), .year(let date): date
    case .beyond: nil
    }
  }
}

/// Study days Sunday first.
public struct ScheduleWeek: Hashable, Sendable {
  public var studyDays: [Int]
  public var weekendMinutes: Int?

  public init(studyDays: [Int], weekendMinutes: Int? = nil) {
    self.studyDays = studyDays
    self.weekendMinutes = weekendMinutes
  }
}

/// Whether the plan can answer the time question yet: not while it's built, while it owes placement
/// or while it waits for its exam's official documents to be read (`readingNotice`).
public struct PlanReadiness: Equatable, Sendable {
  public let ready: Bool
  public let readingNotice: Bool

  public init(ready: Bool, readingNotice: Bool) {
    self.ready = ready
    self.readingNotice = readingNotice
  }
}

/// An answer about the plan, which isn't `ready` while the plan can't answer yet.
public protocol PlanAnswer: Equatable, Sendable {
  var ready: Bool { get }
  var readingNotice: Bool { get }
}

extension PlanAnswer {
  public var readiness: PlanReadiness { PlanReadiness(ready: ready, readingNotice: readingNotice) }
}

/// The day the goals typed together share, split as saving the schedule splits it: this goal's
/// minutes and the others' together.
public struct DaySplit: Decodable, Equatable, Sendable {
  public let mine: Int
  public let others: Int
  public let rest: Int

  public init(mine: Int, others: Int, rest: Int) {
    self.mine = mine
    self.others = others
    self.rest = rest
  }
}

/// A daily time the time question offers, with core's split of it.
public struct TimeChoice: Equatable, Sendable {
  public let minutes: Int
  public let split: DaySplit?

  public init(minutes: Int, split: DaySplit?) {
    self.minutes = minutes
    self.split = split
  }
}

public struct TimeAdvice: PlanAnswer, Decodable {
  /// When a goal without a date finishes at this time.
  public let endDate: String?
  public let finishReason: PlanForecast.Reason?
  /// For an exam studying everything: when everything ends at this time, once the plan holds it.
  public let fullCourseEndDate: String?
  public let precision: PlanForecast.Precision?
  public let readingNotice: Bool
  public let ready: Bool

  public init(
    endDate: String?,
    finishReason: PlanForecast.Reason?,
    fullCourseEndDate: String?,
    precision: PlanForecast.Precision?,
    readingNotice: Bool,
    ready: Bool
  ) {
    self.endDate = endDate
    self.finishReason = finishReason
    self.fullCourseEndDate = fullCourseEndDate
    self.precision = precision
    self.readingNotice = readingNotice
    self.ready = ready
  }

  public var forecast: PlanForecast? {
    PlanForecast(date: endDate, precision: precision, reason: finishReason)
  }
}

public struct TimeToCover: PlanAnswer, Decodable {
  public struct Suggested: Equatable, Sendable, Decodable {
    /// `focus` is what's worth most first, never to be said to cover everything.
    public enum Kind: String, Sendable, Decodable {
      case everything
      case focus
    }

    public let kind: Kind
    public let minutes: Int
    public let split: DaySplit?

    public init(kind: Kind, minutes: Int, split: DaySplit?) {
      self.kind = kind
      self.minutes = minutes
      self.split = split
    }
  }

  /// For a goal that isn't an exam: the date its saved time covers everything by.
  public let fittingDate: String?
  public let pastDate: Bool
  public let readingNotice: Bool
  public let ready: Bool
  /// The time the question starts on, never more than 4 hours: what covers everything, else what's
  /// worth most first.
  public let suggested: Suggested?
  public let targetDate: String?
  public let targetDateNamedMonth: Bool

  public init(
    fittingDate: String?,
    pastDate: Bool,
    readingNotice: Bool,
    ready: Bool,
    suggested: Suggested?,
    targetDate: String?,
    targetDateNamedMonth: Bool
  ) {
    self.fittingDate = fittingDate
    self.pastDate = pastDate
    self.readingNotice = readingNotice
    self.ready = ready
    self.suggested = suggested
    self.targetDate = targetDate
    self.targetDateNamedMonth = targetDateNamedMonth
  }
}
