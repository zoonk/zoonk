import Observation

/// The session somebody got in to their school with.
@MainActor
@Observable
final class SchoolSessionStore: CacheSession {
  private(set) var authenticatedSession: AuthenticatedSession?

  init(token: String?) {
    authenticatedSession = token.map(AuthenticatedSession.init)
  }

  func expire(_ authenticatedSession: AuthenticatedSession) async {
    if self.authenticatedSession == authenticatedSession {
      self.authenticatedSession = nil
    }
  }

  func whenChanged(_ reread: @escaping @MainActor (Set<DataDomain>) -> Void) {}
}

typealias SchoolCache = SessionCache<SchoolSessionStore>
