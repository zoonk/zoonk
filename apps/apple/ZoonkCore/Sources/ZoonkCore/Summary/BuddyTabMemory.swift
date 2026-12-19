import CryptoKit
import Foundation

/// What the buddy's tab drew last: its name and the look its face is drawn from, by their raw values.
public struct RememberedBuddyTab: Equatable, Sendable {
  public let name: String
  public let kind: String
  public let glasses: String
  public let belt: String
  public let energy: Double?

  public init(name: String, kind: String, glasses: String, belt: String, energy: Double?) {
    self.name = name
    self.kind = kind
    self.glasses = glasses
    self.belt = belt
    self.energy = energy
  }
}

public struct BuddyTabMemory {
  private let defaults: UserDefaults
  private let key = "buddyTab.lastOwner"

  public init(defaults: UserDefaults) {
    self.defaults = defaults
  }

  private var owner: [String: String]? {
    defaults.dictionary(forKey: key) as? [String: String]
  }

  public var last: RememberedBuddyTab? {
    guard let owner, let name = owner["name"], let kind = owner["kind"],
      let glasses = owner["glasses"], let belt = owner["belt"]
    else {
      return nil
    }

    return RememberedBuddyTab(
      name: name, kind: kind, glasses: glasses, belt: belt,
      energy: owner["energy"].flatMap(Double.init))
  }

  public func tab(for accountID: String) -> RememberedBuddyTab? {
    owner?["account"] == accountID ? last : nil
  }

  /// Before the session is checked, only a credential saved with this tab names its learner: one
  /// iCloud synchronized from another account's sign-in doesn't.
  public func tab(forSessionToken token: String) -> RememberedBuddyTab? {
    owner?["session"] == Self.fingerprint(token) ? last : nil
  }

  public func remember(_ tab: RememberedBuddyTab, accountID: String, sessionToken: String) {
    var owner = [
      "account": accountID, "session": Self.fingerprint(sessionToken), "name": tab.name,
      "kind": tab.kind, "glasses": tab.glasses, "belt": tab.belt,
    ]
    owner["energy"] = tab.energy.map { String($0) }
    defaults.set(owner, forKey: key)
  }

  public func keepOnly(_ accountID: String) {
    if let ownerID = owner?["account"], ownerID != accountID {
      clear()
    }
  }

  public func clear() {
    defaults.removeObject(forKey: key)
  }

  private static func fingerprint(_ token: String) -> String {
    SHA256.hash(data: Data(token.utf8)).map { String(format: "%02x", $0) }.joined()
  }
}
