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
  /// Given before the lesson's start gave a run, so the server judges it by when it was given.
  public let isBeforeRun: Bool?

  public init(
    stepId: String, answer: LessonAnswer, attemptId: String, runId: String?, durationMs: Int,
    usedHelp: Bool, grade: LocalGrade, answeredAt: Date
  ) {
    isBeforeRun = runId == nil ? true : nil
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
  private let linkedKeys: Set<String>
  private let writtenKeys: [String]
  private let defaults: any LessonKeeping

  public init(
    learnerId: String, lessonId: String, defaults: any LessonKeeping,
    guestRuns: [String: String] = [:], guestIds: [String] = []
  ) {
    linkedKeys = Set((guestIds + guestRuns.values).map { "lesson.held.\($0).\(lessonId)" })
    writtenKeys = ([learnerId] + guestIds).map { "lesson.written.\($0).\(lessonId)" }
    guestKeys = guestRuns.mapValues { "lesson.held.\($0).\(lessonId)" }
    key = "lesson.held.\(learnerId).\(lessonId)"
    self.defaults = defaults
  }

  public func read() -> [HeldAnswer] {
    let linked = linkedKeys.flatMap { guestKey in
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
    for guestKey in linkedKeys { drop(answer, from: guestKey) }
    var kept = entries(key)
    if let index = kept.firstIndex(where: { $0.attemptId == answer.attemptId }) {
      kept[index] = answer
    } else {
      kept.append(answer)
    }
    write(kept, to: key)
  }

  public func drop(_ answer: HeldAnswer) {
    for source in linkedKeys.union([key]) { drop(answer, from: source) }
  }

  private func drop(_ answer: HeldAnswer, from source: String) {
    let kept = entries(source)
    guard kept.contains(where: { $0.attemptId == answer.attemptId }) else { return }
    write(kept.filter { $0.attemptId != answer.attemptId }, to: source)
  }

  /// What the learner wrote for a check only the server grades, sent before the lesson's start
  /// gave a run. It comes back as they left it, to check again.
  public func written() -> [String: LessonAnswer] {
    writtenKeys.reversed().reduce(into: [:]) { all, source in
      let kept = defaults.data(forKey: source)
        .flatMap { try? JSONDecoder().decode([String: LessonAnswer].self, from: $0) }
      all.merge(kept ?? [:]) { _, own in own }
    }
  }

  public func keepWritten(_ answer: LessonAnswer?, for stepId: String) {
    var kept = written()
    guard kept[stepId] != answer else { return }
    kept[stepId] = answer
    for source in writtenKeys { defaults.keep(nil, forKey: source) }
    if !kept.isEmpty, let data = try? JSONEncoder().encode(kept) {
      defaults.keep(data, forKey: writtenKeys[0])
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
