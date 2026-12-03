import Foundation

struct BuddyTabMemory {
  private let defaults: UserDefaults
  private let key = "buddyTab.lastOwner"

  init(defaults: UserDefaults) {
    self.defaults = defaults
    if let owner = defaults.dictionary(forKey: key), owner["name"] == nil {
      clear()
      for oldKey in defaults.dictionaryRepresentation().keys
      where oldKey.hasPrefix("buddyTab.name.") {
        defaults.removeObject(forKey: oldKey)
      }
    }
  }

  private var owner: [String: String]? {
    defaults.dictionary(forKey: key) as? [String: String]
  }

  var lastName: String? { owner?["name"] }

  func name(for accountID: String) -> String? {
    let owner = owner
    return owner?["account"] == accountID ? owner?["name"] : nil
  }

  func remember(_ name: String, accountID: String) {
    defaults.set(["account": accountID, "name": name], forKey: key)
  }

  func keepOnly(_ accountID: String) {
    if let ownerID = owner?["account"], ownerID != accountID {
      clear()
    }
  }

  func clear() {
    defaults.removeObject(forKey: key)
  }
}
