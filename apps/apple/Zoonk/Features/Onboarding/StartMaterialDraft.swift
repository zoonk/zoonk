import Observation

/// The revision belongs to one window's visit. A write from another window or device never
/// silently advances it under this edit.
@MainActor
@Observable
final class StartMaterialDraft {
  let read: Resource<StartMaterial>
  private(set) var failed = false
  var isCurrent: Bool { owner != nil && cache.session.authenticatedSession == owner }

  private let owner: AuthenticatedSession?
  private let cache: AppCache
  private let api: OnboardingAPI
  private let saves: QueuedSaves<StartMaterial>

  init(cache: AppCache, api: OnboardingAPI) {
    self.api = api
    self.cache = cache
    owner = cache.session.authenticatedSession
    let read: Resource<StartMaterial> = cache.resource(audience: .signedIn) { session in
      guard let session else { return nil }
      return try await api.startMaterial(token: session.bearerToken)
    }
    self.read = read
    saves = QueuedSaves(read, cache: cache)
  }

  @discardableResult
  func save(_ sourceIDs: [String]) -> Task<Void, Never> {
    Task {
      guard let owner, cache.session.authenticatedSession == owner else { return }
      let result = await saves.save({ $0 }, invalidating: []) { [api, read] session in
        guard let current = read.value else { throw APIError.unavailable }
        return try await api.saveStartMaterial(
          sourceIDs: sourceIDs, revision: current.revision, token: session.bearerToken)
      } confirm: { _, saved in
        saved
      }

      guard cache.session.authenticatedSession == owner else { return }
      switch result {
      case .done: failed = false
      case .failed, nil: failed = true
      case .obsolete: break
      }
    }
  }
}
