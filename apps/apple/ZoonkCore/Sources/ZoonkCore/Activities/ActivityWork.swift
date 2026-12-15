import Observation

/// What the learner did on a screen's canvas beyond its answer: sliders moved, pieces placed, code
/// typed and run. The player keeps it exactly as long as the screen's answer, so a canvas made
/// again by a fold, a rotation, a resized window or Split View shows it as the learner left it,
/// Previous shows it with the result, and a screen whose answer starts over starts it over too.
@MainActor
@Observable
public final class ActivityWork {
  private var values: [String: any Sendable] = [:]

  public init() {}

  public func value<Value>(_ key: String) -> Value? {
    guard let stored = values[key] else { return nil }
    return stored as? Value
  }

  public func set<Value: Equatable & Sendable>(_ value: Value, for key: String) {
    if let stored: Value = self.value(key), stored == value {
      return
    }

    values[key] = value
  }
}
