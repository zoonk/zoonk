import Foundation

// Re-read from the generated types (`PracticeJSON.recode`), so the runner can change its drafts and
// plays as the learner goes.

struct MockShape: Hashable, Codable, Sendable {
  enum Kind: String, Codable, Sendable {
    case full
    case half
    case area
    /// The whole objective test of an exam held as several tests.
    case objective
    /// The written test: every written task, on the official clock.
    case written
  }

  var area: String?
  var day: Int?
  var kind: Kind
}

extension PracticeAnswer {
  var mockAnswer: PracticeAnswer? {
    switch self {
    case .dontKnow: nil
    case .text(let text) where text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty: nil
    default: self
    }
  }
}

struct MockDraft: Hashable, Codable, Sendable {
  struct Edit: Hashable, Codable, Sendable {
    var base: String?
    var order: Int
    var writer: String
  }

  var answer: PracticeAnswer?
  var durationMs: Int
  /// The learner marked it "Not sure".
  var unsure: Bool
  var itemId: String
  var revision: String? = nil
  var edit: Edit? = nil

  func nextEdit() -> Self {
    var draft = self
    if let edit {
      draft.edit = Edit(base: edit.base, order: edit.order + 1, writer: edit.writer)
    } else {
      draft.edit = Edit(base: revision, order: 0, writer: UUID().uuidString.lowercased())
    }
    return draft
  }

  private enum CodingKeys: String, CodingKey {
    case answer, durationMs, itemId, revision, edit
    case unsure = "flagged"
  }

  /// A number counts even when it's zero.
  var isAnswered: Bool { answer?.mockAnswer != nil }

  static func empty(_ itemId: String) -> MockDraft {
    MockDraft(answer: nil, durationMs: 0, unsure: false, itemId: itemId)
  }
}

struct MockQuestion: Identifiable, Hashable, Sendable, Decodable {
  enum Format: String, Decodable, Sendable {
    case multipleChoice
    case numeric
    case trueFalse
    case typed
    case essay
  }

  var area: String?
  var context: String?
  var format: Format
  var itemId: String
  var number: Int
  var question: String
  var set: PracticeItemSet?
  /// An essay's limits and criteria.
  var writing: WritingPrompt?
  /// Nil for an essay.
  var practice: PracticeQuestion?
  var wrongPenalty: Double?

  var id: String { itemId }

  private enum CodingKeys: String, CodingKey {
    case area, context, format, itemId, number, question, set, writing, wrongPenalty
  }

  init(from decoder: any Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)
    area = try container.decodeIfPresent(String.self, forKey: .area)
    context = try container.decodeIfPresent(String.self, forKey: .context)
    format = try container.decode(Format.self, forKey: .format)
    itemId = try container.decode(String.self, forKey: .itemId)
    number = try container.decode(Int.self, forKey: .number)
    question = try container.decode(String.self, forKey: .question)
    set = try container.decodeIfPresent(PracticeItemSet.self, forKey: .set)
    writing = try container.decodeIfPresent(WritingPrompt.self, forKey: .writing)
    wrongPenalty = try container.decodeIfPresent(Double.self, forKey: .wrongPenalty)
    practice = format == .essay ? nil : try PracticeQuestion(from: decoder)
  }
}

struct MockSection: Hashable, Decodable, Sendable {
  enum Status: String, Decodable, Sendable {
    case current
    case done
    case upcoming
  }

  struct Navigation: Hashable, Decodable, Sendable {
    var answerChanges: Int?
    var forwardOnly: Bool
    var itemSeconds: Int?
    var mustAnswer: Bool
  }

  var breakAfterMinutes: Int?
  var essays: Int
  var index: Int
  var minutes: Int
  var name: String?
  var navigation: Navigation?
  var questions: Int
  var status: Status
  var tools: String?
}

struct MockCurrent: Hashable, Decodable, Sendable {
  enum Kind: String, Decodable, Sendable {
    case listening
    case speaking
  }

  struct Plays: Hashable, Decodable, Sendable {
    var played: Int
    var setId: String
  }

  var changedItemIds: [String]
  var changesLeft: Int?
  var deadline: Date
  var drafts: [MockDraft]
  var kind: Kind?
  var pace: MockPace?
  var plays: [Plays]
  var questionTotal: Int?
  var questions: [MockQuestion]
  var resume: Int
  var section: Int
}

struct MockResult: Hashable, Decodable, Sendable {
  /// What a subject's or a topic's questions were worth and what they earned; nil on mocks graded before it was kept.
  struct Tally: Hashable, Decodable, Sendable {
    var asked: Double
    var earned: Double
  }

  struct Area: Hashable, Decodable, Sendable {
    var colorKey: ExamAreaColor
    var correct: Double
    var name: String
    var points: Tally?
    var score: IRT?
    var secondsPerQuestion: Double
    var targetSecondsPerQuestion: Double?
    var total: Int
  }

  struct Coherence: Hashable, Decodable, Sendable {
    var easyWrong: Int
    var hardRight: Int
    var isCoherent: Bool
  }

  struct IRT: Hashable, Decodable, Sendable {
    struct Scale: Hashable, Decodable, Sendable {
      var max: Double
      var min: Double
    }

    var high: Double
    var low: Double
    var scale: Scale
    var score: Double
  }

  struct Net: Hashable, Decodable, Sendable {
    var blank: Int
    var max: Int
    var net: Double
    var partial: Int
    var penalty: Double
    var right: Int
    var wrong: Int
  }

  struct Preparation: Hashable, Decodable, Sendable {
    var after: Double
    var before: Double
  }

  struct Topic: Hashable, Decodable, Sendable, Identifiable {
    var area: String?
    var correct: Int
    var name: String
    var points: Tally?
    var skillId: String
    var total: Int

    var id: String { skillId }
  }

  var areas: [Area]
  var blank: Int
  var calibration: NetCalibration?
  var coherence: Coherence?
  var correct: Double
  var irt: IRT?
  var minutesUsed: Double
  /// Topics the plan moved earlier when this mock finished, as the plan names them.
  var movedTopics: [String]?
  var net: Net?
  var plannedMinutes: Double
  /// Nil for an exam not scored in points.
  var points: MockPoints?
  var preparation: Preparation?
  var previous: Double?
  var topics: [Topic]
  var total: Int
  var unansweredAtTimeout: Int

  /// Since the learner's previous mock; nil when it rounds to zero. A half rounds up, as main's
  /// `Math.round` does.
  var change: Int? {
    guard let current = irt?.score ?? net?.net, let previous else {
      return nil
    }

    let change = Int((current - previous + 0.5).rounded(.down))
    return change == 0 ? nil : change
  }

  /// What the answers were: nil where the score already is the count of right ones.
  var answerCounts: (right: Double, wrong: Double, partial: Int, blank: Int)? {
    if let net {
      return (Double(net.right), Double(net.wrong), net.partial, net.blank)
    }

    guard irt != nil else { return nil }
    return (correct, Double(total) - correct - Double(blank), 0, blank)
  }
}

/// A minimum in a unit this version doesn't know can't be placed, so its row reads as having none.
struct PointsMinimum: Hashable, OmittableAPIContent, Sendable {
  enum Unit: String, Decodable, Sendable {
    case points
    case percent
  }

  var unit: Unit
  var value: Double
}

struct MockPoints: Hashable, Decodable, Sendable {
  struct Test: Hashable, Decodable, Sendable {
    var asked: Double
    var earned: Double
    var max: Double?
    /// Judged only by a full mock that asked the whole test.
    var met: Bool?
    var minimum: PointsMinimum?
    /// For a mock that asked part of the test: its estimate for the whole test.
    var projected: Double?
    var short: Double?
    /// Nil for the objective tests together.
    var name: String?
    /// It only has to reach its minimum and doesn't count toward the total.
    var qualifying: Bool
  }

  struct Unjudged: Hashable, Decodable, Sendable {
    var minimum: PointsMinimum
    var name: String?
  }

  var asked: Double
  var earned: Double
  var max: Double?
  var met: Bool?
  var minimum: PointsMinimum?
  var projected: Double?
  var short: Double?
  var parts: [Test]
  var unjudged: [Unjudged]
  /// The sitting's written parts, each on its own scale; nil ranges while grades are pending.
  var written: [WrittenPartPoints]?

  /// The exam's tests in its order; the total joins them when it has a minimum of its own.
  var tests: [Test] {
    let showObjective = parts.isEmpty && asked > 0 && !writtenRows.isEmpty
    if parts.count == 1, let only = parts.first, !only.qualifying, only.asked == asked,
      only.minimum == minimum
    {
      return parts
    }
    return parts
      + (minimum == nil && !showObjective
        ? []
        : [
          Test(
            asked: asked, earned: earned, max: max, met: met, minimum: minimum,
            projected: projected, short: short, name: nil, qualifying: false)
        ])
  }

  var writtenRows: [WrittenPartPoints] {
    (written ?? []).filter { $0.range != nil || $0.minimum != nil }
  }

  var hasTests: Bool {
    !parts.isEmpty || minimum != nil || !unjudged.isEmpty || !writtenRows.isEmpty
  }

  /// The mock exam checked at least one minimum and every one was reached. A written part's
  /// minimum is at best likely reached, so a mock with one never says every minimum was. A
  /// standing means the part has a minimum, even one in a unit this version can't read.
  var reachedEveryMinimum: Bool {
    tests.contains { $0.met == true } && !tests.contains { $0.met == false }
      && !(written ?? []).contains { $0.minimum != nil || $0.standing != nil }
  }
}

struct NetCalibration: Hashable, Decodable, Sendable {
  struct Count: Hashable, Decodable, Sendable {
    var answered: Int
    var right: Int
  }

  enum Advice: String, Decodable, Sendable {
    case blankUnsure
    case keepAnswering
  }

  var advice: Advice?
  var blankingGain: Double
  var sure: Count
  var unsure: Count
}

struct MockEssay: Hashable, Decodable, Sendable, Identifiable {
  enum Status: String, Decodable, Sendable {
    case blank
    case graded
    case pending
  }

  var area: String?
  var context: String?
  var grade: WritingResult?
  var grading: Bool?
  var itemId: String
  var question: String
  var status: Status
  var text: String?
  /// The learner marked it "Not sure".
  var unsure: Bool
  var writing: WritingPrompt

  var id: String { itemId }
}

struct MockReviewItem: Hashable, OmittableAPIContent, Sendable, Identifiable {
  enum Outcome: String, Decodable, Sendable {
    case blank
    case partial
    case right
    case wrong
  }

  var area: String?
  var citation: PracticeCitation?
  var context: String?
  var correctAnswer: String?
  var explanation: String?
  var format: String
  var itemId: String
  var learnerAnswer: String?
  var number: Int
  var outcome: Outcome
  var question: String
  var section: Int?
  var set: PracticeItemSet?
  var total: Int?
  /// The learner marked it "Not sure"; a right answer is reviewed only when marked.
  var unsure: Bool

  var id: String { itemId }
}

/// The one plan change a finished mock asks about: skipping lessons it showed the learner knows.
struct MockAdapt: Hashable, Decodable, Sendable {
  struct Skip: Hashable, Decodable, Sendable {
    var lessons: Int
    var topics: [String]
  }

  var skip: Skip
}

struct MockScoreNotes: Hashable, Decodable, Sendable {
  enum Counts: String, Decodable, Sendable {
    case points
    case rawPoints
    case rightAnswers
  }

  struct Total: Hashable, Decodable, Sendable {
    var high: Double
    var low: Double
    var max: Double
  }

  struct Scale: Hashable, Decodable, Sendable {
    var max: Double
    var min: Double
    var name: String?
    var passScore: Double?
    var range: WritingRange?
    var score: Double?
  }

  var counts: Counts
  var noticeScoring: String?
  var relative: Bool
  var scale: Scale?
  var total: Total?
}

struct MockLeftOut: Hashable, Decodable, Sendable {
  enum Part: String, Decodable, Sendable {
    case choice
    case listening
    case numeric
    case practical
    case shortAnswer
    case speaking
    case written
    case writtenInFull
  }

  var name: String?
  var part: Part
}

struct MockSizeSource: Hashable, Decodable, Sendable {
  enum Source: String, Decodable, Sendable {
    case even
    case notice
    case pastEdition
    case unstated
  }

  struct PastEdition: Hashable, Decodable, Sendable {
    var edition: String?
    var url: String
  }

  var formats: Source?
  var material: Bool
  var pastEdition: PastEdition?
  var questions: Source
  var subjects: Source?
  var time: Source
}

struct PassMarks: Hashable, Decodable, Sendable {
  var language: String
  var texts: [String]
}

struct MockSpeaking: Hashable, Decodable, Sendable {
  struct Task: Hashable, Decodable, Sendable, Identifiable {
    enum Status: String, Decodable, Sendable {
      case ready
      case completed
    }

    struct Minutes: Hashable, Decodable, Sendable {
      var max: Double
      var min: Double
    }

    var activity: String?
    var conversationId: String
    var key: String
    var minutes: Minutes
    var name: String
    var status: Status

    var id: String { key }
  }

  /// Never an official score.
  struct Estimate: Hashable, Decodable, Sendable {
    var complete: Bool
    var high: Double?
    var low: Double?
    var total: Double
    var typed: Bool

    var points: (low: Double, high: Double)? {
      guard complete, let low, let high else { return nil }
      return (low, high)
    }
  }

  enum PassRule: Hashable, Decodable, Sendable {
    /// A minimum shared with another paper (DELE's with listening).
    case group(min: Double, of: Double)
    case paper(min: Double)
    /// Below it the whole exam fails (DELF).
    case floor(min: Double)
    case none

    private enum CodingKeys: String, CodingKey {
      case kind, min, of
    }

    init(from decoder: any Decoder) throws {
      let container = try decoder.container(keyedBy: CodingKeys.self)

      switch try container.decode(String.self, forKey: .kind) {
      case "group":
        self = .group(
          min: try container.decode(Double.self, forKey: .min),
          of: try container.decode(Double.self, forKey: .of))
      case "paper": self = .paper(min: try container.decode(Double.self, forKey: .min))
      case "floor": self = .floor(min: try container.decode(Double.self, forKey: .min))
      default: self = .none
      }
    }
  }

  var estimate: Estimate
  var paper: String
  var pass: PassRule
  var tasks: [Task]
  var title: String
}

/// The subjects the result names; core decides each only where its numbers stand clear of the others.
struct MockVerdict: Hashable, Decodable, Sendable {
  var strongest: String?
  var weakest: String?
}

extension MockView {
  /// The sitting whose open mistakes the result offers to practice; nil once none are left.
  var mistakesToPractice: String? {
    practiceAvailable ? mockId : nil
  }
}

struct MockView: Hashable, Decodable, Sendable {
  var examName: String?
  enum Status: String, Decodable, Sendable {
    case ready
    case running
    /// Closed, with a typed answer still being graded: it has no result yet.
    case handedIn
    case finished
    case expired
  }

  enum Scoring: String, Decodable, Sendable {
    case irt
    case net
    case raw
  }

  struct Mistake: Hashable, Decodable, Sendable {
    enum Cause: String, Decodable, Sendable {
      case gap
      case misread
      case trap
      case time
      case guess
    }

    var cause: Cause?
    var count: Int
  }

  var adapt: MockAdapt?
  var blockId: String
  var breakUntil: Date?
  var ceremony: Milestone?
  var certificates: [CertificateFacts]
  var current: MockCurrent?
  var essays: [MockEssay]
  var examDocument: ExamDocument
  var examQuestions: Int?
  var goalId: String?
  var leftOut: [MockLeftOut]
  var minutes: Int
  var missionMoment: DayResult.MissionMoment?
  var mistakes: [Mistake]
  /// The sitting, once it started: a run practices its mistakes.
  var mockId: String?
  var number: Int
  /// The finished mock still has open mistakes to practice.
  var practiceAvailable: Bool
  /// `practice` where the exam shares one clock with its essay: the timer is pacing, not the board's.
  var pacing: Pacing?
  var passMarks: PassMarks?
  var planItemId: String?
  var questions: Int
  var reached: DayResult.Reached?
  var result: MockResult?
  var review: [MockReviewItem]
  var scoreNotes: MockScoreNotes
  var scoring: Scoring
  var sections: [MockSection]
  var sessionId: String?
  /// From the hand-in until what it earned is recorded: the day's moments, the week, the plan's
  /// question, its mistakes and the result's preparation are empty until then.
  var settling: Bool
  var shape: MockShape?
  var sizeSource: MockSizeSource
  var speaking: MockSpeaking?
  var status: Status
  var trueFalseLabels: PracticeTrueFalseLabels
  var verdict: MockVerdict?
  var week: StoryBeat.Week?

  enum Pacing: String, Decodable, Sendable {
    case official
    case practice
  }

  var currentSection: MockSection? {
    sections.first { $0.status == .current }
  }

  var day: DayResult {
    DayResult(
      ceremony: ceremony, certificates: certificates, missionMoment: missionMoment,
      reached: reached)
  }

  var isLastSectionCurrent: Bool {
    sections.last?.status == .current
  }

  var gradingEssays: Bool {
    essays.contains { $0.grading == true }
  }

  /// Handed in, with its score or what it earned still on the way.
  var isSettling: Bool {
    status == .handedIn || settling
  }

  /// What it earned, one screen each, once it's recorded, with the onboarding missions this
  /// device's hand-in finished.
  func earned(finishing missions: OnboardingMissions?) -> [StoryBeat] {
    settling
      ? []
      : StoryBeat.earned(from: day, week: week, id: "mock:\(blockId)").telling(missions)
  }
}

enum ExamDocument: String, OmittableAPIContent, Sendable {
  case guide
  case notice
}

struct MockOption: Hashable, OmittableAPIContent, Sendable, Identifiable {
  /// One test of an exam held as several, in the learner's language and notice's order.
  struct Section: Hashable, Decodable, Sendable {
    enum Kind: String, Decodable, Sendable {
      case listening
      case objective
      case practical
      case speaking
      case written
    }

    /// `needsChoice` when its questions wait for an exam choice.
    var availability: WritingAvailability?
    var kind: Kind
    var minutes: Int?
    var name: String
    var questions: Int?
    var tasks: [WrittenTaskFact]?
    /// When it's held ("Morning"), as the notice says.
    var session: String?
  }

  var area: String?
  /// `needsChoice` when its written questions wait for an exam choice.
  var availability: WritingAvailability?
  var areas: [String]
  var day: Int?
  var estimatedMinutes: Int
  var kind: MockShape.Kind
  /// How the learner last did on it, 0 to 100; absent before they sat it.
  var lastPercent: Int?
  var leftOut: [MockLeftOut]
  var minutes: Int
  var pacing: MockView.Pacing?
  var questions: Int
  var sections: [Section]?
  var written: [String]

  var id: String { [kind.rawValue, day.map(String.init) ?? "", area ?? ""].joined(separator: ":") }

  var shape: MockShape { MockShape(area: area, day: day, kind: kind) }

  /// It holds the written test, so the day's grading limits it.
  var hasWrittenTest: Bool {
    kind == .written
      || (kind == .full && (!written.isEmpty || (sections ?? []).contains { $0.kind == .written }))
  }

  /// The exam choices its written test waits for, as the options say.
  var pendingChoice: [String]? {
    availability?.choiceGroups ?? sections?.lazy.compactMap { $0.availability?.choiceGroups }.first
  }
}

struct ExamMockSummary: Hashable, Decodable, Sendable, Identifiable {
  var blockId: String?
  var correct: Double
  var examQuestions: Int?
  var finishedAt: Date
  var measure: Double
  var number: Int
  var scoring: MockView.Scoring
  var shape: MockShape?
  var total: Int

  var id: Int { number }
}

struct MockOptions: Hashable, Decodable, Sendable {
  enum Access: String, Decodable, Sendable {
    case open
    case plusRequired
  }

  struct Running: Hashable, Decodable, Sendable {
    var id: String
  }

  struct Requested: Hashable, Decodable, Sendable {
    enum Status: String, Decodable, Sendable {
      case preparing
      case ready
    }

    var shape: MockShape
    var status: Status
  }

  var access: Access
  /// Each area's color, by the exact name the options list it under.
  var areaColors: [String: ExamAreaColor]
  var examDocument: ExamDocument
  var examName: String
  var lastMock: ExamMockSummary?
  var options: [MockOption]
  var requested: Requested?
  var running: Running?
  var sizeSource: MockSizeSource

  var offersMock: Bool { running != nil || !options.isEmpty }
}
