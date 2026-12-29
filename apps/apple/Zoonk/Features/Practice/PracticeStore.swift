import Foundation
import Observation

@MainActor
@Observable
final class PracticeStore {
  let api: PracticeAPI
  private let cache: AppCache
  @ObservationIgnored private var mistakeLists: [String: Resource<Components.Schemas.MistakeList>] =
    [:]
  @ObservationIgnored private let saves: LearnerSaves

  init(api: PracticeAPI, cache: AppCache) {
    self.api = api
    self.cache = cache
    saves = LearnerSaves(cache: cache)
  }

  @ObservationIgnored private var pages: [String: Resource<Components.Schemas.Practice>] = [:]

  func practice(goalID: String?) -> Resource<Components.Schemas.Practice> {
    pages.kept(goalID ?? "-") {
      cache.resource(
        audience: .signedIn,
        domains: [
          .goals, .learnerModel, .learningProfile, .userProgress,
          .userSession, .savedLessons, .ownMindMaps, .savedMindMaps,
        ]
      ) { [api] session in
        guard let session else { return nil }
        return try await api.practice(token: session.bearerToken, goalID: goalID)
      }
    }
  }

  func mistakes(goalId: String?, status: MistakeListStatus) -> Resource<
    Components.Schemas.MistakeList
  > {
    let key = "\(goalId ?? "-"):\(status.rawValue)"

    return mistakeLists.kept(key) {
      cache.resource(
        audience: .signedIn, domains: [.learnerModel, .learningProfile]
      ) { [api] session in
        guard let session else { return nil }
        return try await api.mistakes(
          token: session.bearerToken, goalId: goalId, status: status, cursor: nil)
      }
    }
  }

  func openLesson(mistakeId: String) async -> MutationResult<String> {
    await cache.mutate(invalidating: [.learnerModel]) { [api] session in
      try await api.openMistakeLesson(token: session.bearerToken, mistakeId: mistakeId)
    }
  }

  /// For a practice write made elsewhere, such as a challenge call's start.
  func changed(_ change: PracticeChange) {
    cache.invalidate(change.domains)
  }

  private struct Place {
    let owner: AuthenticatedSession
    let draft: PracticeDraft?
  }
  @ObservationIgnored private var pendingPlaces: [String: Place] = [:]
  @ObservationIgnored private var sendingPlaces: Set<String> = []

  func savePlace(_ draft: PracticeDraft?, mistakeId: String, run: MistakeRun) {
    guard let owner = cache.session.authenticatedSession else { return }
    let key = run.roundId + "/" + mistakeId
    pendingPlaces[key] = Place(owner: owner, draft: draft)
    guard sendingPlaces.insert(key).inserted else { return }
    Task {
      defer { sendingPlaces.remove(key) }
      while let place = pendingPlaces.removeValue(forKey: key) {
        guard cache.session.authenticatedSession == place.owner else { continue }
        _ = await write(.notebookChanged, onPurpose: true) { identity in
          guard place.owner == identity else { throw CancellationError() }
          try await self.api.updateMistakePlace(
            token: identity.bearerToken, mistakeId: mistakeId, run: run, draft: place.draft)
        }
      }
    }
  }

  func waitForMistakeAnswer(after disputes: [SpokenTakeDispute]) async -> Bool {
    guard let identity = cache.session.authenticatedSession else { return false }
    await disputes.settlePendingDisputes()
    return !Task.isCancelled && cache.session.authenticatedSession == identity
  }

  /// Returns `.obsolete` (never publish, navigate or start the next write) when the learner or the
  /// screen is gone. Refusals the screens name (`PracticeAPIError`) come back as values. A write
  /// the learner made on purpose (`onPurpose`), such as stopping, saves even when its screen goes
  /// away first (`LearnerSaves`).
  func write<Value: Sendable>(
    _ change: PracticeChange, onPurpose: Bool = false,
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
  /// Mirrors what core revalidates for each practice write.
  var domains: Set<DataDomain> {
    switch self {
    case .answered: [.learnerModel, .userProgress, .userSession]
    case .notebookChanged: [.learnerModel]
    case .finished: [.goals, .learnerModel, .userProgress, .userSession]
    }
  }
}
