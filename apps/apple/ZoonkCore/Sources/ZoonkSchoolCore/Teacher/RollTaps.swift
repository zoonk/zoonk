/// What a teacher changed of each student they tapped. They stay on top when a newer list comes in
/// under them, and nobody they didn't tap is theirs to say.
public struct RollTaps: Equatable, Sendable {
  private struct Tap: Equatable, Sendable {
    /// What the screen said at the first tap. Nil is here, as in `now`.
    let was: String?
    var now: String?
  }

  private var taps: [String: Tap] = [:]

  public init() {}

  /// The list as the teacher says.
  public func now(over marks: RollMarks) -> RollMarks { put(on: marks, \.now) }

  /// The list as the screen said before each tap.
  public func seen(over marks: RollMarks) -> RollMarks { put(on: marks, \.was) }

  /// Makes the list say `next`.
  public mutating func say(_ next: RollMarks, over marks: RollMarks) {
    let shown = now(over: marks)

    for id in Set(shown.keys).union(next.keys) where shown[id] != next[id] {
      var tap = taps[id] ?? Tap(was: marks[id])
      tap.now = next[id]
      taps[id] = tap
    }
  }

  private func put(on marks: RollMarks, _ code: (Tap) -> String?) -> RollMarks {
    var next = marks
    for (id, tap) in taps { next[id] = code(tap) }
    return next
  }
}
