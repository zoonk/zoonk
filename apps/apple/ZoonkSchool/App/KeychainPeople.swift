import Foundation
import Security

/// `PeopleHere` where the system keeps secrets, on this device alone: no backup or other device of
/// theirs gets a child's session.
struct KeychainPeople: PeopleHereStoring {
  /// The Keychain outlives a deleted app, and a class's tablet that got the app again would open as
  /// the last child who used it. This goes with the app.
  private static let installed = "keeps-people"

  private let item: [String: Any] = [
    kSecClass as String: kSecClassGenericPassword,
    kSecAttrService as String: "com.zoonk.schools.people",
    kSecAttrAccount as String: "people",
  ]

  func read() throws -> PeopleHere? {
    guard UserDefaults.standard.bool(forKey: Self.installed) else {
      SecItemDelete(item as CFDictionary)
      UserDefaults.standard.set(true, forKey: Self.installed)
      return nil
    }

    var found: CFTypeRef?
    let query = item.merging([
      kSecMatchLimit as String: kSecMatchLimitOne, kSecReturnData as String: true,
    ]) { $1 }
    let status = SecItemCopyMatching(query as CFDictionary, &found)
    if status == errSecItemNotFound { return nil }
    guard status == errSecSuccess, let data = found as? Data else { throw KeychainError(status) }
    return try JSONDecoder().decode(PeopleHere.self, from: data)
  }

  func clear() throws {
    let status = SecItemDelete(item as CFDictionary)
    guard status == errSecSuccess || status == errSecItemNotFound else {
      throw KeychainError(status)
    }
  }

  func write(_ here: PeopleHere) throws {
    let value = [kSecValueData as String: try JSONEncoder().encode(here)]
    var status = SecItemUpdate(item as CFDictionary, value as CFDictionary)

    if status == errSecItemNotFound {
      let new = item.merging(value) { $1 }.merging([
        kSecAttrAccessible as String: kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
      ]) { $1 }
      status = SecItemAdd(new as CFDictionary, nil)
    }

    guard status == errSecSuccess else { throw KeychainError(status) }
  }
}

private struct KeychainError: Error {
  let status: OSStatus

  init(_ status: OSStatus) {
    self.status = status
  }
}
