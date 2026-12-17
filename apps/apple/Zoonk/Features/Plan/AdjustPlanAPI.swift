import Foundation

enum PlanEdit: Encodable, Equatable, Sendable {
  /// A language course's level to go up to, such as B1.
  case aim(String)
  /// The subjects to focus on: they come first and get more depth.
  case focusAreas([String])
  case languageFocus(LanguageFocus)
  /// An operation the API offered as it is (a fit offer's), sent back unchanged.
  case operation(JSONValue)
  case baseChoices([(skillId: String, choice: BaseChoice)])
  /// `easier`, `standard` or `harder`.
  case difficultyBias(String)
  /// Keep studying the plan after the exam.
  case fullCourse(Bool)
  case mockCadence(MockCadence)
  /// The practice after the learner's blocks, kept until they change it.
  case practice(PracticeAmount)
  case restoreActivities([String])
  /// The daily review, kept on or off until they change it.
  case review(off: Bool)
  /// Brings subjects the learner took out back into the plan.
  case restoreAreas([String])
  case skipActivities([String])
  /// The exam's day.
  case examDate(String)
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
    case amount
    case areas
    case bias
    case cadence
    case choices
    case focus
    case fullCourse
    case kind
    case off
    case targetDate
    case until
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
    case .mockCadence(let cadence):
      try container.encode("setMockCadence", forKey: .kind)
      try container.encode(cadence, forKey: .cadence)
    case .practice(let amount):
      try container.encode("setPractice", forKey: .kind)
      try container.encode(amount, forKey: .amount)
      try container.encodeNil(forKey: .until)
    case .review(let off):
      try container.encode("setReview", forKey: .kind)
      try container.encode(off, forKey: .off)
      try container.encodeNil(forKey: .until)
    case .restoreActivities(let activities):
      try container.encode("restoreActivities", forKey: .kind)
      try container.encode(activities, forKey: .activities)
    case .restoreAreas(let areas):
      try container.encode("restoreAreas", forKey: .kind)
      try container.encode(areas, forKey: .areas)
    case .skipActivities(let activities):
      try container.encode("skipActivities", forKey: .kind)
      try container.encode(activities, forKey: .activities)
    case .examDate(let date):
      try container.encode("setTargetDate", forKey: .kind)
      try container.encode(date, forKey: .targetDate)
    case .writtenCadence(let cadence):
      try container.encode("setWrittenCadence", forKey: .kind)
      try container.encode(cadence, forKey: .cadence)
    case .operation:
      break
    }
  }
}

/// What a plan change does: the lessons it adds and takes out and the topics they're from, or whom
/// the lessons ahead are written for.
struct PlanEffect: Decodable, Equatable, Sendable {
  struct AudienceMove: Decodable, Equatable, Sendable {
    let after: String
    let before: String
  }

  var audience: AudienceMove?
  let lessonsAdded: Int
  let lessonsRemoved: Int
  /// The topics the lessons are from.
  var topics: [String]?

  var movesLessons: Bool { lessonsAdded + lessonsRemoved > 0 }
}

struct PlanChangePreview: Decodable, Equatable, Sendable {
  let effect: PlanEffect?
  let ready: Bool
  let unchanged: Bool
}

struct AppliedPlanChange: Decodable, Equatable, Identifiable, Sendable {
  let canUndo: Bool
  let effect: PlanEffect?
  let id: String
  /// `applied`, or `undone` for the latest change a new one set back by hand.
  let status: String

  /// The same change once the plan refused to undo it.
  var withoutUndo: AppliedPlanChange {
    AppliedPlanChange(canUndo: false, effect: effect, id: id, status: status)
  }
}

enum PlanChangeOutcome: Equatable, Sendable {
  case applied(AppliedPlanChange)
  /// Saved without moving a lesson (a focus taken back): the plan is read again.
  case saved
  case invalid
  case unchanged(UnchangedReason?)
  /// It set back by hand what the latest change set, so core undid that change (`undoSetBack`).
  case undone
}

/// Why a change left the plan as it is: what it asks is in already, or nothing can move earlier.
enum UnchangedReason: String, Decodable, Sendable {
  case alreadyIn
  case cantMove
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
