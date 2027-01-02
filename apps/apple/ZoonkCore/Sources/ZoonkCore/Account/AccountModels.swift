import Foundation

public struct CurrentAccount: Decodable, Equatable, Sendable {
  public var account: AccountAccess
  public var user: AccountUser

  public init(account: AccountAccess, user: AccountUser) {
    self.account = account
    self.user = user
  }

  public var needsProfileSetup: Bool {
    user.name.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty || user.username == nil
  }
}

public struct AccountAccess: Decodable, Equatable, Sendable {
  public let deletion: AccountDeletionRequirements
  public var subscription: AccountSubscription?

  public init(deletion: AccountDeletionRequirements, subscription: AccountSubscription?) {
    self.deletion = deletion
    self.subscription = subscription
  }
}

public struct AccountDeletionRequirements: Decodable, Equatable, Sendable {
  public let hasAppleAccount: Bool

  public init(hasAppleAccount: Bool) {
    self.hasAppleAccount = hasAppleAccount
  }
}

public struct AccountSubscription: Decodable, Equatable, Hashable, Sendable {
  public let plan: String
  public let provider: String
  public let status: String?
  /// When a subscription set to end ends: the date it was set to end, or the end of its paid period
  /// once its renewal is stopped.
  public var endsAt: Date? = nil
  public var periodEnd: Date? = nil

  public init(
    plan: String, provider: String, status: String?, endsAt: Date? = nil, periodEnd: Date? = nil
  ) {
    self.plan = plan
    self.provider = provider
    self.status = status
    self.endsAt = endsAt
    self.periodEnd = periodEnd
  }
}

/// Plus bought on the website, which can sit beside a newer store purchase.
public struct WebPlus: Decodable, Equatable, Sendable {
  public enum State: String, Decodable, Sendable {
    case renewing
    case ending
    /// The renewal payment failed, so canceling ends Plus right away and stops the retries.
    case unpaid
  }

  public let state: State
  /// When renewing Plus would end if canceled, or when ending Plus ends; nil when unpaid.
  public let periodEnd: Date?

  public init(state: State, periodEnd: Date?) {
    self.state = state
    self.periodEnd = periodEnd
  }
}

public struct AppleSubscriptionSynchronization: Equatable, Sendable {
  public let account: CurrentAccount
  public let isActive: Bool

  public init(account: CurrentAccount, isActive: Bool) {
    self.account = account
    self.isActive = isActive
  }
}

public struct AccountUser: Decodable, Equatable, Sendable {
  public let email: String
  public let id: String
  public var image: String?
  public let name: String
  public let username: String?

  public init(email: String, id: String, image: String?, name: String, username: String?) {
    self.email = email
    self.id = id
    self.image = image
    self.name = name
    self.username = username
  }

  public var preferredName: String {
    let trimmedName = name.trimmingCharacters(in: .whitespacesAndNewlines)
    return trimmedName.isEmpty ? email : trimmedName
  }
}

public struct AppleSignInCredentials: Sendable {
  public let authorizationCode: String
  public let email: String?
  public let firstName: String?
  public let identityToken: String
  public let lastName: String?
  public let nonce: String

  public init(
    authorizationCode: String, email: String?, firstName: String?, identityToken: String,
    lastName: String?, nonce: String
  ) {
    self.authorizationCode = authorizationCode
    self.email = email
    self.firstName = firstName
    self.identityToken = identityToken
    self.lastName = lastName
    self.nonce = nonce
  }
}

public struct AccountDeletionResponse: Decodable, Equatable, Sendable {
  public let appleAuthorizationRevoked: Bool?

  public init(appleAuthorizationRevoked: Bool?) {
    self.appleAuthorizationRevoked = appleAuthorizationRevoked
  }
}

public struct EmailReauthenticationCredentials: Encodable, Sendable {
  public let email: String
  public let otp: String

  public init(email: String, otp: String) {
    self.email = email
    self.otp = otp
  }
}

public enum AccountDeletionResult: Equatable, Sendable {
  case deleted
  case deletedWithManualAppleRevocation
  /// Not deleted, with nothing to say here: the session ended or changed meanwhile.
  case dropped
  case emailReauthenticationRequired
  case failed(AccountFailure)
  case signedOut
}

public enum EmailCodeDelivery: Equatable, Sendable {
  case sent
  /// Nothing to say here: the session ended or changed meanwhile.
  case dropped
  case failed(AccountFailure)

  public var failure: AccountFailure? {
    if case .failed(let failure) = self { failure } else { nil }
  }
}

public enum AccountSessionState: Equatable, Sendable {
  case restoring
  /// `sessionEnded` when the server refused the session, rather than the learner signing out or
  /// deleting their account: their plan is still there for them to log back in to.
  case signedOut(sessionEnded: Bool)
  case signedIn(CurrentAccount)
  case unavailable

  public var isSignedOut: Bool {
    if case .signedOut = self { true } else { false }
  }

  public var account: CurrentAccount? {
    if case .signedIn(let account) = self { account } else { nil }
  }
}

/// How a profile save ended.
public enum ProfileSave: Equatable, Sendable {
  case saved
  /// Not saved, with nothing to say: the learner signed out, or the account changed meanwhile.
  case dropped
  case failed(AccountFailure)

  public var failure: AccountFailure? {
    if case .failed(let failure) = self { failure } else { nil }
  }
}

public enum AccountFailure: Hashable, Sendable {
  /// Sign in with Apple needs an Apple Account on the device, which Apple's own prompt asks for.
  case appleAccountRequired
  case emailCodeDelivery
  case profileSave
  case accountDeletion
  case accountMismatch
  case disposableEmail
  case expiredCode
  /// Apple's sheet, Google's page and the passkey sheet don't open until the learner turns Guided Access off.
  case guidedAccess
  case invalidCode
  case lockedCode
  case invalidEmail
  case network
  /// The device already has a passkey for this account.
  case passkeyAlreadyAdded
  /// A passkey wasn't added or deleted.
  case passkeyChange
  /// The passkey they logged in with was deleted from its account.
  case passkeyDeleted
  /// None of the account's passkeys confirmed a change, and nothing else can.
  case passkeyUnconfirmed
  /// The device refused to ask for a passkey, whoever is logging in.
  case passkeyUnavailable
  case rateLimited
  case signIn
  case signOut
  case nameRefused
  case usernameTaken
  case validation
}
