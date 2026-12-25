import Foundation

enum GoalNext: OmittableAPIContent, Hashable, Sendable {
  case study(StudyNext)
  /// The goal has lessons left and the next ones aren't outlined; `writing` while a run does it.
  case preparing(
    writing: Bool, exam: StudyNext.Exam? = nil, stage: PathStage? = nil, datedMock: GoalStop? = nil,
    mistakes: GoalStop? = nil)
  case finished(FinishedNext, exam: StudyNext.Exam? = nil)

  private enum CodingKeys: String, CodingKey {
    case datedMock, exam, mistakes, stage, status, writing
  }

  init(from decoder: any Decoder) throws {
    let fields = try decoder.container(keyedBy: CodingKeys.self)
    let exam = try fields.decodeIfPresent(StudyNext.Exam.self, forKey: .exam)

    switch try fields.decode(String.self, forKey: .status) {
    case "study": self = .study(try StudyNext(from: decoder))
    case "preparing":
      self = .preparing(
        writing: try fields.decode(Bool.self, forKey: .writing), exam: exam,
        stage: try fields.decodeIfPresent(PathStage.self, forKey: .stage),
        datedMock: try fields.decodeIfPresent(GoalStop.self, forKey: .datedMock),
        mistakes: try fields.decodeIfPresent(GoalStop.self, forKey: .mistakes))
    case "finished": self = .finished(try FinishedNext(from: decoder), exam: exam)
    default: throw UnsupportedAPIEnum()
    }
  }

  /// The goal's exam in its last 30 days, whatever comes next; nil outside them.
  var exam: StudyNext.Exam? {
    switch self {
    case .study(let next): next.exam
    case .preparing(_, let exam, _, _, _), .finished(_, let exam): exam
    }
  }

  /// The stage of the plan the learner is in, over the block or the wait for its lessons.
  var stage: PathStage? {
    switch self {
    case .study(let next): next.stage
    case .preparing(_, _, let stage, _, _): stage
    case .finished: nil
    }
  }

  /// A mock the learner asked for on a day they named, over the block or in its place.
  var datedMock: GoalStop? {
    switch self {
    case .study(let next): next.datedMock
    case .preparing(_, _, _, let mock, _): mock
    case .finished(let next, _): next.datedMock
    }
  }

  /// The stage's mistakes, over the block or the wait for its lessons.
  var mistakes: GoalStop? {
    switch self {
    case .study(let next): next.mistakes
    case .preparing(_, _, _, _, let mistakes): mistakes
    case .finished: nil
    }
  }

  /// A run is outlining the next lessons now.
  var isWriting: Bool {
    if case .preparing(true, _, _, _, _) = self { true } else { false }
  }

  init(_ next: Components.Schemas.GoalNext) throws {
    self = try PracticeJSON.recode(next)
  }

  /// The block, or a dated mock and the stage's mistakes on their own while the goal has no block
  /// to study.
  var shown: StudyNext? {
    switch self {
    case .study(let next): next
    case .preparing(_, let exam, let stage, let mock, let mistakes):
      StudyNext(only: mock, mistakes: mistakes, exam: exam, stage: stage)
    case .finished(let next, let exam):
      StudyNext(only: next.datedMock, exam: exam)
    }
  }

  /// What's shown while a stop of it, or the day's review, is free to start.
  var open: StudyNext? {
    shown.flatMap { $0.next == nil ? nil : $0 }
  }

  /// The stop that comes next: without a block to study, a dated mock, then the stage's mistakes.
  var upNext: GoalStop? { shown?.next }

  /// Every stop the learner can take now: a finished goal keeps a lesson to redo and fights to win.
  var stops: [GoalStop] {
    switch self {
    case .study(let next): next.stops
    case .finished(let next, _): [next.datedMock].compactMap(\.self) + next.stops
    case .preparing(_, _, _, let mock, let mistakes): [mock, mistakes].compactMap(\.self)
    }
  }
}

/// A goal with nothing on its path left to do.
struct FinishedNext: Decodable, Hashable, Sendable {
  var datedMock: GoalStop?
  /// The Trickster's fights the learner lost or put off, still to win.
  var fights: [GoalStop] = []
  var offer: NextLevelOffer?
  /// A studied lesson the learner asked to go over again.
  var returning: GoalStop?

  var stops: [GoalStop] { [returning].compactMap(\.self) + fights }
}

struct StudyNext: Decodable, Hashable, Sendable {
  struct Exam: Decodable, Hashable, Sendable {
    let daysLeft: Int
    let estimated: Bool
    let name: String
  }

  struct Following: Decodable, Hashable, Sendable {
    let lessons: Int
    let title: String
  }

  /// The goal's one review of the day, after the block's stop `afterKey`, or before them all.
  struct Review: OmittableAPIContent, Hashable, Sendable {
    let afterKey: String?
    let stop: GoalStop

    private enum CodingKeys: String, CodingKey { case afterKey }

    init(from decoder: any Decoder) throws {
      afterKey = try decoder.container(keyedBy: CodingKeys.self)
        .decodeIfPresent(String.self, forKey: .afterKey)
      stop = try GoalStop(from: decoder)
    }
  }

  let block: StudyBlock
  /// A mock the learner asked for on a day they named: over the block and never part of it.
  let datedMock: GoalStop?
  /// The goal's mistakes from earlier days, offered as the stage starts: over the block and never
  /// part of it.
  var mistakes: GoalStop?
  /// In its last 30 days; nil outside them.
  let exam: Exam?
  let following: Following?
  let nextKey: String?
  /// A lesson that came back, offered beside the block and never counted in it.
  let returning: GoalStop?
  let review: Review?
  /// The stage of the plan the block is in; nil for a goal with no stages, such as a quick
  /// explanation.
  var stage: PathStage?

  /// A dated mock, the stage's mistakes, the block's stops with the day's review where it comes,
  /// then the lesson that came back, as Today's list and Up next show them.
  var stops: [GoalStop] {
    ownStops + blockStops + [returning].compactMap(\.self)
  }

  /// What the goal offers outside the block: a mock the learner dated, then the stage's mistakes.
  var ownStops: [GoalStop] { [datedMock, mistakes].compactMap(\.self) }

  /// Whether the stop is the mock the learner dated, which isn't part of the block.
  func isDated(_ stop: GoalStop) -> Bool { datedMock?.key == stop.key }

  /// Whether the stop is outside the block: a dated mock or the stage's mistakes.
  func isOwn(_ stop: GoalStop) -> Bool { ownStops.contains { $0.key == stop.key } }

  /// The block's stops with the day's review where it comes, as Today lists them under the block.
  var blockStops: [GoalStop] {
    var stops = block.stops

    if let review {
      let after = review.afterKey.flatMap { key in stops.firstIndex { $0.key == key } }
      stops.insert(review.stop, at: after.map { $0 + 1 } ?? 0)
    }

    return stops
  }

  var next: GoalStop? {
    stops.first { $0.key == nextKey }
  }

  /// A call's practice key gives the practice it offers in its place.
  func startableStop(_ key: String?) -> GoalStop? {
    let stop =
      stops.first { $0.key == key } ?? stops.first { $0.practiceKey == key }?.practiceInstead
    return stop?.canStart == true ? stop : nil
  }
}

extension StudyNext {
  /// A dated mock and the stage's mistakes alone, while the goal's next lessons are on their way or
  /// its plan is finished; nil when neither is offered.
  fileprivate init?(
    only mock: GoalStop?, mistakes: GoalStop? = nil, exam: Exam?, stage: PathStage? = nil
  ) {
    guard let first = mock ?? mistakes else { return nil }
    self.init(
      block: StudyBlock(kind: .longTask, stops: [], title: nil), datedMock: mock,
      mistakes: mistakes, exam: exam, following: nil, nextKey: first.key, returning: nil,
      review: nil, stage: stage)
  }
}

/// Up to four lessons of one chapter and the stop that closes them, or one long task.
struct StudyBlock: Decodable, Hashable, Sendable {
  enum Kind: String, Decodable, Sendable {
    case lessons, longTask
  }

  var kind: Kind = .lessons
  let stops: [GoalStop]
  /// An exam's subject the block's chapter belongs to.
  var subject: String?
  let title: String?

  private enum CodingKeys: String, CodingKey { case kind, stops, subject, title }

  init(kind: Kind = .lessons, stops: [GoalStop], subject: String? = nil, title: String?) {
    self.kind = kind
    self.stops = stops
    self.subject = subject
    self.title = title
  }

  init(from decoder: any Decoder) throws {
    let fields = try decoder.container(keyedBy: CodingKeys.self)
    kind =
      try fields.decodeIfPresent(String.self, forKey: .kind).flatMap(Kind.init(rawValue:))
      ?? .lessons
    stops = try fields.decode([GoalStop].self, forKey: .stops)
    subject = try fields.decodeIfPresent(String.self, forKey: .subject)
    title = try fields.decodeIfPresent(String.self, forKey: .title)
  }
}

/// Core's `StudyNextHold`: the lesson-start cap holding a lesson the learner hasn't started.
struct HeldStart: Decodable, Hashable, Sendable {
  struct Limit: Decodable, Hashable, Sendable {
    let availableAt: Date?
    let period: String
    let tier: LearnerTier
  }

  let limit: Limit

  var helpLimit: HelpLimit {
    .reached(period: limit.period, tier: limit.tier, availableAt: limit.availableAt)
  }
}

struct GoalStop: OmittableAPIContent, Hashable, Identifiable, Sendable {
  enum Kind: String, OmittableAPIContent, Sendable {
    case lesson, practice, trickster, call, mock, essay, test, review, mistakes
  }

  enum Status: String, OmittableAPIContent, Sendable {
    /// A review that opens once the goal's first lesson of the day is finished.
    case later
    case todo
    case active
    case done
    case skipped
    /// A test or a placement found the learner knows it, so it was never served.
    case known
  }

  enum Wait: String, OmittableAPIContent, Sendable {
    case writing
  }

  struct Paper: Decodable, Hashable, Sendable {
    let day: Int?
    let canDefer: Bool
    let requested: Bool
  }

  var paper: Paper?
  var needsIntro: Bool { kind == .mock && status == .todo }

  let answeredShare: Double
  let blockId: String?
  let canSkip: Bool
  /// A call's: who the learner talks to, once its situation is written.
  var characterName: String?
  let fullPaper: Bool
  /// Core's answer to whether the lesson cap holds it: one already started, from the Library
  /// too, never is.
  let hold: HeldStart?
  var key: String
  var kind: Kind
  let lessonId: String?
  var minutes: Int?
  let number: Int?
  let planItemId: String?
  /// A call's: the key that starts a practice in its place. Finishing either one completes the stop.
  var practiceKey: String?
  let questions: Int?
  let sessionId: String?
  /// The Trickster's fight's: the stage it ends.
  var stage: Int?
  var status: Status
  var summary: String?
  var title: String?
  let wait: Wait?

  var id: String { key }

  var isOver: Bool {
    switch status {
    case .done, .known, .skipped: true
    case .active, .later, .todo: false
    }
  }

  var isOpen: Bool { status == .todo || status == .active }

  /// A skipped stop is still the learner's to take.
  var canStart: Bool { isOpen || status == .skipped }

  /// A stop of its own between two blocks, as fine to skip as to start.
  var isLongTask: Bool { kind == .mock || kind == .essay || kind == .test }

  /// The practice a call offers in its place: the same stop, started with its practice's key.
  var practiceInstead: GoalStop? {
    guard let practiceKey else { return nil }
    var practice = self
    practice.key = practiceKey
    practice.kind = .practice
    practice.practiceKey = nil
    practice.characterName = nil
    practice.minutes = nil
    practice.summary = nil
    practice.title = nil
    // The call it stands for may have begun; the practice hasn't.
    if practice.status == .active { practice.status = .todo }
    return practice
  }
}

/// Core's `NextLevelOffer`: where a finished goal can go on.
enum NextLevelOffer: OmittableAPIContent, Hashable, Sendable {
  case level(Level)
  case aim(Aim)
  case related(Related)

  /// A new goal at the next level of the plan's course.
  struct Level: Decodable, Hashable, Sendable {
    let goalId: String
    let level: CourseLevel
    var field: Related.Course?
    let startedGoalId: String?
    let title: String
  }

  /// The same language goal with a higher aim, such as B2 after B1.
  struct Aim: Decodable, Hashable, Sendable {
    let from: String
    let goalId: String
    let to: String
  }

  struct Related: Decodable, Hashable, Sendable {
    struct Course: Decodable, Hashable, Identifiable, Sendable {
      let courseId: String
      let title: String

      var id: String { courseId }
    }

    let courses: [Course]
    let goalId: String
  }

  private enum CodingKeys: String, CodingKey { case kind }

  init(from decoder: any Decoder) throws {
    let fields = try decoder.container(keyedBy: CodingKeys.self)

    switch try fields.decode(String.self, forKey: .kind) {
    case "level": self = .level(try Level(from: decoder))
    case "aim": self = .aim(try Aim(from: decoder))
    case "related": self = .related(try Related(from: decoder))
    default: throw UnsupportedAPIEnum()
    }
  }
}

/// The learner's week that holds `today`, Monday first. A day was studied or it wasn't.
struct StudiedWeek: Decodable, Hashable, Sendable {
  struct Day: Decodable, Hashable, Sendable {
    /// `YYYY-MM-DD`, as `today`.
    let date: String
    let studied: Bool
    /// Time in activities finished that day; nil in a story.
    var seconds: Int?
  }

  let days: [Day]
  let today: String

  var daysStudied: Int { days.count(where: \.studied) }

  /// Nil on the week's last day, whose tomorrow is in the next one.
  var tomorrow: Day? {
    days.firstIndex { $0.date == today }.flatMap { index in
      days.indices.contains(index + 1) ? days[index + 1] : nil
    }
  }
}
