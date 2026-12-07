import Foundation

enum PlanEdit: Encodable, Equatable, Sendable {
  /// A language course's level to go up to, such as B1.
  case aim(String)
  case dailyMinutes(Int)
  /// The subjects to focus on: they come first and get more depth.
  case focusAreas([String])
  case languageFocus(LanguageFocus)
  /// An operation the API offered as it is (a fit offer's), sent back unchanged.
  case operation(JSONValue)
  case baseChoices([(skillId: String, choice: BaseChoice)])
  /// `easier`, `standard` or `harder`.
  case difficultyBias(String)
  /// Studying everything, even after an exam, with no end date.
  case fullCourse(Bool)
  /// `moreExplanation`, `balanced` or `morePractice`.
  case practiceBias(String)
  case restoreActivities([String])
  /// Brings subjects the learner took out back into the plan.
  case restoreAreas([String])
  case skipActivities([String])
  /// A new date, or nil for none: a goal that isn't an exam studies everything at its own pace.
  case targetDate(String?)
  /// Minutes for some weekdays (Sunday 0); 0 makes them rest days.
  case weekdayMinutes(Int, weekdays: [Int])
  /// `weekly`, `biweekly` or `finalWeeks`.
  case writtenCadence(String)

  /// Two edits are the same when they send the same operation.
  static func == (lhs: PlanEdit, rhs: PlanEdit) -> Bool {
    let encoder = JSONEncoder()
    encoder.outputFormatting = .sortedKeys
    return (try? encoder.encode(lhs)) == (try? encoder.encode(rhs))
  }

  private enum CodingKeys: String, CodingKey {
    case activities
    case aim
    case areas
    case bias
    case cadence
    case choices
    case focus
    case fullCourse
    case kind
    case minutes
    case targetDate
    case weekdays
  }

  private struct BaseChoiceInput: Encodable {
    let choice: BaseChoice
    let skillId: String
  }

  func encode(to encoder: any Encoder) throws {
    if case .operation(let operation) = self {
      try operation.encode(to: encoder)
      return
    }

    var container = encoder.container(keyedBy: CodingKeys.self)

    switch self {
    case .aim(let aim):
      try container.encode("setAim", forKey: .kind)
      try container.encode(aim, forKey: .aim)
    case .dailyMinutes(let minutes):
      try container.encode("setDailyMinutes", forKey: .kind)
      try container.encode(minutes, forKey: .minutes)
    case .focusAreas(let areas):
      try container.encode("focusAreas", forKey: .kind)
      try container.encode(areas, forKey: .areas)
    case .languageFocus(let focus):
      try container.encode("setLanguageFocus", forKey: .kind)
      try container.encode(focus, forKey: .focus)
    case .baseChoices(let choices):
      try container.encode("setBaseChoices", forKey: .kind)
      try container.encode(
        choices.map { BaseChoiceInput(choice: $0.choice, skillId: $0.skillId) }, forKey: .choices)
    case .difficultyBias(let bias):
      try container.encode("setDifficultyBias", forKey: .kind)
      try container.encode(bias, forKey: .bias)
    case .fullCourse(let fullCourse):
      try container.encode("setFullCourse", forKey: .kind)
      try container.encode(fullCourse, forKey: .fullCourse)
    case .practiceBias(let bias):
      try container.encode("setPracticeBias", forKey: .kind)
      try container.encode(bias, forKey: .bias)
    case .restoreActivities(let activities):
      try container.encode("restoreActivities", forKey: .kind)
      try container.encode(activities, forKey: .activities)
    case .restoreAreas(let areas):
      try container.encode("restoreAreas", forKey: .kind)
      try container.encode(areas, forKey: .areas)
    case .skipActivities(let activities):
      try container.encode("skipActivities", forKey: .kind)
      try container.encode(activities, forKey: .activities)
    case .targetDate(let date):
      try container.encode("setTargetDate", forKey: .kind)

      if let date {
        try container.encode(date, forKey: .targetDate)
      } else {
        try container.encodeNil(forKey: .targetDate)
      }
    case .weekdayMinutes(let minutes, let weekdays):
      try container.encode("setWeekdayMinutes", forKey: .kind)
      try container.encode(minutes, forKey: .minutes)
      try container.encode(weekdays, forKey: .weekdays)
    case .writtenCadence(let cadence):
      try container.encode("setWrittenCadence", forKey: .kind)
      try container.encode(cadence, forKey: .cadence)
    case .operation:
      break
    }
  }
}

struct PlanEffect: Decodable, Equatable, Sendable {
  struct Move<Value: Decodable & Equatable & Sendable>: Decodable, Equatable, Sendable {
    let after: Value
    let before: Value
  }

  struct NamedMove: Decodable, Equatable, Sendable {
    let after: String
    let before: String
    /// For moving the phase dates: the phase's challenge would come before its lessons.
    var lessonsFirst: Bool?
    let name: String
    /// For moving the phase dates: the phase's challenge falls on a rest day.
    var restDay: Bool?
  }

  struct AreaStart: Decodable, Equatable, Sendable {
    let after: String?
    let area: String
    let before: String?
    /// With `leftOut`, when no daily time up to 4 hours brings it in: the end date that does.
    var date: String?
    /// It still has no lesson: its lessons don't fit by the plan's date, even with the focus.
    var leftOut: Bool?
    /// With `leftOut`, the least daily time that brings it in.
    var minutes: Int?
  }

  struct ReviewFirst: Decodable, Equatable, Sendable {
    let areas: [String]
    let date: String
  }

  struct AreaMove<Value: Decodable & Equatable & Sendable>: Decodable, Equatable, Sendable {
    let after: Value
    let area: String
    let before: Value
  }

  struct AreaEnd: Decodable, Equatable, Sendable {
    let after: String
    let area: String
    let before: String
    /// Negative when it has fewer to go; absent when its end moves by rounding only.
    let lessonsGained: Int?
  }

  struct Topics: Decodable, Equatable, Sendable {
    let area: String
    let topics: [String]
  }

  struct UnwrittenLeftOut: Decodable, Equatable, Sendable {
    let lessons: Int
    let skill: String
  }

  struct AudienceMove: Decodable, Equatable, Sendable {
    let after: String
    let before: String
    var cause: String?
  }

  struct WeeklyEvents: Decodable, Equatable, Sendable {
    let after: Int
    let before: Int
    /// `mock` or `challenge`.
    let kind: String
  }

  /// The day the topics a learner adds start.
  var addedTopicsStart: String?
  let areaEnds: [AreaEnd]?
  let areaLessons: [AreaMove<Int>]?
  var areaStarts: [AreaStart]?
  var audience: AudienceMove?
  let endDateAfter: String?
  let endDateBefore: String?
  var endPrecisionAfter: PlanForecast.Precision?
  var endPrecisionBefore: PlanForecast.Precision?
  /// For `coverageChanged`: the learner's placement answers made it.
  var fromPlacement: Bool?
  let lessonsAdded: Int
  let lessonsAddedEstimated: Bool?
  let lessonsLeftOut: [String]?
  let lessonsRemoved: Int
  let nextMock: Move<String>?
  /// For `noticeChanged`: the subjects and topics that left when the plan followed the official
  /// guide, in the old plan's order.
  var noticeRemoved: [String]?
  /// For moving the phase dates: outcome skills that moving them fits in, by name.
  var outcomesAdded: [String]?
  let phaseEnds: [NamedMove]?
  var reviewFirst: ReviewFirst?
  let topicsAdded: [Topics]?
  let topicsLeftOut: [Topics]?
  let unwrittenLeftOut: [UnwrittenLeftOut]?
  let weeklyEvents: WeeklyEvents?
}

struct PlanChangePreview: Decodable, Equatable, Sendable {
  struct Feasibility: Decodable, Equatable, Sendable {
    let coveredShare: Double
    let fits: Bool
    /// `exam` or `goal`.
    let measure: String
  }

  let effect: PlanEffect?
  let feasibility: Feasibility?
  /// When a plan without a date would finish after the change.
  let finishDate: String?
  var finishReason: PlanForecast.Reason?
  var precision: PlanForecast.Precision?
  let ready: Bool
  let unchanged: Bool

  var forecast: PlanForecast? {
    PlanForecast(date: finishDate, precision: precision, reason: finishReason)
  }
}

struct AppliedPlanChange: Decodable, Equatable, Identifiable, Sendable {
  let canUndo: Bool
  let effect: PlanEffect?
  let id: String
  /// `applied`, or `undone` for the latest change a new one set back by hand.
  let status: String
  /// `changed` when today's session follows the change, `unchanged` when it starts tomorrow.
  let todaySession: String?
}

enum PlanChangeOutcome: Equatable, Sendable {
  case applied(AppliedPlanChange)
  /// Saved without moving a lesson (a focus taken back): the plan is read again.
  case saved
  case invalid
  /// `remedy`: what fits more of the subjects a focus names, with `cantMove`.
  case unchanged(UnchangedReason?, remedy: FocusRemedy? = nil)
  /// It set back by hand what the latest change set, so core undid that change (`undoSetBack`).
  case undone
}

/// Why a change left the plan as it is: what it asks is in already, or nothing can move earlier.
enum UnchangedReason: String, Decodable, Sendable {
  case alreadyIn
  case cantMove
}

/// What fits more of a focus that doesn't fit: the least daily time, or else a later end date.
enum FocusRemedy: Equatable, Sendable {
  case minutes(Int)
  case date(String)

  init?(minutes: Int?, date: String?) {
    if let minutes {
      self = .minutes(minutes)
    } else if let date {
      self = .date(date)
    } else {
      return nil
    }
  }

  /// The change that applies it, sent with the focus it brings in.
  var edit: PlanEdit {
    switch self {
    case .minutes(let minutes): .dailyMinutes(minutes)
    case .date(let date): .targetDate(date)
    }
  }
}

struct PlanBasesAdvice: Decodable, Equatable, Sendable {
  let ready: Bool
  let recommended: BaseChoice?
}

enum ToolChoice: String, Sendable {
  case have
  case none
  case setup
}
