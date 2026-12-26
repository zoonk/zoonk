import Foundation
import Observation
import ZoonkCore

/// One answer to one question. Said again after a lost reply it's the same one, saved once.
public struct PracticeSubmission<Answer: Equatable & Sendable>: Equatable, Sendable {
  public let workID: String
  public let questionID: String
  public let answer: Answer
  public let durationMs: Int
  public let submissionID: UUID
}

/// Each throws `APIError` or `SchoolRefusal`.
@MainActor
public protocol PracticeAPI<Answer, Feedback> {
  associatedtype Answer: Equatable & Sendable
  associatedtype Feedback: Sendable

  func start() async throws -> String
  /// Nil when this question was already answered.
  func answer(_ given: PracticeSubmission<Answer>) async throws -> Feedback?
  /// Nil while an answer of theirs never arrived.
  func finish(_ workID: String) async throws -> StudyMarks?
}

/// How a lesson or a practice ended: each answer is one mark, with no score and no prize.
public struct StudyMarks: Hashable, Sendable {
  public let right: Int
  /// To see again.
  public let wrong: Int
  /// Read by the teacher.
  public let waiting: Int

  public init(right: Int, wrong: Int, waiting: Int) {
    self.right = right
    self.wrong = wrong
    self.waiting = waiting
  }
}

/// A teacher's practice, one question at a time, on the school's own record.
@MainActor
@Observable
public final class PracticeRun<Answer: Equatable & Sendable, Feedback: Sendable> {
  public enum Phase {
    /// It was answered on another device, so what's left is read again.
    case alreadyAnswered
    case answering
    case answerFailed
    case checked(Answer, Feedback)
    case checking
    /// Opened again with every answer in: finishing waits for a tap.
    case finishReady
    case finishing
    case finishFailed
    case finished(StudyMarks)
  }

  /// Which questions it asks, and how each that's answered went.
  public struct Asked: Equatable, Sendable {
    public let id: String
    public var isRight: Bool?

    public init(id: String, isRight: Bool?) {
      self.id = id
      self.isRight = isRight
    }
  }

  public private(set) var phase: Phase
  public private(set) var asked: [Asked]
  public private(set) var index: Int
  /// The answer Check would send; nil until it's whole.
  public var draft: Answer?
  public private(set) var failures = 0
  public var time: QuestionTime

  /// They've begun an answer or the end of it, so what's read from now on never begins it again.
  public var isUnderWay: Bool { draft != nil || hasSent }

  private let api: any PracticeAPI<Answer, Feedback>
  private let isRight: (Feedback) -> Bool
  @ObservationIgnored private var hasSent = false
  @ObservationIgnored private var workID: String?
  @ObservationIgnored private var tried: Answer?
  @ObservationIgnored private var unsaved: PracticeSubmission<Answer>?

  public init(
    asked: [Asked], workID: String?, api: any PracticeAPI<Answer, Feedback>,
    time: QuestionTime = QuestionTime(), isRight: @escaping (Feedback) -> Bool
  ) {
    self.asked = asked
    self.workID = workID
    self.api = api
    self.time = time
    self.isRight = isRight
    let first = asked.firstIndex { $0.isRight == nil } ?? asked.count
    index = first
    phase = first == asked.count ? .finishReady : .answering
  }

  public var acceptsAnswer: Bool {
    switch phase {
    case .answering, .answerFailed: true
    default: false
    }
  }

  /// An answer sent again unchanged is the same one, with the time it first took.
  public func submit(_ answer: Answer) async {
    guard acceptsAnswer, asked.indices.contains(index) else { return }
    hasSent = true
    let id = asked[index].id
    let again = unsaved.flatMap { $0.questionID == id && $0.answer == answer ? $0 : nil }
    let (durationMs, submissionID) = (
      again?.durationMs ?? time.milliseconds, again?.submissionID ?? UUID()
    )
    tried = answer
    phase = .checking

    do {
      let given = PracticeSubmission(
        workID: try await open(), questionID: id, answer: answer, durationMs: durationMs,
        submissionID: submissionID)
      unsaved = given

      if let feedback = try await api.answer(given) {
        asked[index].isRight = isRight(feedback)
        phase = .checked(answer, feedback)
      } else {
        phase = .alreadyAnswered
      }

      unsaved = nil
      failures = 0
    } catch {
      failures += 1
      phase = .answerFailed
    }
  }

  public func retry() async {
    if let tried { await submit(tried) }
  }

  /// Opening a practice starts nothing: the first answer does.
  private func open() async throws -> String {
    if let workID { return workID }
    let started = try await api.start()
    workID = started
    return started
  }

  public func next() async {
    guard case .checked = phase else { return }
    index += 1
    draft = nil
    time.restart()

    if index < asked.count {
      phase = .answering
    } else {
      await finish()
    }
  }

  public func finish() async {
    if case .finishing = phase { return }
    hasSent = true
    phase = .finishing

    do {
      guard let marks = try await api.finish(try await open()) else { throw APIError.unavailable }
      failures = 0
      phase = .finished(marks)
    } catch {
      failures += 1
      phase = .finishFailed
    }
  }
}
