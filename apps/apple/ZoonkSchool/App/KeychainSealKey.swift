import CryptoKit
import Foundation
import Security

extension SealedFolder {
  /// What the app keeps of whoever uses it.
  static let live = SealedFolder(
    folder: .applicationSupportDirectory.appending(path: "Kept", directoryHint: .isDirectory),
    keys: KeychainSealKey())
}

/// Opened from the first unlock on, so what waits is sent with the screen locked, and on this device
/// alone.
struct KeychainSealKey: SealKeyStoring {
  private var item: [String: Any] {
    [
      kSecClass as String: kSecClassGenericPassword,
      kSecAttrService as String: "com.zoonk.schools.kept",
      kSecAttrAccount as String: "key",
    ]
  }

  func open() throws -> SymmetricKey {
    var found: CFTypeRef?
    let query = item.merging([
      kSecMatchLimit as String: kSecMatchLimitOne, kSecReturnData as String: true,
    ]) { $1 }
    let status = SecItemCopyMatching(query as CFDictionary, &found)
    if status == errSecSuccess, let data = found as? Data { return SymmetricKey(data: data) }
    guard status == errSecItemNotFound else { throw KeychainError(status) }
    return try make()
  }

  private func make() throws -> SymmetricKey {
    let key = SymmetricKey(size: .bits256)
    let new = item.merging([
      kSecValueData as String: key.withUnsafeBytes { Data($0) },
      kSecAttrAccessible as String: kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly,
    ]) { $1 }
    let status = SecItemAdd(new as CFDictionary, nil)
    guard status == errSecSuccess else { throw KeychainError(status) }
    return key
  }
}
