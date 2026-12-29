import Foundation

public enum LoginMethod: String, Sendable {
  case apple
  case email
  case google
  case passkey
}

/// How this device last logged in, kept past logging out for the login screen to mark.
public struct LastLoginMemory {
  private let defaults: UserDefaults
  private let key = "login.lastMethod"

  public init(defaults: UserDefaults) {
    self.defaults = defaults
  }

  public var method: LoginMethod? {
    defaults.string(forKey: key).flatMap(LoginMethod.init)
  }

  /// Once that passkey was deleted: the mark would point back at the way in that just failed.
  public func forgetPasskey() {
    if method == .passkey {
      defaults.removeObject(forKey: key)
    }
  }

  public func remember(_ method: LoginMethod) {
    defaults.set(method.rawValue, forKey: key)
  }
}
