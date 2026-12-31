import Foundation

/// A written test's question as the exam words it, with how many there are of it.
struct WrittenTaskFact: Hashable, Decodable, Sendable {
  var count: Int
  var description: String

  var label: String {
    count > 1 ? "\(count.formatted(.number.locale(.appLanguage))) × \(description)" : description
  }
}

struct WritingRange: Hashable, Decodable, Sendable {
  var high: Double
  var low: Double
}

/// A written question: its topic, limits and criteria. The key that grades it never travels here.
struct WritingPrompt: Hashable, Decodable, Sendable {
  enum KeySource: String, Decodable, Sendable {
    case notice
    case practiceKey
    case publishedStandard
  }

  struct Criterion: Hashable, Decodable, Sendable, Identifiable {
    var id: String
    var name: String
    var points: Double?
  }

  /// The written test's own minimum on the sum of its questions, never this question's.
  struct PartMinimum: Hashable, OmittableAPIContent, Sendable {
    var max: Double?
    var minimum: PointsMinimum

    var share: Double? {
      switch minimum.unit {
      case .percent: minimum.value / 100
      case .points: max.map { minimum.value / $0 }
      }
    }

    var points: Double? {
      switch minimum.unit {
      case .percent: max.map { minimum.value / 100 * $0 }
      case .points: minimum.value
      }
    }
  }

  /// How long the exam asks the answer to be; nil when it doesn't say.
  var answerLength: WritingLength?
  var charactersPerLine: Int
  var criteria: [Criterion]
  var keySource: KeySource
  var lines: Int?
  var maxCharactersPerLine: Int
  struct Place: Hashable, Decodable, Sendable {
    var number: Int
    var total: Int
  }

  var part: String?
  var partMinimum: PartMinimum?
  /// Nil on prompts written before it was recorded.
  var place: Place?
  var points: Double?
  var taskKey: String
  var title: String
}

/// The length an exam asks of an answer, with one end or both.
struct WritingLength: Hashable, OmittableAPIContent, Sendable {
  enum Unit: String, Decodable, Sendable {
    case lines
    case words
  }

  var max: Int?
  var min: Int?
  var unit: Unit
}

/// How long the task takes: the notice's clock, an estimate, the learner's own pace, or practice
/// pacing where the exam shares one clock.
struct WritingPacing: Hashable, Decodable, Sendable {
  enum Source: String, Decodable, Sendable {
    case estimated
    case official
    case personal
    case practice
  }

  var minutes: Int
  var source: Source
}

/// The unsent text saved with the block, so "Continue" works on any device.
struct WritingDraft: Hashable, Codable, Sendable {
  var admissionId: String
  var revision: Int
  var text: String
}

/// A graded written answer. `levels` has no total: no numbers are ever made up for it.
struct WritingResult: Hashable, Decodable, Sendable {
  enum Level: String, Decodable, Sendable {
    case complete
    case missing
    case partial
    case strong
  }

  struct Criterion: Hashable, Decodable, Sendable, Identifiable {
    var comment: String
    var example: String?
    var id: String
    var items: [Item]?
    var level: Level
    /// The exam's rule that lowered this criterion.
    var limit: String?
    var name: String
    var quote: String?
  }

  struct Item: Hashable, Decodable, Sendable {
    struct Points: Hashable, Decodable, Sendable {
      var decimals: Int
      var earned: Double
      var max: Double
    }

    var description: String
    var level: Level
    /// The step of credit the answer reached; nil for an item earned whole or not at all.
    var met: String?
    /// What a full answer does; nil at the top.
    var next: String?
    var points: Points?
  }

  /// `start` is in UTF-16 code units into the text as sent.
  struct LanguageError: Hashable, Decodable, Sendable {
    var correction: String
    /// Empty when the error has no name in the learner's language.
    var kind: String
    var quote: String
    var start: Int
  }

  /// Core's one thing to work on: `quote` is in the graded text or nil, and `title` is nil on
  /// answers graded before the grader named one.
  struct NextStep: Hashable, Decodable, Sendable {
    enum Kind: String, Decodable, Sendable {
      case criterion
      case limit
      case short
      case zero
    }

    /// Empty for a rule's step.
    var criterionId: String
    var example: String?
    var kind: Kind
    var quote: String?
    var text: String
    /// The change itself, in the grader's few words.
    var title: String?
  }

  /// Why an answer was zeroed, so its next step says what to do about it.
  enum ZeroKind: String, Decodable, Sendable {
    case blank
    case copiedSupport
    case identification
    case offTopic
    case tooFewLines
    case wrongForm
  }

  struct Progress: Hashable, Decodable, Sendable {
    var fixed: [String]
  }

  struct Row: Hashable, Decodable, Sendable, Identifiable {
    var decimals: Int?
    var earned: Double
    var id: String
    var max: Double
    var range: WritingRange?
  }

  struct Points: Hashable, Sendable {
    var content: WritingRange
    /// The scale's own decimals; nil on older answers.
    var decimals: Int?
    var deduction: WritingRange
    var max: Double
    var rows: [Row]
    var total: WritingRange
  }

  var criteria: [Criterion]
  var errors: [LanguageError]
  var guide: WritingGuide
  /// The answer's handwritten lines as the server counted them.
  var estimatedLines: Int?
  var ignoredFrom: Int?
  var nextStep: NextStep?
  var progress: Progress?
  /// Nil while the rubric shows levels.
  var points: Points?
  /// The exam's rule that gives this answer a zero, in the notice's words, with levels or points.
  var zeroReason: String?
  /// Which rule zeroed it; older answers leave it out.
  var zeroKind: ZeroKind?
  var zeroQuote: String?

  private enum CodingKeys: String, CodingKey {
    case content, criteria, decimals, deduction, errors, estimatedLines, guide, ignoredFrom, kind,
      max,
      nextStep, progress, rows, total, zeroKind, zeroQuote, zeroReason
  }

  init(from decoder: any Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)
    criteria = try container.decode([Criterion].self, forKey: .criteria)
    errors = try container.decode([LanguageError].self, forKey: .errors)
    guide = try container.decode(WritingGuide.self, forKey: .guide)
    estimatedLines = try container.decodeIfPresent(Int.self, forKey: .estimatedLines)
    ignoredFrom = try container.decodeIfPresent(Int.self, forKey: .ignoredFrom)
    nextStep = try container.decodeIfPresent(NextStep.self, forKey: .nextStep)
    progress = try container.decodeIfPresent(Progress.self, forKey: .progress)
    zeroQuote = try container.decodeIfPresent(String.self, forKey: .zeroQuote)
    zeroReason = try container.decodeIfPresent(String.self, forKey: .zeroReason)
    // A kind this version doesn't know still zeroes the answer; its step falls back to the rule.
    zeroKind = (try? container.decodeIfPresent(ZeroKind.self, forKey: .zeroKind)) ?? nil

    switch try container.decode(String.self, forKey: .kind) {
    case "levels":
      points = nil
    case "points":
      points = Points(
        content: try container.decode(WritingRange.self, forKey: .content),
        decimals: try container.decodeIfPresent(Int.self, forKey: .decimals),
        deduction: try container.decode(WritingRange.self, forKey: .deduction),
        max: try container.decode(Double.self, forKey: .max),
        rows: try container.decode([Row].self, forKey: .rows),
        total: try container.decode(WritingRange.self, forKey: .total))
    case let kind:
      throw DecodingError.dataCorruptedError(
        forKey: .kind, in: container, debugDescription: "Unknown result kind \(kind)")
    }
  }
}

/// The screens core says a grade's result walks through, in order, before everything at once
/// (main's `WritingGuide`). A screen with nothing to say isn't listed.
struct WritingGuide: Hashable, Decodable, Sendable {
  enum Step: Hashable, Sendable {
    /// The score, then one whole comment: a criterion with full marks when one has a comment
    /// (`earned`), else the one the fix works on; nil when it would repeat the fix.
    case score(comment: Comment?)
    case corrections
    case fix
    case limit
    case short
    case zero
  }

  struct Comment: Hashable, Decodable, Sendable {
    var criterionId: String
    var earned: Bool
  }

  var steps: [Step]
}

extension WritingGuide.Step: Decodable {
  private enum CodingKeys: String, CodingKey {
    case comment, kind
  }

  init(from decoder: any Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)

    switch try container.decode(String.self, forKey: .kind) {
    case "score":
      self = .score(
        comment: try container.decodeIfPresent(WritingGuide.Comment.self, forKey: .comment))
    case "corrections": self = .corrections
    case "fix": self = .fix
    case "limit": self = .limit
    case "short": self = .short
    case "zero": self = .zero
    case let kind:
      throw DecodingError.dataCorruptedError(
        forKey: .kind, in: container, debugDescription: "Unknown guide step \(kind)")
    }
  }
}

extension WritingResult {
  /// An exam whose one criterion only sums up the question's items: the items are what it marks.
  var isUmbrella: Bool {
    criteria.count == 1 && criteria[0].items?.isEmpty == false
  }

  /// A rewrite has something to change: feedback to act on, or edits this device kept after the
  /// answer was sent. With every criterion at its top award, every line read and nothing to
  /// correct, it has none (main's `canRewrite`).
  func canRewrite(unsent: Bool) -> Bool {
    unsent || guide.steps.contains { if case .score = $0 { false } else { true } }
  }

  /// Zeroed or too short: there's no grade to learn from, so a rewrite is the way on.
  var isUngraded: Bool {
    guide.steps.contains { $0 == .zero || $0 == .short }
  }

  /// The criterion the next step works on, when it's one of the grade's.
  var focusCriterion: Criterion? {
    guard let nextStep, nextStep.kind == .criterion else { return nil }
    return criteria.first { $0.id == nextStep.criterionId }
  }

  /// The passage the next step is about, underlined in the text.
  var stepQuote: String? {
    nextStep?.kind == .criterion ? nextStep?.quote : nil
  }
}

/// A saved grade with the text it was given for.
struct WritingAnswer: Hashable, Decodable, Sendable {
  var attemptId: String
  var grade: WritingResult
  var submittedAt: Date
  var text: String
}

/// A past answer from the written part's page.
struct WritingAttempt: Hashable, Decodable, Sendable {
  var admissionId: String
  var attemptId: String
  /// The block a rewrite starts from, while this is its latest graded answer.
  var blockId: String?
  var context: String?
  /// Nil when the goal no longer exists.
  var goalId: String?
  var grade: WritingResult
  var itemId: String
  /// Nil when the question no longer exists.
  var question: String?
  var submittedAt: Date
  var text: String
  var writing: WritingPrompt
  var writingTask: WritingTaskName?
}

struct WritingQuestion: Hashable, Sendable {
  var context: String?
  var text: String
}

/// Drafts are latest first.
struct EssayView: Hashable, Decodable, Sendable {
  enum Status: String, Decodable, Sendable {
    case active
    case completed
    case pending
    case skipped
  }

  /// The start the learner is writing under, saved draft or not; a rewrite's once it starts.
  var admissionId: String?
  var blockId: String
  var context: String?
  var draft: WritingDraft?
  var drafts: [WritingAnswer]
  /// Nil when the goal no longer exists.
  var goalId: String?
  var itemId: String
  var pacing: WritingPacing
  var question: String
  var sessionId: String
  var status: Status
  var writing: WritingPrompt
  /// Which question of the written test this is; nil once the notice removed it.
  var writingTask: WritingTaskName?

  var isClosed: Bool { status == .completed || status == .skipped }
}

/// How a written task is named before its question is assigned: by its line limit when no other
/// task of the test shares it, else by its place in the test.
struct WritingTaskName: Hashable, Decodable, Sendable {
  var distinctLines: Bool
  var lines: Int?
  /// 1-based, in the written test.
  var number: Int
  var points: Double?
  var total: Int
}

/// What a start answered: the grading is admitted, the question is being written, or the day's
/// extra grades are used.
enum WritingStart: Hashable, Sendable {
  /// The task a refusal leaves for tomorrow, before any question is assigned.
  struct Task: Hashable, Decodable, Sendable {
    var description: String
    var distinctLines: Bool?
    var lines: Int?
    var minutes: Int
    var number: Int?
    var points: Double?
    var total: Int?

    /// Its place in the written test, which names it; nil from older servers.
    var writingTask: WritingTaskName? {
      guard let distinctLines, let number, let total else { return nil }
      return WritingTaskName(
        distinctLines: distinctLines, lines: lines, number: number, points: points, total: total)
    }
  }

  case ready(admissionId: String)
  case writing(generationId: String)
  case limitReached(returnsOn: String, task: Task?)
  case signUpRequired
  /// A notice read again removed the task: nothing was admitted or written.
  case unavailable
  case failed
}
