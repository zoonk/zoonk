import ZoonkCore

/// The cache a school's screens read and write through: whoever is signed in's, or the one of a
/// message somebody opened by its link.
@MainActor
public protocol SchoolCaching: AnyObject {
  func resource<Value: Equatable & Sendable>(
    audience: ResourceAudience, domains: Set<DataDomain>, maxAge: Duration,
    isEmpty: @escaping (Value) -> Bool, fetch: @escaping Resource<Value>.Fetch
  ) -> Resource<Value>

  func change<Value: Sendable>(
    invalidating domains: Set<DataDomain>,
    _ write: (AuthenticatedSession) async throws -> Value
  ) async -> MutationResult<SchoolAnswer<Value>>
}

extension SessionCache: SchoolCaching {}
