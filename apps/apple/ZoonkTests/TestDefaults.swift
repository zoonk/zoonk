import Foundation
import XCTest

extension XCTestCase {
  /// Settings only this test sees. A store with a name, `.standard` included, is a file in the
  /// user's Preferences on the Mac that every checkout's test run shares, so it would let another
  /// run's saved answers into this test; one with a path in the temporary folder is this test's.
  func ownDefaults() -> UserDefaults {
    let path = FileManager.default.temporaryDirectory
      .appending(path: "zoonk-test-\(UUID().uuidString)").path
    addTeardownBlock { try? FileManager.default.removeItem(atPath: path + ".plist") }
    return UserDefaults(suiteName: path)!
  }
}
