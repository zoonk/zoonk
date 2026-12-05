import Foundation

struct LessonStepResult: Hashable, Sendable {
  struct Correction: Hashable, Sendable {
    let wrong: String
    let right: String
  }

  struct KeyPoint: Hashable, Sendable {
    let text: String
    let met: Bool
  }

  var isCorrect: Bool
  var answerText: String?
  var correctAnswer: String?
  var feedback: String?
  /// False for an answer the server didn't check: a typed answer it recognized without grading,
  /// or an answer to a screen fixed after the learner started, which counts neither way.
  var checked = true
  var corrections: [Correction] = []
  var keyPoints: [KeyPoint]?
  /// Partial credit from 0 to 1 (typed and spoken answers, challenges).
  var score: Double?
  /// A typed answer right apart from a typo: the right spelling.
  var spelling: String?
  /// A spoken answer's words as heard.
  var heard: SpokenHeard?
  var savedMistake = false
  /// The id a device-graded answer is saved under, so a late server reply about an earlier
  /// answer to the same screen can't change this one.
  var attemptId: String?
  /// "I don't know yet": the screen's good answer, shown without a verdict.
  var isSampleAnswer = false
  /// "I said it right" took a wrong spoken take back: it counts neither way.
  var isDisputed = false

  init(_ grade: LocalGrade, attemptId: String? = nil) {
    isCorrect = grade.isCorrect
    answerText = grade.answerText
    correctAnswer = grade.correctAnswer
    feedback = grade.feedback
    self.attemptId = attemptId
  }

  init(isCorrect: Bool, answerText: String?, correctAnswer: String?, feedback: String?) {
    self.isCorrect = isCorrect
    self.answerText = answerText
    self.correctAnswer = correctAnswer
    self.feedback = feedback
  }
}

extension LessonStepResult {
  /// "I said it right" took the take back: the screen stays answered, counting neither way, with
  /// nothing left to correct.
  mutating func countNeitherWay() {
    isDisputed = true
    checked = false
    isCorrect = false
    correctAnswer = nil
    feedback = nil
    score = nil
  }

  /// It counts neither way.
  static func sampleAnswer(_ text: String) -> LessonStepResult {
    var result = LessonStepResult(
      isCorrect: false, answerText: nil, correctAnswer: nil, feedback: nil)
    result.isSampleAnswer = true
    result.correctAnswer = text
    return result
  }
}

struct LessonHyperdriveStart: Hashable, Sendable {
  /// Screens answered right before this run: a right answer on them doesn't build Hyperdrive.
  let knownStepIds: Set<String>
  /// Right answers in a row in the session before this run, 0 outside one.
  let streak: Int

  static let none = LessonHyperdriveStart(knownStepIds: [], streak: 0)
}

/// Oldest first. `answer` is nil for a recording, whose words are the result's `answerText`, and
/// for an answer that no longer fits its screen.
struct LessonRunAnswer: Hashable, Sendable {
  let stepId: String
  let answeredAt: Date
  let answer: LessonAnswer?
  let result: LessonStepResult

  var isCorrect: Bool { result.isCorrect }
  /// False for a take "I said it right" took back.
  var counts: Bool { !result.isDisputed }
}

enum LessonRunRefusal: Hashable, Sendable, Error {
  enum Tier: Hashable, Sendable {
    case guest, free, plus
  }

  /// The day's cap, a guest's for good, or a monthly cap, where each use comes back 30 days after
  /// it was made, `availableAt` is when the next one does and `total` how many the 30 days give.
  enum Period: Hashable, Sendable {
    case day, total
    case last30Days(availableAt: Date?, total: Int?)
  }

  case failed
  /// The plan's lessons are used up: a guest signs up, a free learner upgrades, Plus comes back later.
  case limitReached(tier: Tier, period: Period)
  case notFound
  /// Over at `until`: the server's wait, counted from when this device received it.
  case slowDown(until: Date)
}

struct LessonCompletionSummary: Hashable, Sendable {
  let brainPower: Int
  let totalBrainPower: Double
  let correctCount: Int
  let incorrectCount: Int
  let energyDelta: Double
  let seconds: Int
  let isFirstCompletion: Bool
  let day: DayResult?
  /// When the lesson was one of the session's blocks.
  let block: BlockMoment?
  let finishedChapter: Components.Schemas.FinishedChapter?
  /// Set when this was the goal's first lesson, started before the learner saw their plan.
  var planReveal: PlanRevealLead?
  /// After a run of easy lessons: a check that can skip what the learner already knows.
  var placementOffer: LevelCheckOffer?
  var story: CompletionStory?
}

/// Main's `LevelCheckOffer`: the quick test, or a language level's test-out.
struct LevelCheckOffer: Hashable, Sendable, Decodable {
  enum Kind: String, Hashable, Sendable, Decodable {
    case quick
    case levelTestOut
  }

  let goalId: String
  let kind: Kind
  /// The level a test-out checks, such as B2.
  var level: String?
}

/// Where the goal's first lesson leads when the learner hasn't seen their plan yet.
struct PlanRevealLead: Hashable, Sendable {
  let goalID: String
  let goalTitle: String
  /// False while the plan is still being built.
  let planReady: Bool
}
