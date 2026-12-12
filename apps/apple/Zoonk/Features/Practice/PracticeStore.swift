import Foundation
import Observation

@MainActor
@Observable
final class PracticeStore {
  let api: PracticeAPI
  private let cache: AppCache
  private var mistakeLists: [String: Resource<Components.Schemas.MistakeList>] = [:]
  private var patterns: [String: Resource<NoticedPattern>] = [:]
  @ObservationIgnored private let saves: LearnerSaves

  init(api: PracticeAPI, cache: AppCache) {
    self.api = api
    self.cache = cache
    saves = LearnerSaves(cache: cache)
  }

  func mistakes(goalId: String?, fixed: Bool) -> Resource<Components.Schemas.MistakeList> {
    let key = "\(goalId ?? "-"):\(fixed)"

    if let list = mistakeLists[key] {
      return list
    }

    let api = api
    let list: Resource<Components.Schemas.MistakeList> = cache.resource(
      audience: .signedIn, domains: [.learnerModel, .learningProfile]
    ) { session in
      guard let session else { return nil }
      return try await api.mistakes(
        token: session.bearerToken, goalId: goalId, fixed: fixed, cursor: nil)
    }

    mistakeLists[key] = list
    return list
  }

  func openLesson(mistakeId: String) async -> MutationResult<String> {
    await cache.mutate(invalidating: [.learnerModel]) { [api] session in
      try await api.openMistakeLesson(token: session.bearerToken, mistakeId: mistakeId)
    }
  }

  func pattern(goalId: String) -> Resource<NoticedPattern> {
    if let pattern = patterns[goalId] {
      return pattern
    }

    let api = api
    let pattern: Resource<NoticedPattern> = cache.resource(
      audience: .signedIn, domains: [.learnerModel, .learningProfile]
    ) { session in
      guard let session else { return nil }
      return try await api.notebookPattern(token: session.bearerToken, goalId: goalId)
    }

    patterns[goalId] = pattern
    return pattern
  }

  /// An opening belongs to its visit. Time away in a lesson or a ceremony never restarts a run.
  func opening<Value: Equatable & Sendable>(
    domains: Set<DataDomain> = [],
    _ read: @escaping @MainActor (PracticeAPI, String) async throws -> Value
  ) -> Resource<Value> {
    cache.resource(audience: .signedIn, domains: domains, maxAge: .seconds(Int64.max)) {
      [api] session in
      guard let session else { return nil }
      return try await read(api, session.bearerToken)
    }
  }

  /// For a practice write made elsewhere, such as a challenge call's start.
  func changed(_ change: PracticeChange) {
    cache.invalidate(change.domains)
  }

  func waitForMistakeAnswer(after disputes: [SpokenTakeDispute]) async -> Bool {
    guard let identity = cache.session.authenticatedSession else { return false }
    await disputes.settlePendingDisputes()
    return !Task.isCancelled && cache.session.authenticatedSession == identity
  }

  /// Returns `.obsolete` (never publish, navigate or start the next write) when the learner or the
  /// screen is gone. Refusals the screens name (`PracticeAPIError`) come back as values. Only starts opt out
  /// of `LearnerSaves`, so a practice answer or finish still saves after Back.
  func write<Value: Sendable>(
    _ change: PracticeChange, onPurpose: Bool = true,
    _ operation: @escaping (AuthenticatedSession) async throws -> Value
  ) async -> PracticeWrite<Value> {
    let save: @MainActor () async -> MutationResult<Result<Value, PracticeAPIError>> = {
      await self.cache.mutate(invalidating: change.domains) { identity in
        do {
          return Result<Value, PracticeAPIError>.success(try await operation(identity))
        } catch let refusal as PracticeAPIError {
          return .failure(refusal)
        }
      }
    }
    let result = onPurpose ? await saves.save(save) : await save()

    switch result {
    case .done(.success(let value)): return .done(value)
    case .done(.failure(let refusal)): return .refused(refusal)
    case .failed(let error): return .failed(error)
    case .obsolete: return .obsolete
    }
  }

}

enum PracticeWrite<Value: Sendable>: Sendable {
  case done(Value)
  case failed(APIError)
  /// Show nothing, navigate nowhere.
  case obsolete
  case refused(PracticeAPIError)
}

extension PracticeChange {
  /// Mirrors what core revalidates for each practice write, and the day a pattern's practice
  /// completes a block of.
  var domains: Set<DataDomain> {
    switch self {
    case .answered: [.learnerModel, .userProgress, .userSession]
    case .patternDone: [.learnerModel, .userProgress, .userSession]
    case .finished: [.goals, .learnerModel, .userProgress, .userSession]
    case .planChanged: [.goals, .learnerModel, .userSession]
    }
  }
}
