/// What a teacher wants for each student in each subject in place of what's proposed. It's kept as what
/// they want and not as the path it made, so it holds when the paths are proposed again, such as with a
/// lesson that's written now.
public struct PathChanges: Hashable, Sendable {
  private struct Change: Hashable {
    /// A path of their own, whoever else would do the same.
    var isApart = false
    var isLeftOut = false
    /// What it's for.
    var goalID: String?
    /// All of its activities in order.
    var stopIDs: [String]?
  }

  /// What a row's students have in common.
  private struct Same: Hashable {
    let path: ProposedPath
    let apart: String?
  }

  /// By `ProposedPath.key(of:)`.
  private var byStudent: [String: Change] = [:]
  /// The paths to the skills they picked, the newest first.
  public private(set) var picked: [ProposedPath] = []

  public init() {}

  // MARK: What it makes of the paths

  /// What's proposed with every change in it. Whoever would do the same stays together.
  public func shown(in proposed: ProposedPaths) -> ProposedPaths {
    var shown = proposed
    shown.rows = proposed.rows.flatMap(rows)
    return shown
  }

  private func rows(of row: ProposedPath) -> [ProposedPath] {
    var order: [Same] = []
    var students: [Same: [ProposedPath.Student]] = [:]

    for student in row.students {
      let change = byStudent[row.key(of: student)] ?? Change()
      var path = pickedPath(change.goalID, for: student, in: row) ?? row
      path.arrange(change.stopIDs ?? [])
      path.isLeftOut = change.isLeftOut
      path.students = []
      let same = Same(path: path, apart: change.isApart ? student.enrollmentID : nil)
      if students[same] == nil { order.append(same) }
      students[same, default: []].append(student)
    }

    return order.map { same in
      var path = same.path
      path.students = students[same] ?? []
      return path
    }
  }

  private func pickedPath(
    _ goalID: String?, for student: ProposedPath.Student, in row: ProposedPath
  ) -> ProposedPath? {
    guard let goalID else { return nil }
    return picked.first {
      $0.classSubjectID == row.classSubjectID && $0.goal.id == goalID
        && $0.students.contains { $0.enrollmentID == student.enrollmentID }
    }
  }

  // MARK: What a teacher does to one

  public mutating func leaveOut(_ path: ProposedPath) {
    change(path) { $0.isLeftOut = true }
  }

  public mutating func putBack(_ path: ProposedPath) {
    change(path) { $0.isLeftOut = false }
  }

  public mutating func takeOut(_ stop: ProposedStop, of path: ProposedPath) {
    change(path) { $0.stopIDs = path.stops.map(\.id).filter { $0 != stop.id } }
  }

  public mutating func add(_ stop: ProposedStop, to path: ProposedPath) {
    change(path) { $0.stopIDs = path.stops.map(\.id) + [stop.id] }
  }

  /// Gives one of a few a path of their own, which starts as the others' and changes by itself.
  public mutating func split(_ student: ProposedPath.Student, from path: ProposedPath) {
    change(path, of: [student]) { $0.isApart = true }
  }

  /// The same students, for another skill, whose paths were `found`.
  public mutating func pick(_ goal: PathGoal, _ found: [ProposedPath], for path: ProposedPath) {
    picked = found + picked
    change(path) {
      $0.goalID = goal.id
      $0.stopIDs = nil
    }
  }

  private mutating func change(
    _ path: ProposedPath, of students: [ProposedPath.Student]? = nil, _ edit: (inout Change) -> Void
  ) {
    for student in students ?? path.students {
      edit(&byStudent[path.key(of: student), default: Change()])
    }
  }

  // MARK: As the school's side changes

  /// The paths to the picked skills as they are now, in the place of those read before.
  public mutating func readAgain(_ before: [ProposedPath], as now: [ProposedPath]) {
    picked = picked.filter { !before.contains($0) } + now
  }

  /// Whoever isn't proposed a path anymore, such as after getting theirs, starts over the next time they
  /// are.
  public mutating func keep(onlyIn proposed: ProposedPaths) {
    let keys = Set(proposed.rows.flatMap { row in row.students.map(row.key) })
    byStudent = byStudent.filter { keys.contains($0.key) }
    picked = picked.filter { path in
      path.students.contains { byStudent[path.key(of: $0)]?.goalID == path.goal.id }
    }
  }
}

extension ProposedPath {
  /// Its activities are these, as far as they're still there. None at all leaves it as it was proposed.
  fileprivate mutating func arrange(_ ids: [String]) {
    let all = stops + more
    let wanted = ids.compactMap { id in all.first { $0.id == id } }
    guard !wanted.isEmpty else { return }
    stops = wanted
    more = all.filter { !wanted.contains($0) }
  }
}
