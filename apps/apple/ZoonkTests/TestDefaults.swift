import Foundation

/// Settings only this test sees, kept in memory. A named store is a file every checkout's test run
/// on the Mac shares, and macOS sometimes forgets what a store at a path holds while another program
/// saves its own settings.
func ownDefaults() -> UserDefaults { MemoryDefaults() }

private final class MemoryDefaults: UserDefaults {
  private var values: [String: Any] = [:]

  override func object(forKey key: String) -> Any? { values[key] }
  override func set(_ value: Any?, forKey key: String) { values[key] = value }
  override func removeObject(forKey key: String) { values[key] = nil }
}
