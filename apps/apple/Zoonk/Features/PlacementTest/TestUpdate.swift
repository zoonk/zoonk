import Foundation
import Observation

/// Stops a test at a question this version can't ask. Read as no question, it would end the test on
/// what was answered so far, so the screen says to update instead; the answers are already saved.
@MainActor
@Observable
final class TestUpdate {
  private(set) var isNeeded = false

  /// What `read` answered. A question that needs the update ends whatever asked for it.
  func reading<Answer>(_ read: () async throws -> Answer) async throws -> Answer {
    do {
      return try await read()
    } catch APIError.updateNeeded, OnboardingError.failed(.updateNeeded) {
      isNeeded = true
      throw CancellationError()
    }
  }
}

extension GoalPlacement {
  /// Itself, once its next question reads in this version.
  func askable() throws -> Self {
    do {
      if let next { _ = try PracticeJSON.recode(next, as: PracticeQuestion.self) }
    } catch {
      throw apiError(from: error)
    }

    return self
  }
}
