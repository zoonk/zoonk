import Foundation

/// A device-graded answer the server hasn't taken yet: its whole check, sent again under its own run
/// and attempt id so the server records it once, with the grade and time the lesson places the
/// learner by until then.
public struct HeldAnswer: Codable, Hashable, Sendable {
  public let stepId: String
  public let answer: LessonAnswer
  public let attemptId: String
  public let runId: String
  public let durationMs: Int
  public let usedHelp: Bool
  public let grade: LocalGrade
  public let answeredAt: Date

  public init(
    stepId: String, answer: LessonAnswer, attemptId: String, runId: String, durationMs: Int,
    usedHelp: Bool, grade: LocalGrade, answeredAt: Date
  ) {
    self.stepId = stepId
    self.answer = answer
    self.attemptId = attemptId
    self.runId = runId
    self.durationMs = durationMs
    self.usedHelp = usedHelp
    self.grade = grade
    self.answeredAt = answeredAt
  }

  public var runAnswer: LessonRunAnswer {
    LessonRunAnswer(
      stepId: stepId, answeredAt: answeredAt, answer: answer,
      result: LessonStepResult(grade, attemptId: attemptId))
  }
}

/// Where a lesson keeps what the server hasn't taken yet: the app's settings, or somewhere sealed.
@MainActor
public protocol LessonKeeping {
  func data(forKey key: String) -> Data?
  /// Nothing takes away what was there.
  func keep(_ data: Data?, forKey key: String)
}

extension UserDefaults: LessonKeeping {
  public func keep(_ data: Data?, forKey key: String) { set(data, forKey: key) }
}

/// One learner's held answers for one lesson, kept on the device so leaving the lesson or losing the
/// app doesn't lose them. Each change reads the list again: two players can hold the same lesson's
/// answers (two windows, or one closed while its send was still out).
@MainActor
public struct HeldLessonAnswers {
  private let key: String
  private let guestKeys: [String: String]
  private let defaults: any LessonKeeping

  public init(
    learnerId: String, lessonId: String, defaults: any LessonKeeping,
    guestRuns: [String: String] = [:]
  ) {
    guestKeys = guestRuns.mapValues { "lesson.held.\($0).\(lessonId)" }
    key = "lesson.held.\(learnerId).\(lessonId)"
    self.defaults = defaults
  }

  public func read() -> [HeldAnswer] {
    let linked = Set(guestKeys.values).flatMap { guestKey in
      entries(guestKey).filter { guestKeys[$0.runId] == guestKey }
    }
    let own = entries(key)
    return linked.isEmpty ? own : (own + linked).sorted { $0.answeredAt < $1.answeredAt }
  }

  private func entries(_ key: String) -> [HeldAnswer] {
    defaults.data(forKey: key).flatMap { try? JSONDecoder().decode([HeldAnswer].self, from: $0) }
      ?? []
  }

  public func keep(_ answer: HeldAnswer) {
    write(entries(key) + [answer], to: key)
  }

  public func drop(_ answer: HeldAnswer) {
    for source in Set([key, guestKeys[answer.runId]].compactMap { $0 }) {
      write(entries(source).filter { $0.attemptId != answer.attemptId }, to: source)
    }
  }

  private func write(_ answers: [HeldAnswer], to key: String) {
    if answers.isEmpty {
      defaults.keep(nil, forKey: key)
    } else if let data = try? JSONEncoder().encode(answers) {
      defaults.keep(data, forKey: key)
    }
  }
}
