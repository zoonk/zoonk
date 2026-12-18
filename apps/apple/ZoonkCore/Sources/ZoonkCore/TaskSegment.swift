/// Main's `TaskSegment`: one screen or question of a task.
public enum TaskSegment: Equatable, Sendable {
  case ahead
  case almost
  case returns
  case current
  /// Finished with no verdict: a screen read, a placement question, a statement left blank.
  case done
  case right
  case wrong
}
