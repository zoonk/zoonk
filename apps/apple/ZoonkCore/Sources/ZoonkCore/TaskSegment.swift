/// Main's `TaskSegment`: one screen or question of a task.
public enum TaskSegment: Equatable, Sendable {
  case ahead
  case almost
  case returns
  case current
  /// Answered, in a test that never says right or wrong.
  case done
  /// Read, or not graded right or wrong (a placement question, a statement left blank).
  case read
  case right
  case wrong
}
