import SwiftUI

/// `@State` for a canvas's share of the learner's work, kept in the screen's `ActivityWork` under
/// `key` (unique within the canvas). Momentary things (a drag in progress, focus, a measured width,
/// a sound playing) stay `@State`.
@MainActor
@propertyWrapper
struct ActivityState<Value: Equatable & Sendable>: DynamicProperty {
  @Environment(ActivityWork.self) private var work
  /// What the canvas was first made with, as `@State` keeps it, until the learner changes it.
  @State private var initial: Value
  private let key: String

  init(wrappedValue: Value, _ key: String) {
    _initial = State(initialValue: wrappedValue)
    self.key = key
  }

  var wrappedValue: Value {
    get { work.value(key) ?? initial }
    nonmutating set { work.set(newValue, for: key) }
  }

  var projectedValue: Binding<Value> {
    let (work, key, initial) = (work, key, initial)

    return Binding {
      work.value(key) ?? initial
    } set: { value in
      work.set(value, for: key)
    }
  }
}
