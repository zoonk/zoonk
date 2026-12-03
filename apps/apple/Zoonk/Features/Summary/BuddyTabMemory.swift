import CryptoKit
import Foundation

struct BuddyTabMemory {
  private let defaults: UserDefaults
  private let launchFingerprint: String?
  private let lastOwnerKey = "buddyTab.lastOwner"

  init(defaults: UserDefaults, launchSession: AuthenticatedSession?) {
    self.defaults = defaults
    launchFingerprint = launchSession.map(Self.fingerprint)
  }

  func name(accountID: String?, session: AuthenticatedSession?, isRestoring: Bool) -> String? {
    if let accountID {
      return defaults.string(forKey: nameKey(accountID))
    }

    guard let credential = session.map(Self.fingerprint) ?? (isRestoring ? launchFingerprint : nil),
      let owner = defaults.dictionary(forKey: lastOwnerKey) as? [String: String],
      owner["credential"] == credential, let userID = owner["account"]
    else {
      return nil
    }

    return defaults.string(forKey: nameKey(userID))
  }

  func remember(_ name: String, accountID: String, session: AuthenticatedSession) {
    defaults.set(name, forKey: nameKey(accountID))
    defaults.set(
      ["credential": Self.fingerprint(session), "account": accountID], forKey: lastOwnerKey)
  }

  private func nameKey(_ accountID: String) -> String { "buddyTab.name.\(accountID)" }

  private static func fingerprint(_ session: AuthenticatedSession) -> String {
    Data(SHA256.hash(data: Data(session.bearerToken.utf8))).base64EncodedString()
  }
}
