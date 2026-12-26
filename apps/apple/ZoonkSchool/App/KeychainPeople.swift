import Foundation
import Security

/// `PeopleHere` where the system keeps secrets, on this device alone: no backup or other device of
/// theirs gets a child's session.
struct KeychainPeople: PeopleHereStoring {
  /// The Keychain outlives a deleted app, and a class's tablet that got the app again would open as
  /// the last child who used it. This file goes with the app. Whether it's there can be told before the
  /// device's first unlock too, when `UserDefaults` says no to everything.
  private static let mark = URL.applicationSupportDirectory.appending(
    path: "keeps-people", directoryHint: .notDirectory)

  private let item: [String: Any] = [
    kSecClass as String: kSecClassGenericPassword,
    kSecAttrService as String: "com.zoonk.schools.people",
    kSecAttrAccount as String: "people",
  ]

  func read() throws -> PeopleHere? {
    guard try isMarked() else {
      try clear()
      return nil
    }

    var found: CFTypeRef?
    let query = item.merging([
      kSecMatchLimit as String: kSecMatchLimitOne, kSecReturnData as String: true,
    ]) { $1 }
    let status = SecItemCopyMatching(query as CFDictionary, &found)
    guard status == errSecSuccess, let data = found as? Data else { throw KeychainError(status) }
    return try JSONDecoder().decode(PeopleHere.self, from: data)
  }

  func clear() throws {
    let status = SecItemDelete(item as CFDictionary)
    guard status == errSecSuccess || status == errSecItemNotFound else {
      throw KeychainError(status)
    }

    if try isMarked() { try FileManager.default.removeItem(at: Self.mark) }
  }

  func write(_ here: PeopleHere) throws {
    // First, or whoever is kept is taken for somebody of an app that was deleted.
    if try !isMarked() {
      try FileManager.default.createDirectory(
        at: .applicationSupportDirectory, withIntermediateDirectories: true)
      try Data().write(to: Self.mark, options: .noFileProtection)
    }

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

  /// Throws where that can't be told.
  private func isMarked() throws -> Bool {
    do {
      return try Self.mark.checkResourceIsReachable()
    } catch CocoaError.fileReadNoSuchFile {
      return false
    }
  }
}

struct KeychainError: Error {
  let status: OSStatus

  init(_ status: OSStatus) {
    self.status = status
  }
}
