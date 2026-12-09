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

  /// "Speed up" comes two questions' time behind and holds until the learner is within one, but
  /// never lets them fall behind by more than a share of the time left, so the last minutes still
  /// warn.
  private struct Rule {
    var questions: Double
    var shareOfLeft: Double
  }

  private static let speedUpRule = Rule(questions: 2, shareOfLeft: 0.1)
  private static let backOnPaceRule = Rule(questions: 1, shareOfLeft: 0.05)

  /// Nil until two questions' time has passed, and once every question is answered. `answered` and
  /// `total` count as the answered bar does; an essay is credited by the time spent on it, up to
  /// its share of the clock.
  static func read(
    answered: Int, answeredQuestions: Int, total: Int, essaySecondsSpent: [Double],
    pace: MockPace, elapsed: TimeInterval, left: TimeInterval, wasSpeedUp: Bool
  ) -> MockPaceReading? {
    guard answered < total, elapsed >= speedUpRule.questions * pace.questionSeconds else {
      return nil
    }

    let essays = essaySecondsSpent.reduce(0) { $0 + min($1, pace.essaySeconds) }
    let behind = elapsed - Double(answeredQuestions) * pace.questionSeconds - essays

    func allowance(_ rule: Rule) -> Double {
      min(rule.questions * pace.questionSeconds, rule.shareOfLeft * left)
    }

    return MockPaceReading(
      mark: min(1, max(0, (Double(answered) + behind / pace.questionSeconds) / Double(total))),
      speedUp: behind >= allowance(speedUpRule)
        || (wasSpeedUp && behind > allowance(backOnPaceRule)))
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
      answered: counts.answered,
      answeredQuestions: counts.answered - counts.essays
        + counts.blankEssays,
      total: counts.total,
      essaySecondsSpent: questions.filter { $0.format == .essay }.map {
        let time = timeOnQuestion($0.itemId).components
        return Double(time.seconds) + Double(time.attoseconds) / 1e18
      },
      pace: pace, elapsed: now.timeIntervalSince(pace.startedAt),
      left: current.deadline.timeIntervalSince(now), wasSpeedUp: previous?.speedUp == true)
  }
}
