import Foundation

public struct Passkey: Equatable, Identifiable, Sendable {
  public let id: String
  /// Nil for one nobody named yet.
  public let name: String?
  public let createdAt: Date?

  public init(id: String, name: String?, createdAt: Date?) {
    self.id = id
    self.name = name
    self.createdAt = createdAt
  }
}

/// What the device's prompt needs, and the token that names its single-use challenge.
public struct PasskeyAttempt: Equatable, Sendable {
  public let attemptToken: String
  public let requestJson: String

  public init(attemptToken: String, requestJson: String) {
    self.attemptToken = attemptToken
    self.requestJson = requestJson
  }
}

public enum PasskeyChange: Equatable, Sendable {
  case add
  case delete(id: String)
}

/// What shows that a change comes from the account's owner.
public enum PasskeyProof: Equatable, Sendable {
  case emailCode(String)
  case passkey(responseJson: String)
}

/// How the person can prove it's them.
public struct PasskeyConfirmation: Equatable, Sendable {
  public let emailCodeWorks: Bool
  /// For one of their passkeys to sign; nil when they have none.
  public let requestJson: String?

  public init(emailCodeWorks: Bool, requestJson: String?) {
    self.emailCodeWorks = emailCodeWorks
    self.requestJson = requestJson
  }
}

public enum PasskeyAnswer: Equatable, Sendable {
  case attempt(PasskeyAttempt)
  case deleted
  case proofNeeded(PasskeyConfirmation)
  case codeRefused(AccountFailure)
  /// The proof was spent or came too long ago.
  case unproved
}

public enum PasskeySaving: Equatable, Sendable {
  case saved(Passkey)
  case unproved
}

public enum PasskeyChangeEnd: Equatable, Sendable {
  case done
  /// Nothing to say: they closed the prompt for a new passkey, or the session changed.
  case dropped
  /// They have no passkey to confirm it with, so only an emailed code does.
  case codeNeeded
  /// None of their passkeys confirmed it, and an emailed code would.
  case unconfirmed
  case failed(AccountFailure)
}
