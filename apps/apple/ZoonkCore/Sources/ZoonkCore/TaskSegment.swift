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

extension [TaskSegment] {
  /// One segment per part of a set played on an instrument.
  public static func parts(_ count: Int, current: Int) -> [TaskSegment] {
    (0..<count).map { $0 == current ? .current : $0 < current ? .done : .ahead }
  }
}
