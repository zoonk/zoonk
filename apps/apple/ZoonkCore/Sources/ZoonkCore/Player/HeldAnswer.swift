import Foundation

/// A device-graded answer the server hasn't taken yet: its whole check, sent again under its own run
/// and attempt id so the server records it once, with the grade and time the lesson places the
/// learner by until then.
public struct HeldAnswer: Codable, Hashable, Sendable {
  public let stepId: String
  public let answer: LessonAnswer
  public let attemptId: String
  /// Nil until the lesson's start gives it one.
  public var runId: String?
  public let durationMs: Int
  public let usedHelp: Bool
  public let grade: LocalGrade
  public let answeredAt: Date

  public init(
    stepId: String, answer: LessonAnswer, attemptId: String, runId: String?, durationMs: Int,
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

/// One learner's held answers for one lesson, kept on the device so leaving the lesson or losing the
/// app doesn't lose them. Each change reads the list again: two players can hold the same lesson's
/// answers (two windows, or one closed while its send was still out).
public struct HeldLessonAnswers {
  private let key: String
  private let guestKeys: [String: String]
  private let defaults: UserDefaults

  public init(
    learnerId: String, lessonId: String, defaults: UserDefaults, guestRuns: [String: String] = [:]
  ) {
    guestKeys = guestRuns.mapValues { "lesson.held.\($0).\(lessonId)" }
    key = "lesson.held.\(learnerId).\(lessonId)"
    self.defaults = defaults
  }

  public func read() -> [HeldAnswer] {
    let linked = Set(guestKeys.values).flatMap { guestKey in
      entries(guestKey).filter { answer in
        answer.runId.map { guestKeys[$0] == guestKey } ?? true
      }
    }
    let own = entries(key)
    return linked.isEmpty ? own : (own + linked).sorted { $0.answeredAt < $1.answeredAt }
  }

  private func entries(_ key: String) -> [HeldAnswer] {
    defaults.data(forKey: key).flatMap { try? JSONDecoder().decode([HeldAnswer].self, from: $0) }
      ?? []
  }

  /// One kept before its run started is replaced in its place, so the order they were given stays.
  public func keep(_ answer: HeldAnswer) {
    var kept = entries(key)
    if let index = kept.firstIndex(where: { $0.attemptId == answer.attemptId }) {
      kept[index] = answer
    } else {
      kept.append(answer)
    }
    write(kept, to: key)
  }

  public func drop(_ answer: HeldAnswer) {
    for source in Set([key] + guestKeys.values) {
      write(entries(source).filter { $0.attemptId != answer.attemptId }, to: source)
    }
  }

  private func write(_ answers: [HeldAnswer], to key: String) {
    if answers.isEmpty {
      defaults.removeObject(forKey: key)
    } else if let data = try? JSONEncoder().encode(answers) {
      defaults.set(data, forKey: key)
    }
  }
}
