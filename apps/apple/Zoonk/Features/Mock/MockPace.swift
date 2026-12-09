import Foundation

/// Main's `MockSectionPace`: each question's even share of the section's clock, and an essay's.
struct MockPace: Hashable, Decodable, Sendable {
  var essaySeconds: Double
  var questionSeconds: Double
  var startedAt: Date
}

/// Main's `readMockPace`: `mark` is where an even pace would have the answered bar by now, from 0
/// to 1.
struct MockPaceReading: Equatable {
  var mark: Double
  var speedUp: Bool

  /// Two questions' time behind says "speed up"; it holds until the learner is within one.
  private static let speedUpBehind = 2.0
  private static let backOnPaceBehind = 1.0

  /// Nil until two questions' time has passed, and once every question is answered.
  static func read(
    answered: Int, answeredEssays: Int, total: Int, pace: MockPace, elapsed: TimeInterval,
    wasSpeedUp: Bool
  ) -> MockPaceReading? {
    let answeredQuestions = answered - answeredEssays

    guard answered < total, elapsed >= speedUpBehind * pace.questionSeconds else {
      return nil
    }

    let done =
      Double(answeredQuestions) * pace.questionSeconds + Double(answeredEssays) * pace.essaySeconds
    let behind = (elapsed - done) / pace.questionSeconds

    return MockPaceReading(
      mark: min(1, max(0, (Double(answered) + behind) / Double(total))),
      speedUp: behind >= speedUpBehind || (wasSpeedUp && behind > backOnPaceBehind))
  }
}

extension MockRun {
  /// None in a forward-only section's end review or once the clock ran out.
  func pace(at now: Date, previous: MockPaceReading?) -> MockPaceReading? {
    guard let current, let pace = current.pace, !moves.reviewing,
      now < current.deadline
    else { return nil }

    let counts = MockSectionCounts(run: self)

    return MockPaceReading.read(
      answered: counts.answered, answeredEssays: counts.essays - counts.blankEssays,
      total: counts.total, pace: pace, elapsed: now.timeIntervalSince(pace.startedAt),
      wasSpeedUp: previous?.speedUp == true)
  }
}
