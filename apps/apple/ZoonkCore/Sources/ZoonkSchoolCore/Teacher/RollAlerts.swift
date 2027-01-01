/// Where a child's health alerts show while attendance is taken. What a device kept of a class has
/// none, so they can come after the faces. Until somebody touches the page they're on the faces, and
/// after that nothing may move a face from under a finger: whatever comes then is `late`, for the bar.
public struct RollAlerts: Equatable, Sendable {
  private var onFaces: [String: [String]]?

  public init() {}

  public mutating func touch(_ roll: Roll) {
    guard onFaces == nil else { return }
    onFaces = Dictionary(roll.students.map { ($0.id, $0.alerts) }) { $1 }
  }

  public func onFace(of student: Roll.Student) -> [String] {
    onFaces.map { $0[student.id] ?? [] } ?? student.alerts
  }

  public func late(in roll: Roll) -> [(student: Roll.Student, alerts: [String])] {
    guard let onFaces else { return [] }
    return roll.students.compactMap { student in
      let shown = onFaces[student.id] ?? []
      let alerts = student.alerts.filter { !shown.contains($0) }
      return alerts.isEmpty ? nil : (student, alerts)
    }
  }
}

extension RollPlace {
  /// Today's attendance of a class, by what this device read of it. Kept since yesterday, that says
  /// nothing of today: neither its count nor which lesson it was.
  public static func today(_ today: String, of classID: String, read: (day: String, slot: Int)?)
    -> RollPlace
  {
    read.flatMap { $0.day == today ? RollPlace(classID: classID, day: $0.day, slot: $0.slot) : nil }
      ?? RollPlace(classID: classID, day: today)
  }
}
