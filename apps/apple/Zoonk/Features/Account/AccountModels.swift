import Foundation

struct CurrentAccount: Decodable, Equatable {
  var account: AccountAccess
  let user: AccountUser

  var needsProfileSetup: Bool {
    user.name.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty || user.username == nil
  }
}

struct AccountAccess: Decodable, Equatable {
  let deletion: AccountDeletionRequirements
  var subscription: AccountSubscription?
}

struct AccountDeletionRequirements: Decodable, Equatable {
  let hasAppleAccount: Bool
}

struct AccountSubscription: Decodable, Equatable, Hashable {
  let plan: String
  let provider: String
  let status: String?
  /// When a subscription set to end ends: the date it was set to end, or the end of its paid period
  /// once its renewal is stopped.
  var endsAt: Date? = nil
  var periodEnd: Date? = nil
}

/// Plus bought on the website, which can sit beside a newer store purchase.
struct WebPlus: Decodable, Equatable {
  enum State: String, Decodable {
    case renewing
    case ending
    /// The renewal payment failed, so canceling ends Plus right away and stops the retries.
    case unpaid
  }

  let state: State
  /// When renewing Plus would end if canceled, or when ending Plus ends; nil when unpaid.
  let periodEnd: Date?
}

struct AppleSubscriptionSynchronization: Equatable {
  let account: CurrentAccount
  let isActive: Bool
}

struct AccountUser: Decodable, Equatable {
  let email: String
  let id: String
  let image: String?
  let name: String
  let username: String?

  var preferredName: String {
    let trimmedName = name.trimmingCharacters(in: .whitespacesAndNewlines)
    return trimmedName.isEmpty ? email : trimmedName
  }
}

struct AppleSignInCredentials {
  let authorizationCode: String
  let email: String?
  let firstName: String?
  let identityToken: String
  let lastName: String?
  let nonce: String
}

struct AccountDeletionResponse: Decodable, Equatable {
  let appleAuthorizationRevoked: Bool?
}

struct EmailReauthenticationCredentials: Encodable {
  let email: String
  let otp: String
}

enum AccountDeletionResult: Equatable {
  case deleted
  case deletedWithManualAppleRevocation
  case emailReauthenticationRequired
  case failed
  case signedOut
}

enum AccountSessionState: Equatable {
  case restoring
  /// `sessionEnded` when the server refused the session, rather than the learner signing out or
  /// deleting their account: their plan is still there for them to log back in to.
  case signedOut(sessionEnded: Bool)
  case signedIn(CurrentAccount)
  case unavailable

  var isSignedOut: Bool {
    if case .signedOut = self { true } else { false }
  }

  var account: CurrentAccount? {
    if case .signedIn(let account) = self { account } else { nil }
  }
}

/// How a profile save ended.
enum ProfileSave: Equatable {
  case saved
  /// Not saved, with nothing to say: the learner signed out, or the account changed meanwhile.
  case dropped
  case failed(AccountFailure)

  var failure: AccountFailure? {
    if case .failed(let failure) = self { failure } else { nil }
  }
}

enum AccountFailure: Equatable {
  case emailCodeDelivery
  case accountDeletion
  case accountMismatch
  case disposableEmail
  case invalidCode
  case invalidEmail
  case network
  case rateLimited
  case signIn
  case usernameTaken
  case validation

  /// What a learner was shown when the failure is on our side, not what they gave or an offline device.
  var shown: ShownFailure? {
    switch self {
    case .signIn:
      .signIn
    case .emailCodeDelivery, .accountDeletion:
      .change
    case .accountMismatch, .disposableEmail, .invalidCode, .invalidEmail, .network, .rateLimited,
      .usernameTaken, .validation:
      nil
    }
  }
}
