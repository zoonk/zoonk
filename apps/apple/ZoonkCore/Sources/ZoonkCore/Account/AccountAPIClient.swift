import Foundation

public enum AccountAPIError: Error, Equatable, Sendable {
  case accountDisabled
  case accountMismatch
  case appleCredentialMismatch
  case disposableEmail
  case expiredCode
  case invalidCode
  case lockedCode
  case invalidEmail
  case invalidAppStorePurchase
  case invalidResponse
  case network
  case rateLimited
  case reauthenticationRequired
  case unauthorized
  case usernameTaken
  case validation
}

public protocol AccountAPIClient {
  func deleteAccount(
    token: String,
    appleCredentials: AppleSignInCredentials?,
    emailCredentials: EmailReauthenticationCredentials?
  ) async throws -> AccountDeletionResponse
  func getCurrentAccount(token: String) async throws -> CurrentAccount
  func sendEmailCode(email: String) async throws
  /// The server moves `guestToken`'s plan and progress to the account.
  func signInWithApple(_ credentials: AppleSignInCredentials, guestToken: String?) async throws
    -> String
  func signInWithEmailCode(email: String, code: String, guestToken: String?) async throws -> String
  func signInAsGuest() async throws -> String
  func signInWithGoogle(idToken: String, guestToken: String?) async throws -> String
  func signOut(token: String) async throws
  func synchronizeAppleSubscription(
    token: String,
    signedTransaction: String
  ) async throws -> AppleSubscriptionSynchronization
  /// A nil name or username keeps the saved one.
  func updateProfile(token: String, name: String?, username: String?) async throws -> CurrentAccount
  /// The account's username, or an available one made from its email; nil when none is free.
  func getUsernameSuggestion(token: String) async throws -> String?
  /// Advisory: saving the profile can still find it taken.
  func isUsernameAvailable(_ username: String) async throws -> Bool
}

extension AccountAPIClient {
  public func deleteAccount(token: String) async throws -> AccountDeletionResponse {
    try await deleteAccount(token: token, appleCredentials: nil, emailCredentials: nil)
  }

  public func deleteAccount(
    token: String,
    appleCredentials: AppleSignInCredentials
  ) async throws -> AccountDeletionResponse {
    try await deleteAccount(
      token: token,
      appleCredentials: appleCredentials,
      emailCredentials: nil)
  }

  public func deleteAccount(
    token: String,
    emailCredentials: EmailReauthenticationCredentials
  ) async throws -> AccountDeletionResponse {
    try await deleteAccount(
      token: token,
      appleCredentials: nil,
      emailCredentials: emailCredentials)
  }
}
