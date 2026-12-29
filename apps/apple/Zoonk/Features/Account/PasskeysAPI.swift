import Foundation

struct PasskeysAPI: PasskeysAPIClient {
  let clients: APIClientFactory

  func getPasskeys(token: String) async throws -> [Passkey] {
    try await clients.perform(token: token) { client in
      switch try await client.listPasskeys(.init()) {
      case .ok(let response):
        return try response.body.json.passkeys.map(Passkey.init)
      case .unauthorized:
        throw APIError.unauthorized
      default:
        throw APIError.unavailable
      }
    }
  }

  func ask(_ change: PasskeyChange, proof: PasskeyProof?, token: String) async throws
    -> PasskeyAnswer
  {
    switch change {
    case .add: try await startAdding(proof: proof, token: token)
    case .delete(let id): try await delete(id: id, proof: proof, token: token)
    }
  }

  func savePasskey(_ responseJson: String, attemptToken: String, name: String, token: String)
    async throws -> PasskeySaving
  {
    try await clients.perform(token: token) { client in
      switch try await client.createPasskey(
        body: .json(.init(attemptToken: attemptToken, name: name, responseJson: responseJson)))
      {
      case .created(let response):
        return .saved(Passkey(try response.body.json))
      case .forbidden:
        return .unproved
      case .unauthorized:
        throw APIError.unauthorized
      default:
        throw APIError.unavailable
      }
    }
  }

  func renamePasskey(id: String, name: String, token: String) async throws -> Passkey {
    try await clients.perform(token: token) { client in
      switch try await client.updatePasskey(
        path: .init(passkeyId: id), body: .json(.init(name: name)))
      {
      case .ok(let response):
        return Passkey(try response.body.json)
      case .unauthorized:
        throw APIError.unauthorized
      default:
        throw APIError.unavailable
      }
    }
  }

  private func startAdding(proof: PasskeyProof?, token: String) async throws -> PasskeyAnswer {
    try await clients.perform(token: token) { client in
      let answer = try await client.createPasskeyAttempt(body: .json(.init(proof)))

      switch answer {
      case .ok(let response):
        let started = try response.body.json

        if let confirmation = started.confirmation?.value1 {
          return .proofNeeded(PasskeyConfirmation(confirmation))
        }

        guard let attempt = started.attempt?.value1 else {
          throw APIError.unavailable
        }

        return .attempt(PasskeyAttempt(attempt))
      case .unauthorized:
        throw APIError.unauthorized
      default:
        return try refusal(
          (try? answer.badRequest.body.json) ?? (try? answer.forbidden.body.json))
      }
    }
  }

  private func delete(id: String, proof: PasskeyProof?, token: String) async throws
    -> PasskeyAnswer
  {
    try await clients.perform(token: token) { client in
      let answer = try await client.deletePasskey(
        path: .init(passkeyId: id), body: .json(.init(proof)))

      switch answer {
      case .ok(let response):
        let ended = try response.body.json

        if let confirmation = ended.confirmation?.value1 {
          return .proofNeeded(PasskeyConfirmation(confirmation))
        }

        return .deleted(ended.deletedPasskey.map { DeletedPasskey($0.value1) })
      case .notFound:
        return .deleted(nil)
      case .unauthorized:
        throw APIError.unauthorized
      default:
        return try refusal(
          (try? answer.badRequest.body.json) ?? (try? answer.forbidden.body.json))
      }
    }
  }
}

@Sendable
private func refusal(_ payload: Components.Schemas._Error?) throws -> PasskeyAnswer {
  let code = payload?.error.code ?? ""

  if code == "PASSKEY_CONFIRMATION_REQUIRED" {
    return .unproved
  }

  switch EmailCodeRefusal(rawValue: code) {
  case .expired: return .codeRefused(.expiredCode)
  case .invalid: return .codeRefused(.invalidCode)
  case .locked: return .codeRefused(.lockedCode)
  case nil: throw APIError.unavailable
  }
}

extension Components.Schemas.PasskeyProof {
  fileprivate init(_ proof: PasskeyProof?) {
    switch proof {
    case .emailCode(let code): self.init(emailCode: code)
    case .passkey(let responseJson): self.init(passkeyResponseJson: responseJson)
    case nil: self.init()
    }
  }
}

extension Passkey {
  fileprivate init(_ passkey: Components.Schemas.Passkey) {
    self.init(id: passkey.id, name: passkey.name, createdAt: passkey.createdAt)
  }
}

extension DeletedPasskey {
  fileprivate init(_ passkey: Components.Schemas.DeletedPasskey) {
    self.init(credentialId: passkey.credentialId, rpId: passkey.rpId)
  }
}

extension PasskeyConfirmation {
  fileprivate init(_ confirmation: Components.Schemas.PasskeyConfirmation) {
    self.init(
      emailCodeWorks: confirmation.emailCodeWorks, requestJson: confirmation.requestJson)
  }
}
