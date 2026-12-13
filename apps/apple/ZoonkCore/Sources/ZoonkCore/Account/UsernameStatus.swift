import Foundation

public struct UsernameCheck: Equatable, Sendable {
  public let username: String
  public let status: UsernameStatus

  public init(username: String, status: UsernameStatus) {
    self.username = username
    self.status = status
  }
}

/// Main's `useUsernameAvailability`: a check that didn't answer leaves the field `idle`, so saving
/// decides.
public enum UsernameStatus: Equatable, Sendable {
  case available
  case checking
  case idle
  case invalid
  case taken

  public static let maxLength = 30

  private static let allowed = CharacterSet(charactersIn: "abcdefghijklmnopqrstuvwxyz0123456789_")

  public static func isWellFormed(_ username: String) -> Bool {
    (3...maxLength).contains(username.utf16.count)
      && username.unicodeScalars.allSatisfy { allowed.contains($0) }
  }

  public static func of(_ username: String, current: String, check: UsernameCheck?)
    -> UsernameStatus
  {
    if username.isEmpty || username == current {
      return .idle
    }

    if !isWellFormed(username) {
      return .invalid
    }

    guard let check, check.username == username else {
      return .checking
    }

    return check.status
  }

  public var canSave: Bool {
    self == .idle || self == .available
  }
}
