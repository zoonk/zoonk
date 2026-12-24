import Foundation

/// A blank answer can come from either: Leave blank with Check, or the not-sure button.
enum AnswerSender: Sendable {
  case check, notSure
}

struct PracticeFeedback: Hashable, Sendable, Decodable {
  struct Hyperdrive: Hashable, Sendable, Decodable {
    let level: Int
    let streak: Int
  }

  /// A statement left blank where a wrong answer cancels a right one: neither right nor a mistake.
  var blank: Bool
  /// Null in checkpoints until they end.
  var correctAnswer: PracticeAnswer?
  var formattedAnswer: String?
  var explanation: String?
  var hyperdrive: Hyperdrive
  var isCorrect: Bool
  var mistakeFixed: Bool
  var reinforcementLessons: Int?
  var savedToNotebook: Bool
  var transcript: [PracticeTranscriptLine]?
  var trap: String?
  var workedSteps: [String]
}

/// A swipe capsule scores net.
struct PracticeCapsule: Hashable, Sendable, Decodable {
  enum Format: String, Decodable, Sendable { case matchPairs, rapidFire, swipe }

  let format: Format
  let key: String
}

struct PracticeBlockCheckpoint: Hashable, Sendable, Decodable {
  enum Kind: String, Decodable, Sendable { case boss, finalBoss, weekly }

  let kind: Kind
  let passMark: Int
  let rematch: Bool
}

struct PracticeBlock: Hashable, Sendable, Decodable {
  typealias Kind = StudyBlockKind

  let capsules: [PracticeCapsule]
  let checkpoint: PracticeBlockCheckpoint?
  let estimatedMinutes: Int
  let fullReview: Bool
  let id: String
  let kind: Kind
  let mistakesOnly: Bool
  let netScored: Bool
  let questions: Int
  let status: Status
  let title: String?
  let topics: [String]

  enum Status: String, Decodable, Sendable { case active, completed, skipped }
}

extension PracticeBlock {
  /// Named as the stop that opened it, so Today's row and the questions read one name.
  var displayTitle: String {
    if let checkpoint, checkpoint.kind != .weekly {
      return String(localized: CheckpointCopy.title)
    }

    if fullReview {
      return LearnKind.test.name
    }

    if kind == .review {
      return LearnKind.review.name
    }

    if mistakesOnly {
      return String(
        localized: "Practice mistakes", table: "Today", comment: "A block fixing mistakes")
    }

    if let title {
      return String(
        localized: "practiceSubject", defaultValue: "Practice: \(title)", table: "Today",
        comment:
          "A block practising one subject the learner chose. {subject} names it, like \"Percentages\"."
      )
    }

    return LearnKind.practice.name
  }
}

/// Questions never come with their answers.
struct QuestionBlockDetail: Hashable, Sendable, Decodable {
  var block: PracticeBlock
  /// False in checkpoints: a duel without hints.
  var hints: Bool
  /// The set an instrument course's block plays in place of questions.
  var play: PlayScore?
  var questions: [PracticeQuestion]
  /// A sentence to say out loud in place of some of the questions, in a plan that leans toward
  /// conversation.
  var sayIt: StudySayIt?
  var trueFalseLabels: PracticeTrueFalseLabels
}

/// A practice or review block's sentence to say out loud: the lesson speaking screen the learner
/// met, the questions it takes the place of, and its one answer once given.
struct StudySayIt: Hashable, Sendable, Decodable {
  struct Answered: Hashable, Sendable, Decodable {
    let isCorrect: Bool
  }

  let answered: Answered?
  let lesson: MistakeLessonReplay
  let replacesItemIds: [String]

  func hash(into hasher: inout Hasher) {
    hasher.combine(lesson.lessonId)
    hasher.combine(lesson.step.id)
    hasher.combine(replacesItemIds)
    hasher.combine(answered)
  }
}

struct PracticeReached: Hashable, Sendable, Decodable {
  struct Level: Hashable, Sendable, Decodable {
    /// The learner's Brain Power at the crossing, the day's bonus included.
    let brainPower: Int
    let color: String
    let level: Int
  }

  var energy: Int?
  var level: Level?

  static let nothing = PracticeReached(energy: nil, level: nil)

  /// Each count of a run reaches its own; the run's end celebrates the highest of them.
  func merged(with other: PracticeReached) -> PracticeReached {
    PracticeReached(
      energy: [energy, other.energy].compactMap(\.self).max(),
      level: [level, other.level].compactMap(\.self).max { $0.level < $1.level })
  }
}

/// Re-reads a generated payload as a practice model. The generator writes one nested type per
/// place a schema is inlined (a block's question, a checkpoint's, a drill's), all with the same
/// JSON, so each practice model decodes from that JSON once instead of mapping every copy.
enum PracticeJSON {
  static func recode<Value: Decodable>(_ payload: some Encodable, as type: Value.Type) throws
    -> Value
  {
    try JSONDecoder().decode(type, from: JSONEncoder().encode(payload))
  }

  static func recode<Value: Decodable>(_ payload: some Encodable) throws -> Value {
    try recode(payload, as: Value.self)
  }
}
