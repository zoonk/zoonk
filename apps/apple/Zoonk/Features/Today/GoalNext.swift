import Foundation

enum GoalNext: OmittableAPIContent, Hashable, Sendable {
  case set(NextSet)
  /// The goal has lessons left and the next ones aren't outlined; `writing` while a run does it.
  case preparing(writing: Bool, exam: NextSet.Exam? = nil, datedMock: NextSet.DatedMock? = nil)
  case finished(NextLevelOffer?, exam: NextSet.Exam? = nil, datedMock: NextSet.DatedMock? = nil)

  private enum CodingKeys: String, CodingKey { case datedMock, exam, offer, status, writing }

  init(from decoder: any Decoder) throws {
    let fields = try decoder.container(keyedBy: CodingKeys.self)
    let exam = try fields.decodeIfPresent(NextSet.Exam.self, forKey: .exam)
    let datedMock = try fields.decodeIfPresent(NextSet.DatedMock.self, forKey: .datedMock)

    switch try fields.decode(String.self, forKey: .status) {
    case "set": self = .set(try NextSet(from: decoder))
    case "preparing":
      self = .preparing(
        writing: try fields.decode(Bool.self, forKey: .writing), exam: exam, datedMock: datedMock)
    case "finished":
      self = .finished(
        try fields.decodeIfPresent(NextLevelOffer.self, forKey: .offer), exam: exam,
        datedMock: datedMock)
    default: throw UnsupportedAPIEnum()
    }
  }

  /// The goal's exam in its last 30 days, whatever comes next; nil outside them.
  var exam: NextSet.Exam? {
    switch self {
    case .set(let next): next.exam
    case .preparing(_, let exam, _), .finished(_, let exam, _): exam
    }
  }

  var datedMock: NextSet.DatedMock? {
    switch self {
    case .set(let next): next.datedMock
    case .preparing(_, _, let mock), .finished(_, _, let mock): mock
    }
  }

  /// A run is outlining the next lessons now.
  var isWriting: Bool {
    if case .preparing(true, _, _) = self { true } else { false }
  }

  init(_ next: Components.Schemas.GoalNext) throws {
    self = try StudyJSON.recode(next)
  }

  /// The goal's set, or the mock the learner dated on its own while the goal has none.
  var shown: NextSet? {
    switch self {
    case .set(let next): next
    case .preparing(_, let exam, let mock):
      mock.map { NextSet(only: $0, exam: exam, preparesMore: true) }
    case .finished(_, let exam, let mock): mock.map { NextSet(only: $0, exam: exam) }
    }
  }

  /// What's shown while a stop of it, or the day's review, is free to start.
  var open: NextSet? {
    shown.flatMap { $0.next == nil ? nil : $0 }
  }
}

struct NextSet: Decodable, Hashable, Sendable {
  struct Exam: Decodable, Hashable, Sendable {
    let daysLeft: Int
    let estimated: Bool
    let name: String
  }

  struct Following: Decodable, Hashable, Sendable {
    let lessons: Int
    let title: String
  }

  /// The goal's one review of the day, after the set's stop `afterKey`, or before them all.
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

  /// The mock the learner asked for on a day they named, beside the set and before it.
  struct DatedMock: OmittableAPIContent, Hashable, Sendable {
    let stop: GoalStop
    /// What its requests send in the set's place.
    let turnId: String

    private enum CodingKeys: String, CodingKey { case turnId }

    init(from decoder: any Decoder) throws {
      turnId = try decoder.container(keyedBy: CodingKeys.self)
        .decode(String.self, forKey: .turnId)
      stop = try GoalStop(from: decoder)
    }
  }

  private enum CodingKeys: String, CodingKey {
    case datedMock, exam, following, nextKey, review, set
  }

  let datedMock: DatedMock?
  /// In its last 30 days; nil outside them.
  let exam: Exam?
  let following: Following?
  let nextKey: String?
  let review: Review?
  let set: GoalSet
  /// The goal's next lessons are on their way, not named yet, behind a dated mock on its own.
  var preparesMore = false

  var goesOn: Bool { following != nil || preparesMore }

  /// Every stop the learner can meet now, the dated mock first.
  var stops: [GoalStop] {
    (datedMock.map { [$0.stop] } ?? []) + setStops
  }

  /// The set's stops with the day's review where it comes, as Today's list and Up next show them.
  var setStops: [GoalStop] {
    guard let review else { return set.stops }

    var stops = set.stops
    let after = review.afterKey.flatMap { key in stops.firstIndex { $0.key == key } }
    stops.insert(review.stop, at: after.map { $0 + 1 } ?? 0)
    return stops
  }

  var next: GoalStop? {
    stops.first { $0.key == nextKey }
  }

  func startableStop(_ key: String?) -> GoalStop? {
    stops.first { $0.key == key && $0.canStart }
  }

  /// What holds the stop: the set, or the dated mock's turn on its own, which no set counts.
  func part(holding stop: GoalStop) -> NextSet {
    guard let datedMock, datedMock.stop.key == stop.key else { return self }
    return NextSet(only: datedMock, exam: exam)
  }

  /// The set's own place: while the day's review or a dated mock comes next, the stop that follows.
  var placeKey: String? {
    let open = set.stops.filter(\.canStart)
    let lesson = open.first { $0.kind == .lesson && $0.hold == nil }
    return (set.stops.first { $0.key == nextKey } ?? lesson ?? open.first)?.key
  }

  /// A set's closing stop asks about its lessons, so it opens once they're over.
  func opens(_ stop: GoalStop) -> Bool {
    guard stop.canStart else { return false }

    switch stop.kind {
    case .call, .practice, .trickster:
      return stop.status == .active
        || set.stops.allSatisfy { $0.kind != .lesson || !$0.canStart }
    case .essay, .lesson, .mock, .review, .test:
      return true
    }
  }
}

extension NextSet {
  fileprivate init(only mock: DatedMock, exam: Exam?, preparesMore: Bool = false) {
    self.init(
      datedMock: nil, exam: exam, following: nil, nextKey: mock.stop.key, review: nil,
      set: GoalSet(id: mock.turnId, kind: .mock, stops: [mock.stop], title: nil),
      preparesMore: preparesMore)
  }
}

struct GoalSet: Decodable, Hashable, Sendable {
  enum Kind: String, UnknownAPIValue, Sendable {
    case unrecognized
    case lessons, mock, essay, test
  }

  /// The same before and after starting or skipping one of its stops opens it.
  let id: String
  let kind: Kind
  let stops: [GoalStop]
  let title: String?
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
    case lesson, practice, trickster, call, mock, essay, test, review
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
  let big: Bool
  let blockId: String?
  let canSkip: Bool
  let fullPaper: Bool
  /// Core's answer to whether the lesson cap holds it: one already started, from the Library
  /// too, never is.
  let hold: HeldStart?
  let key: String
  let kind: Kind
  let lessonId: String?
  let minutes: Int?
  let number: Int?
  let planItemId: String?
  let questions: Int?
  let sessionId: String?
  let status: Status
  let summary: String?
  let title: String?
  let wait: Wait?

  var id: String { key }

  var isOver: Bool {
    switch status {
    case .done, .known, .skipped: true
    case .active, .later, .todo: false
    }
  }

  var canStart: Bool { status == .todo || status == .active }

  /// A stop of its own between two sets, as fine to skip as to start.
  var isLongTask: Bool { kind == .mock || kind == .essay || kind == .test }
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
