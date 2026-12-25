import Foundation

/// A course's open test: one test of up to `questions` answers that looks for where the learner
/// starts. Core fixes its ceiling when it starts; the screens only say it.
struct PlacementAttempt: Decodable, Equatable, Sendable {
  let answered: Int
  /// The chapter the next question asks about.
  let chapter: String?
  let estimatedMinutes: Int
  let id: String
  let questions: Int
}

/// The levels a skill's answers place it between, such as B1 to B2.
struct LevelRange: Decodable, Hashable, Sendable {
  let high: String
  let low: String

  /// "B1–B2": never one level the answers can't promise.
  var shown: String { low == high ? low : "\(low)–\(high)" }
}

/// What a course's test asks before it starts: its ceiling and about how long it takes.
struct CoursePlacementOffer: Decodable, Equatable, Sendable {
  let estimatedMinutes: Int
  let questions: Int
}

/// A course as a test's result draws it: its lessons, and the ones behind the learner.
struct PlacementCourse: Decodable, Equatable, Sendable {
  /// Lessons already behind the learner for any other reason than this start, such as studied.
  let done: Int
  let lessons: Int
  /// Lessons the learner starts past.
  let skipped: Int
}

/// The last finished test, which stays readable while another is open. A language course's also
/// has each skill's range and the levels it skipped; a course's, where the learner starts and the
/// lesson the plan goes on with.
struct PlacementTestResult: Decodable, Equatable, Sendable {
  struct NextLesson: Decodable, Equatable, Sendable {
    let id: String
    let title: String
    var chapter: String?
  }

  var attemptId: String?
  var changeId: String?
  var heldUntilTomorrow: Bool?
  let finishedAt: Date
  let lessonsSkipped: Int
  var startLevel: String?
  var startingSkill: String?
  var levelsSkipped: [String]?
  var nextLesson: NextLesson?
  /// The number of the stage the course goes on from; nil before the plan has one.
  var stage: Int?
  /// The course as the result draws it; nil when the result came before the plan.
  var course: PlacementCourse?
  var ranges: [String: LevelRange]?

  struct SkillRange: Hashable, Sendable {
    let skill: LevelTest.Skill
    let range: LevelRange
  }

  /// Reading's and listening's ranges, in that order, for the skills the test placed: a skill has
  /// one only once its questions were finished.
  var skillRanges: [SkillRange] {
    Self.skillRanges(in: ranges ?? [:])
  }

  static func skillRanges(in ranges: [String: LevelRange]) -> [SkillRange] {
    [LevelTest.Skill.reading, .listening].compactMap { skill in
      ranges[skill.rawValue].map { SkillRange(skill: skill, range: $0) }
    }
  }

}

/// The plan's way into the test of what the learner already knows (a learn or language course's;
/// an exam has its Focus test), and its last result.
struct PlanPlacementTest: Decodable, Equatable, Sendable {
  enum Kind: String, Decodable, Sendable {
    case learn
    case language
  }

  enum State: String, Decodable, Sendable {
    case start
    case `continue`
    case result
  }

  let attempt: PlacementAttempt?
  /// A language's open level test: its answers and its ceiling.
  var answered: Int?
  var total: Int?
  let estimatedMinutes: Int
  let kind: Kind
  /// A language course's next level the learner can test out of; nil when none is left.
  var nextTestOutLevel: String?
  var offer: CoursePlacementOffer?
  let result: PlacementTestResult?
  let state: State

  var languageResult: PlacementTestResult? { kind == .language ? result : nil }

  /// Something to open: a test to start or go on with, or the last one's result. A course with
  /// neither has no row.
  var isShown: Bool {
    guard kind == .learn else { return !(state == .start && estimatedMinutes == 0) }
    return attempt != nil || offer != nil || result != nil
  }
}
