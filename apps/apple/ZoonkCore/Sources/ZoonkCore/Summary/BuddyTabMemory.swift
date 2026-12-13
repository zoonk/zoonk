import Foundation

public struct BuddyTabMemory {
  private let defaults: UserDefaults
  private let key = "buddyTab.lastOwner"

  public init(defaults: UserDefaults) {
    self.defaults = defaults
  }

  private var owner: [String: String]? {
    defaults.dictionary(forKey: key) as? [String: String]
  }

  public var lastName: String? { owner?["name"] }

  public func name(for accountID: String) -> String? {
    let owner = owner
    return owner?["account"] == accountID ? owner?["name"] : nil
  }

  public func remember(_ name: String, accountID: String) {
    defaults.set(["account": accountID, "name": name], forKey: key)
  }

  public func keepOnly(_ accountID: String) {
    if let ownerID = owner?["account"], ownerID != accountID {
      clear()
    }
  }

  public func clear() {
    defaults.removeObject(forKey: key)
  }
}
