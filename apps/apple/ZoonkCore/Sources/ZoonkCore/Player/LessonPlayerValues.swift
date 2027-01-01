import Foundation

public struct LessonStepResult: Hashable, Sendable {
  public struct Correction: Hashable, Sendable {
    public let wrong: String
    public let right: String

    public init(wrong: String, right: String) {
      self.wrong = wrong
      self.right = right
    }
  }

  public struct KeyPoint: Hashable, Sendable {
    public let text: String
    public let met: Bool

    public init(text: String, met: Bool) {
      self.text = text
      self.met = met
    }
  }

  public struct PracticeFeedback: Hashable, Sendable {
    public enum Kind: String, Hashable, Sendable { case conflict, revision, strength }
    public let kind: Kind
    public let quote: String
    public let explanation: String
    public init(kind: Kind, quote: String, explanation: String) {
      self.kind = kind
      self.quote = quote
      self.explanation = explanation
    }
  }
  public var practiceStatus: String?
  public var practiceFeedback: PracticeFeedback?
  public var expectedPairs: [String: String]?
  public var reasons: [String: String]?
  public var setupReadings: JSONValue?
  public var sketch: ActivityAnswer?
  public var isCorrect: Bool
  public var answerText: String?
  public var correctAnswer: String?
  public var feedback: String?
  /// False for an answer the server didn't check: a typed answer it recognized without grading,
  /// or an answer to a screen fixed after the learner started, which counts neither way.
  public var checked = true
  /// A school's teacher reads this answer, so nobody has judged it yet.
  public var waitsForTeacher = false
  public var corrections: [Correction] = []
  public var keyPoints: [KeyPoint]?
  /// Partial credit from 0 to 1 (typed and spoken answers).
  public var score: Double?
  /// A typed answer right apart from a typo: the right spelling.
  public var spelling: String?
  public var heard: SpokenHeard?
  public var savedMistake = false
  /// The id a device-graded answer is saved under, so a late server reply about an earlier
  /// answer to the same screen can't change this one.
  public var attemptId: String?
  /// "I don't know yet": the screen's good answer, shown without a verdict.
  public var isSampleAnswer = false
  /// "I said it right" took a wrong spoken take back: it counts neither way.
  public var isDisputed = false
  /// Asked only so someone decides first, as on a company's page: nothing counts, keeps or repeats
  /// it.
  public var isGuess = false

  public init(_ grade: LocalGrade, attemptId: String? = nil) {
    checked = grade.unscored != true
    isCorrect = grade.isCorrect
    answerText = grade.answerText
    correctAnswer = grade.correctAnswer
    feedback = grade.feedback
    self.attemptId = attemptId
  }

  public init(isCorrect: Bool, answerText: String?, correctAnswer: String?, feedback: String?) {
    self.isCorrect = isCorrect
    self.answerText = answerText
    self.correctAnswer = correctAnswer
    self.feedback = feedback
  }
}

extension LessonStepResult {
  /// "I said it right" took the take back: the screen stays answered, counting neither way, with
  /// nothing left to correct.
  public mutating func countNeitherWay() {
    isDisputed = true
    checked = false
    isCorrect = false
    correctAnswer = nil
    feedback = nil
    score = nil
  }

  /// It counts neither way.
  public static func sampleAnswer(_ text: String) -> LessonStepResult {
    var result = LessonStepResult(
      isCorrect: false, answerText: nil, correctAnswer: nil, feedback: nil)
    result.isSampleAnswer = true
    result.correctAnswer = text
    return result
  }
}

public struct LessonHyperdriveStart: Hashable, Sendable {
  /// Screens answered right before this run: a right answer on them doesn't build Hyperdrive.
  public let knownStepIds: Set<String>
  /// Right answers in a row in the session before this run, 0 outside one.
  public let streak: Int

  public init(knownStepIds: Set<String>, streak: Int) {
    self.knownStepIds = knownStepIds
    self.streak = streak
  }

  public static let none = LessonHyperdriveStart(knownStepIds: [], streak: 0)
}

/// Oldest first. `answer` is nil for a recording, whose words are the result's `answerText`, and
/// for an answer that no longer fits its screen.
public struct LessonRunAnswer: Hashable, Sendable {
  public let stepId: String
  public let answeredAt: Date
  public let answer: LessonAnswer?
  public let result: LessonStepResult

  public init(
    stepId: String, answeredAt: Date, answer: LessonAnswer?, result: LessonStepResult,
    isCorrect: Bool? = nil, counted: Bool? = nil
  ) {
    self.stepId = stepId
    self.answeredAt = answeredAt
    self.answer = answer
    self.result = result
    self.isCorrect = isCorrect ?? result.isCorrect
    counts = (counted ?? result.checked) && !result.isDisputed
  }

  public let isCorrect: Bool
  public let counts: Bool
}

extension [LessonRunAnswer] {
  /// These and the ones this device still holds. One it holds after the server saved it, with only
  /// the reply lost, counts once. The server records nothing on a screen once a right answer settles
  /// it, so a held answer behind one never counts.
  public func adding(held: [LessonRunAnswer], on steps: [String: LessonStep]) -> [LessonRunAnswer] {
    held.filter { own in !contains { $0.stepId == own.stepId && $0.answer == own.answer } }
      .reduce(self) { all, answer in
        let tries = all.filter { $0.stepId == answer.stepId }
        return steps[answer.stepId]?.isSettled(by: tries) == true ? all : all + [answer]
      }
  }
}

public enum LessonRunRefusal: Hashable, Sendable, Error {
  /// The day's cap, a guest's for good, or a monthly cap, where each use comes back 30 days after
  /// it was made, `availableAt` is when the next one does and `total` how many the 30 days give.
  public enum Period: Hashable, Sendable {
    case day, total
    case last30Days(availableAt: Date?, total: Int?)
  }

  case failed
  /// The plan's lessons are used up: a guest signs up, a free learner upgrades, Plus comes back later.
  case limitReached(tier: LearnerTier, period: Period)
  case notFound
  /// Over at `until`: the server's wait, counted from when this device received it.
  case slowDown(until: Date)
}

/// Main's `LevelCheckOffer`: the quick test, or a language level's test-out.
public struct LevelCheckOffer: Hashable, Sendable, Decodable {
  public enum Kind: String, Hashable, Sendable, Decodable {
    case quick
    case levelTestOut
  }

  public let goalId: String
  public let kind: Kind
  /// The level a test-out checks, such as B2.
  public var level: String?

  public init(goalId: String, kind: Kind, level: String? = nil) {
    self.goalId = goalId
    self.kind = kind
    self.level = level
  }
}

/// Where the goal's first lesson leads when the learner hasn't seen their plan yet.
public struct PlanRevealLead: Hashable, Sendable {
  public let goalID: String
  public let goalTitle: String
  /// Lesson 1 came before the plan's questions: its end offers Personalize once.
  public let questionsLater: Bool
  /// The plan's questions left, the level test not included.
  public let planQuestions: Int
  /// How long a language goal's level test takes, when it's offered with the questions.
  public let testMinutes: Int?
  /// False while the plan is still being built: "See plan" leads to its wait, which counts it.
  public let planReady: Bool

  public init(
    goalID: String, goalTitle: String, questionsLater: Bool = false, planQuestions: Int = 0,
    testMinutes: Int? = nil, planReady: Bool = true
  ) {
    self.goalID = goalID
    self.goalTitle = goalTitle
    self.questionsLater = questionsLater
    self.planQuestions = planQuestions
    self.testMinutes = testMinutes
    self.planReady = planReady
  }
}
