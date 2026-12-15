import Foundation

public enum GoogleAuthenticationError: Error, Sendable {
  case canceled
  case invalidToken
  case unavailable
}

@MainActor
public protocol GoogleAuthenticating {
  var isAvailable: Bool { get }

  func handle(_ url: URL)
  func signOut()
}
