import Observation

/// The revision belongs to one window's visit. A write from another window or device never
/// silently advances it under this edit.
@MainActor
@Observable
final class StartMaterialDraft {
  let read: Resource<StartMaterial>
  private(set) var failed = false
  /// Signing in again on another device brings the same learner a new session, and Start stays open.
  var isCurrent: Bool {
    guard let owner, let current = cache.session.authenticatedSession else { return false }
    return current == owner || (learnerID != nil && cache.session.account?.user.id == learnerID)
  }

  private let owner: AuthenticatedSession?
  private let learnerID: String?
  /// What this visit last read or saved. A new session drops the read, whose next one may hold
  /// another device's change.
  private var confirmed: StartMaterial?
  private let cache: AppCache
  private let api: OnboardingAPI
  private let saves: QueuedSaves<StartMaterial>

  init(cache: AppCache, api: OnboardingAPI, learnerID: String?) {
    self.api = api
    self.cache = cache
    owner = cache.session.authenticatedSession
    self.learnerID = cache.session.account?.user.id ?? learnerID
    let read: Resource<StartMaterial> = cache.resource(audience: .signedIn) { session in
      guard let session else { return nil }
      return try await api.startMaterial(token: session.bearerToken)
    }
    self.read = read
    saves = QueuedSaves(read, cache: cache)
  }

  func restored() -> StartMaterial? {
    confirmed = read.value
    return confirmed
  }

  @discardableResult
  func save(_ sourceIDs: [String]) -> Task<Void, Never> {
    Task {
      guard isCurrent else { return }
      let result = await saves.save({ $0 }, invalidating: []) { [self] session in
        guard let current = confirmed ?? read.value else { throw APIError.unavailable }
        let saved = try await api.saveStartMaterial(
          sourceIDs: sourceIDs, revision: current.revision, token: session.bearerToken)
        confirmed = saved
        return saved
      } confirm: { _, saved in
        saved
      }

      guard isCurrent else { return }
      switch result {
      case .done: failed = false
      case .failed, nil: failed = true
      case .obsolete: break
      }
    }
  }
}
