import ZoonkCore

extension SessionCache where Session == SchoolSessions {
  /// `change` for something that goes on by what's thrown, such as a reading or a test: a refusal, no
  /// signal, or `CancellationError` once it's nobody's here.
  public func changed<Value: Sendable>(
    invalidating domains: Set<DataDomain> = [],
    _ write: (AuthenticatedSession) async throws -> Value
  ) async throws -> Value {
    switch await change(invalidating: domains, write) {
    case .done(.done(let value)): return value
    case .done(.refused(let refusal)): throw refusal
    case .done(.held): throw HeldForOffice()
    case .failed(let error): throw error
    case .obsolete: throw CancellationError()
    }
  }
}
