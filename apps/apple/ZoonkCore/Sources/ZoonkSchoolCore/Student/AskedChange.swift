import ZoonkCore

extension SessionCache where Session == SchoolSessions {
  /// `change` for something that goes on by what's thrown, such as a reading or a test: a refusal, no
  /// signal, or `CancellationError` once it's nobody's here.
  ///
  /// `owner` is whoever opened it. What they left on its way, such as a photo behind another, is never
  /// sent for the next child who takes the tablet.
  public func changed<Value: Sendable>(
    as owner: AuthenticatedSession?, invalidating domains: Set<DataDomain> = [],
    _ write: (AuthenticatedSession) async throws -> Value
  ) async throws -> Value {
    let result = await change(invalidating: domains) { session in
      guard session == owner else { throw CancellationError() }
      return try await write(session)
    }

    switch result {
    case .done(.done(let value)): return value
    case .done(.refused(let refusal)): throw refusal
    case .done(.held): throw HeldForOffice()
    case .failed(let error): throw error
    case .obsolete: throw CancellationError()
    }
  }
}
