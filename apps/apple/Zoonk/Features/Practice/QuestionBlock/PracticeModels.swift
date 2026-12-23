import Foundation

/// Graded on the server; questions never come with the answer.
enum PracticeItemFormat: String, Decodable, Sendable {
  case matchPairs
  case multipleChoice
  case numeric
  case order
  case trueFalse
  case typed
}

/// The words a true-or-false statement is answered with, by the goal's exam: right or wrong where
/// a wrong answer cancels a right one (Cebraspe), true or false everywhere else.
enum PracticeTrueFalseLabels: String, Decodable, Sendable {
  case rightWrong
  case trueFalse
}

enum PracticeSelect: Hashable, Sendable, Decodable {
  case all
  case count(Int)

  static let one = PracticeSelect.count(1)

  var isMulti: Bool { self != .one }

  /// Exactly as many picks as asked, or at least one for "all".
  func isComplete(_ picks: [Int]) -> Bool {
    switch self {
    case .all: !picks.isEmpty
    case .count(let count): picks.count == count
    }
  }

  init(from decoder: any Decoder) throws {
    let container = try decoder.singleValueContainer()

    if let count = try? container.decode(Int.self) {
      self = .count(count)
    } else {
      self = .all
    }
  }
}

/// A blank answer can come from either: Leave blank with Check, or the not-sure button.
enum AnswerSender: Sendable {
  case check, notSure
}

enum PracticeAnswer: Hashable, Sendable, Codable, PickableAnswer {
  case choice(Int)
  case choices([Int])
  case dontKnow
  /// For each left entry, the right one it's matched to. A board that checks each pair as it's made
  /// also sends its misses, in the order they happened; a held board sends none.
  case matches([Int], misses: [MatchTry]? = nil)
  case number(Double)
  case order([Int])
  case text(String)
  case trueFalse(Bool)
  /// Picks or pairs short of what the question asks for. The screen keeps them, so a fold
  /// keeps them too; they aren't an answer, so they're never checked or sent.
  case partial([Int?])
  /// A board that checks each pair as it's made, before its last pair: the pairs locked so far and
  /// the misses on the way, kept like `partial`.
  case pairing([Int?], misses: [MatchTry])
  /// An answer box's text as typed, kept so a fold keeps "2/" or "1."; only the answer it reads as
  /// is checked or sent.
  indirect case typing(String, reads: PracticeAnswer?)

  private enum CodingKeys: String, CodingKey {
    case dontKnow, isTrue, matches, misses, number, order, selectedIndex, selectedIndexes, text
  }

  var isDontKnow: Bool { self == .dontKnow }

  /// Nil while the answer is only partial.
  var complete: PracticeAnswer? {
    switch self {
    case .partial, .pairing: nil
    case .typing(_, let answer): answer
    default: self
    }
  }

  var picks: [Int] {
    switch self {
    case .choice(let index): [index]
    case .choices(let indexes): indexes
    default: []
    }
  }

  var isPick: Bool {
    switch self {
    case .choice, .choices, .matches, .order, .trueFalse, .partial, .pairing: true
    case .dontKnow, .number, .text, .typing: false
    }
  }

  init(from decoder: any Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)

    if let index = try container.decodeIfPresent(Int.self, forKey: .selectedIndex) {
      self = .choice(index)
    } else if let indexes = try container.decodeIfPresent([Int].self, forKey: .selectedIndexes) {
      self = .choices(indexes)
    } else if let isTrue = try container.decodeIfPresent(Bool.self, forKey: .isTrue) {
      self = .trueFalse(isTrue)
    } else if let matches = try container.decodeIfPresent([Int].self, forKey: .matches) {
      self = .matches(
        matches, misses: try container.decodeIfPresent([MatchTry].self, forKey: .misses))
    } else if let number = try container.decodeIfPresent(Double.self, forKey: .number) {
      self = .number(number)
    } else if let order = try container.decodeIfPresent([Int].self, forKey: .order) {
      self = .order(order)
    } else if let text = try container.decodeIfPresent(String.self, forKey: .text) {
      self = .text(text)
    } else {
      self = .dontKnow
    }
  }

  func encode(to encoder: any Encoder) throws {
    var container = encoder.container(keyedBy: CodingKeys.self)

    switch self {
    case .choice(let index): try container.encode(index, forKey: .selectedIndex)
    case .choices(let indexes): try container.encode(indexes, forKey: .selectedIndexes)
    case .dontKnow: try container.encode(true, forKey: .dontKnow)
    case .matches(let matches, let misses):
      try container.encode(matches, forKey: .matches)
      try container.encodeIfPresent(misses, forKey: .misses)
    case .number(let number): try container.encode(number, forKey: .number)
    case .order(let order): try container.encode(order, forKey: .order)
    case .text(let text): try container.encode(text, forKey: .text)
    case .trueFalse(let isTrue): try container.encode(isTrue, forKey: .isTrue)
    case .partial, .pairing, .typing:
      throw EncodingError.invalidValue(
        self, .init(codingPath: [], debugDescription: "Only a complete answer is sent"))
    }
  }
}

struct PracticeImage: Hashable, Sendable, Decodable {
  let alt: String
  let height: Int?
  let url: String
  let width: Int?
}

struct PracticeTranscriptLine: Hashable, Sendable, Decodable {
  let speaker: String
  let text: String
}

struct PracticeItemSet: Hashable, Sendable, Decodable {
  enum Kind: String, Decodable, Sendable { case audio, `case`, chart, text }

  struct Listening: Hashable, Sendable, Decodable {
    struct Audio: Hashable, Sendable, Decodable {
      let durationMs: Int?
      let url: String
    }

    let audio: Audio?
    /// How many times the recording plays, as in the exam.
    let plays: Int
    let task: String?
    let title: String?
    /// Only once the set's questions are answered.
    let transcript: [PracticeTranscriptLine]?
  }

  let count: Int
  let id: String
  let kind: Kind
  let listening: Listening?
  let position: Int
  let source: String?
  let text: String?
  let title: String?
  let visual: LessonVisual?
}

struct PracticeCitation: Hashable, Sendable, Decodable {
  let checkedAt: Date?
  let publisher: String?
  let text: String
  let title: String?
  let url: String?
}

struct PracticeDrill: Hashable, OmittableAPIContent, Sendable {
  enum Kind: String, Decodable, Sendable {
    case noGuessing, readCarefully, reteach, retry, spotTheTrap
  }

  struct Contrast: Hashable, Sendable, Decodable {
    let example: String
    let label: String
  }

  /// A rule several of the learner's mistakes share, taught in place of the lesson's own ideas.
  struct Rule: Hashable, Sendable, Decodable {
    let contrast: [Contrast]
    let id: String
  }

  struct Lesson: Hashable, Sendable, Decodable {
    let id: String
    let ideas: [String]
    var rule: Rule?
    let title: String
  }

  let kind: Kind
  let lesson: Lesson?

  /// A content gap brings its lesson's ideas back on a screen of their own before the questions.
  var isIdeaFirst: Bool { kind == .reteach && !(lesson?.ideas.isEmpty ?? true) }

}

/// What was already answered on an earlier visit: a blank counts as neither right nor wrong.
struct PracticeAnsweredMark: Hashable, Sendable, Decodable {
  let blank: Bool
  let isCorrect: Bool
}

struct PracticeNumericEntry: Hashable, Sendable, Decodable {
  enum Kind: String, Decodable, Sendable { case decimals, fraction, integer, number }

  let kind: Kind
  let places: Int?
  var locale: String?

  var numberLocale: Locale { locale.map { Locale(identifier: $0) } ?? .appLanguage }
}

struct PracticeNumericUnit: Hashable, Sendable, Decodable {
  enum Position: String, Decodable, Sendable { case prefix, suffix }

  let position: Position
  let symbol: String
}

/// Formats only fill the fields they use.
struct PracticeQuestion: Identifiable, Hashable, Sendable, Decodable {
  var answered: PracticeAnsweredMark?
  var area: String?
  var capsuleKey: String?
  var isBankQuestion: Bool { capsuleKey != "wordMeanings" }
  var citation: PracticeCitation?
  var context: String?
  var drill: PracticeDrill?
  var entry: PracticeNumericEntry?
  var format: PracticeItemFormat
  var image: PracticeImage?
  var itemId: String
  /// A learning match's answer: for each left entry, the right one it goes with. With it, the board
  /// checks each pair as it's made; without it (a test's match), it waits for Check.
  var key: [Int]?
  var left: [String]
  var mistakeId: String?
  var options: [String]
  var question: String
  /// A real past exam question, shown with its source before it's answered.
  var quoted: Bool
  var right: [String]
  var select: PracticeSelect
  var set: PracticeItemSet?
  var skillId: String?
  var unit: PracticeNumericUnit?
  var visual: LessonVisual?

  var id: String { itemId }

  var checksEachPair: Bool { format == .matchPairs && key != nil }

  private enum CodingKeys: String, CodingKey {
    case answered, area, capsuleKey, citation, context, drill, entry, format, image, itemId, key
    case left, mistakeId, options, question, quoted, right, select, set, skillId, unit, visual
  }

  init(
    itemId: String, format: PracticeItemFormat, question: String, options: [String] = [],
    select: PracticeSelect = .one
  ) {
    self.itemId = itemId
    self.format = format
    self.question = question
    self.options = options
    self.select = select
    left = []
    right = []
    quoted = false
  }

  init(from decoder: any Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)
    answered = try container.decodeIfPresent(PracticeAnsweredMark.self, forKey: .answered)
    area = try container.decodeIfPresent(String.self, forKey: .area)
    capsuleKey = try container.decodeIfPresent(String.self, forKey: .capsuleKey)
    citation = try container.decodeIfPresent(PracticeCitation.self, forKey: .citation)
    context = try container.decodeIfPresent(String.self, forKey: .context)
    drill = try container.decodeIfPresent(PracticeDrill.self, forKey: .drill)
    entry = try container.decodeIfPresent(PracticeNumericEntry.self, forKey: .entry)
    format = try container.decode(PracticeItemFormat.self, forKey: .format)
    image = try container.decodeIfPresent(PracticeImage.self, forKey: .image)
    itemId = try container.decode(String.self, forKey: .itemId)
    key = try container.decodeIfPresent([Int].self, forKey: .key)
    left = try container.decodeIfPresent([String].self, forKey: .left) ?? []
    mistakeId = try container.decodeIfPresent(String.self, forKey: .mistakeId)
    options = (try? container.decodeIfPresent([String].self, forKey: .options)) ?? []
    question = try container.decode(String.self, forKey: .question)
    quoted = try container.decodeIfPresent(Bool.self, forKey: .quoted) ?? false
    right = try container.decodeIfPresent([String].self, forKey: .right) ?? []
    select = try container.decodeIfPresent(PracticeSelect.self, forKey: .select) ?? .one
    set = try container.decodeIfPresent(PracticeItemSet.self, forKey: .set)
    skillId = try container.decodeIfPresent(String.self, forKey: .skillId)
    unit = try container.decodeIfPresent(PracticeNumericUnit.self, forKey: .unit)
    visual = try container.decodeIfPresent(LessonVisual.self, forKey: .visual)

    // A question about a visual this version can't draw can't be answered, as in a lesson.
    if visual == .unknown || set?.visual == .unknown { throw UnsupportedAPIEnum() }
  }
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
