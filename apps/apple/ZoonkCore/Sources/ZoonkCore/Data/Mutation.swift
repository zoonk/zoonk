import Foundation

public enum MutationResult<Value: Sendable>: Sendable {
  case done(Value)
  /// Say so and undo what the write showed.
  case failed(APIError)
  /// The session changed or the write was cancelled meanwhile: show nothing of it, since another
  /// learner's data may be on screen.
  case obsolete

  public func map<Other: Sendable>(_ transform: (Value) -> Other) -> MutationResult<Other> {
    switch self {
    case .done(let value): .done(transform(value))
    case .failed(let error): .failed(error)
    case .obsolete: .obsolete
    }
  }
}

extension SessionCache {
  /// Signs the session out on `unauthorized` and invalidates `domains` once the write succeeds. A
  /// write whose session changed or whose task was cancelled comes back `.obsolete`. A sent write
  /// cancelled in the same session still invalidates `domains`: the server may have made it, as a
  /// closed screen's start or save does.
  /// `wrote` tells an answer that changed nothing, such as a refusal returned as a value, from one
  /// that wrote: only the second invalidates.
  public func mutate<Value: Sendable>(
    invalidating domains: Set<DataDomain> = [],
    wrote: (Value) -> Bool = { _ in true },
    _ write: (AuthenticatedSession) async throws -> Value
  ) async -> MutationResult<Value> {
    guard !Task.isCancelled, let identity = session.authenticatedSession else {
      return .obsolete
    }

    do {
      let value = try await write(identity)

      guard !Task.isCancelled, session.authenticatedSession == identity else {
        invalidateIfStill(identity, domains)
        return .obsolete
      }

      if wrote(value) {
        invalidate(domains)
      }

      return .done(value)
    } catch {
      let error = apiError(from: error)

      guard !Task.isCancelled else {
        invalidateIfStill(identity, domains)
        return .obsolete
      }

      if error as? APIError == .unauthorized {
        await session.expire(identity)
      }

      guard session.authenticatedSession == identity, let failure = error as? APIError,
        failure != .unauthorized
      else {
        return .obsolete
      }

      return .failed(failure)
    }
  }

  private func invalidateIfStill(_ identity: AuthenticatedSession, _ domains: Set<DataDomain>) {
    if session.authenticatedSession == identity {
      invalidate(domains)
    }
  }
}
