import Foundation

struct StudyDay: Decodable, Equatable, Sendable {
  let blocks: [StudyBlock]
  let nextPosition: Int?

  var nextBlock: StudyBlock? {
    blocks.first { $0.position == nextPosition }
  }
}

struct StudyBlock: OmittableAPIContent, Hashable, Sendable {
  enum Status: String, Decodable, Sendable {
    case active
    case completed
    case pending
    case skipped
  }

  enum WaitReason: String, UnknownAPIValue, Sendable {
    case unrecognized
    case challenge
    case lessons
  }

  let estimatedMinutes: Int
  let kind: StudyBlockKind
  let lessonId: String?
  let position: Int
  let status: Status
  let title: String?
  let waitReason: WaitReason?

  var isFinished: Bool {
    status == .completed || status == .skipped
  }

  var displayTitle: String { title ?? learnKind.name }

  var learnKind: LearnKind {
    switch kind {
    case .checkpoint: .challenge
    case .learn: .lesson
    case .practice: .practice
    case .produce: .essay
    case .review: .review
    }
  }
}

struct StudyWeek: Decodable, Equatable, Sendable {
  /// Core's `StudyWeekDay`, which the Plan's week draws with `WeekDayRing`.
  struct Day: OmittableAPIContent, Equatable, Sendable {
    /// Day blocks done and not skipped; extra work isn't counted.
    let completed: Int
    let date: String
    /// What the learner's plans give the day; 0 on a day without study.
    let goalMinutes: Double
    /// The day's list was finished once, or a day without one was studied.
    let hitGoal: Bool
    let isToday: Bool
    let kind: String
    /// Time studied, extras included.
    let minutes: Int
    let studied: Bool
    let total: Int
  }

  let days: [Day]
}
