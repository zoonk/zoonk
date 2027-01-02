import Observation

public protocol PasskeysAPIClient: Sendable {
  func getPasskeys(token: String) async throws -> [Passkey]
  func ask(_ change: PasskeyChange, proof: PasskeyProof?, token: String) async throws
    -> PasskeyAnswer
  func savePasskey(_ responseJson: String, attemptToken: String, name: String, token: String)
    async throws -> PasskeySaving
  func renamePasskey(id: String, name: String, token: String) async throws -> Passkey
}

@MainActor
@Observable
public final class PasskeysStore {
  public let passkeys: Resource<[Passkey]>

  @ObservationIgnored private let api: any PasskeysAPIClient
  @ObservationIgnored private let cache: AppCache
  @ObservationIgnored private let saves: LearnerSaves

  public init(api: any PasskeysAPIClient, cache: AppCache) {
    self.api = api
    self.cache = cache
    saves = LearnerSaves(cache: cache)
    passkeys = cache.resource(audience: .signedIn, domains: [.passkeys]) { session in
      guard let session else {
        return nil
      }

      return try await api.getPasskeys(token: session.bearerToken)
    }
  }

  var session: SessionStore { cache.session }

  /// Whether a new account can be offered its first passkey with nothing more to prove. It saves
  /// nothing, so a caller that stops waiting ends it.
  public func mayOffer(with prompt: any PasskeyPrompting) async -> Bool {
    guard prompt.canCreate, let owner = session.authenticatedSession,
      case .attempt = try? await api.ask(.add, proof: nil, token: owner.bearerToken)
    else {
      return false
    }

    return true
  }

  public func make(_ change: PasskeyChange, with prompt: any PasskeyPrompting) async
    -> PasskeyChangeEnd
  {
    guard let owner = session.authenticatedSession else {
      return .dropped
    }

    return await finish(
      change, after: await ask(change, as: owner, with: prompt), as: owner, with: prompt)
  }

  /// False when it didn't save.
  public func rename(id: String, name: String) async -> Bool {
    guard let owner = session.authenticatedSession else {
      return false
    }

    let result = await send(as: owner) { [api] token in
      try await api.renamePasskey(id: id, name: name, token: token)
    } show: { [passkeys] renamed in
      passkeys.update { $0.map { $0.id == renamed.id ? renamed : $0 } }
    }

    if case .failed = result { return false }
    return true
  }

  func ask(
    _ change: PasskeyChange, proof: PasskeyProof? = nil, as owner: AuthenticatedSession,
    with prompt: any PasskeyPrompting
  ) async -> MutationResult<PasskeyAnswer> {
    await send(as: owner) { [api] token in
      try await api.ask(change, proof: proof, token: token)
    } show: { [passkeys] answer in
      if case .delete(let id) = change, case .deleted(let passkey) = answer {
        passkeys.update { $0.filter { $0.id != id } }

        if let passkey {
          prompt.forget(passkey)
        }
      }
    }
  }

  func finish(
    _ change: PasskeyChange, after answer: MutationResult<PasskeyAnswer>,
    as owner: AuthenticatedSession, with prompt: any PasskeyPrompting
  ) async -> PasskeyChangeEnd {
    switch answer {
    case .obsolete:
      return .dropped
    case .failed(let error):
      return .failed(AccountFailure(passkeyChange: error))
    case .done(.deleted):
      return .done
    case .done(.codeRefused(let failure)):
      return .failed(failure)
    case .done(.unproved):
      return .failed(.passkeyUnconfirmed)
    case .done(.attempt(let attempt)):
      return await create(attempt, as: owner, with: prompt)
    case .done(.proofNeeded(let confirmation)):
      return await confirm(change, confirmation, as: owner, with: prompt)
    }
  }

  private func confirm(
    _ change: PasskeyChange, _ confirmation: PasskeyConfirmation,
    as owner: AuthenticatedSession, with prompt: any PasskeyPrompting
  ) async -> PasskeyChangeEnd {
    guard let requestJson = confirmation.requestJson else {
      return .codeNeeded
    }

    let responseJson: String?

    do {
      responseJson = try await prompt.sign(requestJson: requestJson, onlyIfHere: false)
    } catch .guidedAccess {
      return .failed(.guidedAccess)
    } catch {
      responseJson = nil
    }

    guard session.authenticatedSession == owner else {
      return .dropped
    }

    if let responseJson {
      let answer = await ask(
        change, proof: .passkey(responseJson: responseJson), as: owner, with: prompt)

      guard case .done(.proofNeeded) = answer else {
        return await finish(change, after: answer, as: owner, with: prompt)
      }
    }

    return confirmation.emailCodeWorks ? .unconfirmed : .failed(.passkeyUnconfirmed)
  }

  private func create(
    _ attempt: PasskeyAttempt, as owner: AuthenticatedSession, with prompt: any PasskeyPrompting
  ) async -> PasskeyChangeEnd {
    let responseJson: String

    do {
      responseJson = try await prompt.create(requestJson: attempt.requestJson)
    } catch {
      switch error {
      case .alreadyAdded: return .failed(.passkeyAlreadyAdded)
      case .canceled: return .dropped
      case .failed: return .failed(.passkeyChange)
      case .guidedAccess: return .failed(.guidedAccess)
      }
    }

    let name = prompt.deviceName
    let result = await send(as: owner) { [api] token in
      try await api.savePasskey(
        responseJson, attemptToken: attempt.attemptToken, name: name, token: token)
    } show: { [passkeys] saving in
      if case .saved(let passkey) = saving {
        passkeys.update { $0 + [passkey] }
      }
    }

    switch result {
    case .done(.saved): return .done
    case .done(.unproved): return .failed(.passkeyUnconfirmed)
    case .failed(let error): return .failed(AccountFailure(passkeyChange: error))
    case .obsolete: return .dropped
    }
  }

  /// `owner` is who started the change: a prompt can stay open while the session changes.
  private func send<Value: Sendable>(
    as owner: AuthenticatedSession,
    _ write: @escaping @MainActor (_ token: String) async throws -> Value,
    show: @escaping @MainActor (Value) -> Void
  ) async -> MutationResult<Value> {
    guard session.authenticatedSession == owner else {
      return .obsolete
    }

    return await saves.save { [cache] in
      let result = await cache.mutate(invalidating: [.passkeys]) {
        try await write($0.bearerToken)
      }

      if case .done(let value) = result {
        show(value)
      }

      return result
    }
  }
}

extension AccountFailure {
  init(passkeyChange error: APIError) {
    self = error == .network ? .network : .passkeyChange
  }
}
