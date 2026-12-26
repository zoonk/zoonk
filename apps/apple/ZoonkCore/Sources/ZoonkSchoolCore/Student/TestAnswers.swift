import Foundation
import ZoonkCore

/// One answer on its way to the school.
public struct SaidOnTest<Answer: Codable & Equatable & Sendable>: Codable, Equatable, Sendable {
  public let workID: String
  public let questionID: String
  /// Nil once they cleared what they had said.
  public let answer: Answer?
  /// By the school's clock, so what's said last counts whichever arrives last.
  public let at: Date
  public let durationMs: Int
  public let submissionID: UUID

  var place: String { "\(Self.places(in: workID))\(questionID)" }

  /// What the place of each answer in one test starts with.
  static func places(in workID: String) -> String { "\(workID):" }
}

/// What the school says each time it hears from a test being taken.
public struct TestBeat<Question: Sendable>: Sendable {
  public enum After: Sendable {
    /// What the year's first test asks next. Nil when that was the last one, and in any other test.
    case next(AskedOnTest<Question>?)
  }

  public let isOver: Bool
  /// By the school's clock. Nil for no clock.
  public let endsAt: Date?
  public let now: Date
  /// Only after an answer.
  public let after: After?

  public init(isOver: Bool, endsAt: Date?, now: Date, after: After? = nil) {
    self.isOver = isOver
    self.endsAt = endsAt
    self.now = now
    self.after = after
  }
}

public struct AskedOnTest<Question: Sendable>: Sendable {
  public let id: String
  public let question: Question

  public init(id: String, question: Question) {
    self.id = id
    self.question = question
  }
}

extension AskedOnTest: Equatable where Question: Equatable {}

/// Saves a test's answers whenever they get there, and tells the test's own screen what the school
/// said.
@MainActor
public final class TestAnswers<Question: Sendable, Answer: Codable & Equatable & Sendable>:
  WaitingKind
{
  public typealias Send =
    @MainActor (
      _ said: SaidOnTest<Answer>, _ key: UUID, _ session: AuthenticatedSession
    ) async throws -> TestBeat<Question>

  public let name = "testAnswer"
  private let answer: Send
  private var screens: [UUID: (workID: String, hear: (TestBeat<Question>) -> Void)] = [:]

  public init(answer: @escaping Send) {
    self.answer = answer
  }

  public func send(
    _ waiting: Waiting<SaidOnTest<Answer>>, as session: AuthenticatedSession
  ) async throws -> Sent<SaidOnTest<Answer>> {
    let said = waiting.content
    let beat: TestBeat<Question>

    do {
      beat = try await answer(said, waiting.key, session)
    } catch let refusal as SchoolRefusal where refusal.reason == "otherQuestion" {
      // The year's first test already went on from this question.
      return .saved
    } catch  where Self.isFinal(error) {
      // Nobody can answer it anymore, such as after the school year closed.
      beat = TestBeat(isOver: true, endsAt: nil, now: said.at)
    }

    tell(said.workID, beat)
    return beat.isOver ? .ended(under: SaidOnTest<Answer>.places(in: said.workID)) : .saved
  }

  private static func isFinal(_ error: any Error) -> Bool {
    (error as? SchoolRefusal).map { !$0.isForLater } ?? (error as? APIError == .notFound)
  }

  func follow(_ workID: String, as screen: UUID, _ hear: @escaping (TestBeat<Question>) -> Void) {
    screens[screen] = (workID, hear)
  }

  func unfollow(_ screen: UUID) {
    screens[screen] = nil
  }

  private func tell(_ workID: String, _ beat: TestBeat<Question>) {
    for screen in screens.values where screen.workID == workID { screen.hear(beat) }
  }
}
