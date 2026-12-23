import Foundation

/// A course's test that finished: what this finish skipped, which its Undo gives back, and the
/// test's `result`.
struct PlacementFinish: Equatable, Sendable {
  let lessonsSkipped: Int
  var changeId: String?
  var heldUntilTomorrow = false
  let result: PlacementTestResult?
  /// The missions this finish ended, whose moment plays as the result closes.
  var onboardingMissions: OnboardingMissions?
}

/// A language's level test that finished.
struct LevelTestFinish: Sendable {
  /// The ranges it found; nil for a test with too few answers to place.
  let result: PlacementTestResult?
  let onboardingMissions: OnboardingMissions?
}

enum PlacementFinishOutcome: Equatable, Sendable {
  case finished(PlacementFinish)
  /// Another device already finished the test or started a newer one.
  case stale
}

private struct PlacementSittingBody: Encodable {
  let timeZone = TimeZone.current.identifier
}

private struct PlacementFinishBody: Encodable {
  let attemptId: String
  /// A stop's answers as the learner saw them, so core refuses a position another device moved past.
  let answered: Int?
  let fromScratch = false
  let timeZone = TimeZone.current.identifier
}

private struct PlacementFinishCompletion: Decodable {
  let changeId: String?
  let heldUntilTomorrow: Bool?
  let lessonsSkipped: Int
  let onboardingMissions: OnboardingMissions?
  let result: PlacementTestResult?
}

extension OnboardingAPI {
  /// Opens the test, or goes on with the open one. Asked again, it answers with the test already
  /// open.
  func startPlacementTest(goalID: String, token: String) async throws -> GoalPlacement {
    let body = try PracticeJSON.recode(
      PlacementSittingBody(), as: Components.Schemas.PlacementSittingInput.self)
    let output = try await clients.perform(token: token) { client in
      try await client.createPlacementSitting(path: .init(goalId: goalID), body: .json(body))
    }

    switch output {
    case .ok(let response):
      return try response.body.json.askable()
    case .unauthorized:
      throw APIError.unauthorized
    default:
      throw APIError.unavailable
    }
  }

  /// Finishes the course's test and applies what it skipped.
  func finishPlacementTest(
    goalID: String, attemptID: String, stoppedAt answered: Int?, token: String
  ) async throws -> PlacementFinishOutcome {
    let body = try PracticeJSON.recode(
      PlacementFinishBody(attemptId: attemptID, answered: answered),
      as: Components.Schemas.PlacementCompletionInput.self)
    let output = try await clients.perform(token: token) { client in
      try await client.completeGoalPlacement(path: .init(goalId: goalID), body: .json(body))
    }

    switch output {
    case .ok(let response):
      let completion = try PracticeJSON.recode(
        try response.body.json, as: PlacementFinishCompletion.self)
      return .finished(
        PlacementFinish(
          lessonsSkipped: completion.lessonsSkipped, changeId: completion.changeId,
          heldUntilTomorrow: completion.heldUntilTomorrow == true, result: completion.result,
          onboardingMissions: completion.onboardingMissions))
    case .conflict:
      return .stale
    case .unauthorized:
      throw APIError.unauthorized
    default:
      throw APIError.unavailable
    }
  }

  /// Read-only: the test as it stands, an open attempt included.
  func languageTest(goalID: String, attemptID: String?, token: String) async throws -> LevelTest {
    let output = try await clients.perform(token: token) { client in
      try await client.getLanguageLevelTest(
        path: .init(goalId: goalID), query: .init(attemptId: attemptID))
    }

    switch output {
    case .ok(let response):
      return try PracticeJSON.recode(try response.body.json)
    case .unauthorized:
      throw APIError.unauthorized
    case .notFound:
      throw APIError.notFound
    default:
      throw APIError.unavailable
    }
  }

  /// Opens the level test; asked again, it answers with the open one.
  func startLanguageTest(goalID: String, token: String) async throws -> LevelTest {
    let output = try await clients.perform(token: token) { client in
      try await client.startLanguageLevelTest(path: .init(goalId: goalID), body: .json(.init()))
    }

    switch output {
    case .ok(let response):
      return try PracticeJSON.recode(try response.body.json)
    case .unauthorized:
      throw APIError.unauthorized
    default:
      throw APIError.unavailable
    }
  }

  func finishLanguageTest(goalID: String, attemptID: String?, token: String) async throws
    -> LevelTestFinish
  {
    let output = try await clients.perform(token: token) { client in
      try await client.finishLanguageLevelTest(
        path: .init(goalId: goalID), body: attemptID.map { .json(.init(attemptId: $0)) })
    }

    switch output {
    case .ok(let response):
      let finish = try response.body.json
      return LevelTestFinish(
        result: try finish.result.map { try PracticeJSON.recode($0) },
        onboardingMissions: finish.onboardingMissions.flatMap { OnboardingMissions($0.value1) })
    case .unauthorized:
      throw APIError.unauthorized
    default:
      throw APIError.unavailable
    }
  }
}
