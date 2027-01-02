/// A skill a learning path can be for.
public struct PathGoal: Hashable, Sendable, Identifiable {
  public let id: String
  public let name: String
  /// Where its picture is.
  public let picture: String?

  public init(id: String, name: String, picture: String?) {
    self.id = id
    self.name = name
    self.picture = picture
  }
}

/// What an activity of a path is.
public enum StopKind: Hashable, Sendable {
  case lesson, practice
}

/// One activity a student could be given on a path.
public struct ProposedStop: Hashable, Sendable, Identifiable {
  public enum State: Hashable, Sendable {
    /// Somebody asked for it, and it's being written.
    case making
    /// Nobody wrote it.
    case missing
    case ready
  }

  public let id: String
  public let kind: StopKind
  public let title: String
  public let picture: String?
  public let state: State
  /// The official topic its lesson is asked for by.
  public let topicID: String?
  /// The questions of a practice.
  public let questionIDs: [String]
  public let lessonID: String?
  public let minutes: Int?
  public let skillID: String

  public init(
    id: String, kind: StopKind, title: String, picture: String?, state: State, topicID: String?,
    questionIDs: [String], lessonID: String?, minutes: Int?, skillID: String
  ) {
    self.id = id
    self.kind = kind
    self.title = title
    self.picture = picture
    self.state = state
    self.topicID = topicID
    self.questionIDs = questionIDs
    self.lessonID = lessonID
    self.minutes = minutes
    self.skillID = skillID
  }
}

/// Students who would do the same things, and what they'd do.
public struct ProposedPath: Hashable, Sendable, Identifiable {
  public struct Student: Hashable, Sendable {
    public let personID: String
    public let enrollmentID: String
    public let name: ShownName

    public init(personID: String, enrollmentID: String, name: ShownName) {
      self.personID = personID
      self.enrollmentID = enrollmentID
      self.name = name
    }
  }

  /// More than this is a course, and nobody finishes one beside their class's work.
  public static let mostStops = 5

  /// For whom the questions it's missing are written.
  public let age: Int
  public let gradeKey: String
  public let classSubjectID: String
  public let goal: PathGoal
  /// What it could be for instead.
  public let goals: [PathGoal]
  public fileprivate(set) var stops: [ProposedStop]
  /// What could be added to it.
  public fileprivate(set) var more: [ProposedStop]
  public fileprivate(set) var students: [Student]

  public init(
    age: Int, gradeKey: String, classSubjectID: String, goal: PathGoal, goals: [PathGoal],
    stops: [ProposedStop], more: [ProposedStop], students: [Student]
  ) {
    self.age = age
    self.gradeKey = gradeKey
    self.classSubjectID = classSubjectID
    self.goal = goal
    self.goals = goals
    self.stops = stops
    self.more = more
    self.students = students
  }

  /// Nobody has two in one subject, so whoever is first in one names it.
  public var id: String { "\(classSubjectID):\(students.first?.enrollmentID ?? "")" }
  public var isReady: Bool { stops.allSatisfy { $0.state == .ready } }
  /// Nobody is given a path with nothing on it.
  public var canTakeOut: Bool { stops.count > 1 }
  public var canAdd: Bool { !more.isEmpty && stops.count < Self.mostStops }
}

/// The paths a teacher is about to give, as they change them. Nothing here is saved or given until all
/// of them are.
public struct ProposedPaths: Hashable, Sendable {
  /// What to have written for one subject and grade.
  public struct Asked: Hashable, Sendable {
    public let age: Int
    public let gradeKey: String
    public let classSubjectID: String
    public var topicIDs: [String] = []
    public var skillIDs: [String] = []
  }

  /// What the page's buttons do.
  public enum Next: Hashable, Sendable {
    case nothing
    /// Everybody in the rows that are left.
    case give(students: Int)
    /// So many activities are missing, and so many rows have all of theirs.
    case make(Int, ready: Int)
  }

  /// What isn't written waits for the school to pick a plan.
  public let needsPlan: Bool
  public private(set) var rows: [ProposedPath]

  public init(needsPlan: Bool, rows: [ProposedPath]) {
    self.needsPlan = needsPlan
    self.rows = rows
  }

  /// The ones that can be given now.
  public var ready: [ProposedPath] { rows.filter(\.isReady) }
  public var isMaking: Bool { rows.contains { $0.stops.contains { $0.state == .making } } }

  /// Each missing activity once, however many rows have it, by the subject and the grade that need it.
  public var missing: [Asked] {
    var all: [Asked] = []

    for row in rows {
      for stop in row.stops where stop.state == .missing {
        let index =
          all.firstIndex {
            $0.classSubjectID == row.classSubjectID && $0.gradeKey == row.gradeKey
          } ?? all.endIndex
        if index == all.endIndex {
          all.append(
            Asked(age: row.age, gradeKey: row.gradeKey, classSubjectID: row.classSubjectID))
        }

        if let topic = stop.topicID, !all[index].topicIDs.contains(topic) {
          all[index].topicIDs.append(topic)
        }
        if stop.kind == .practice, !all[index].skillIDs.contains(stop.skillID) {
          all[index].skillIDs.append(stop.skillID)
        }
      }
    }

    return all
  }

  public var next: Next {
    let count = needsPlan ? 0 : missing.reduce(0) { $0 + $1.topicIDs.count + $1.skillIDs.count }
    if count > 0 { return .make(count, ready: ready.count) }
    let students = Set(ready.flatMap(\.students).map(\.enrollmentID)).count
    return students > 0 ? .give(students: students) : .nothing
  }

  public mutating func takeOut(_ stop: ProposedStop, of path: ProposedPath) {
    change(path) {
      $0.stops.removeAll { $0.id == stop.id }
      $0.more.append(stop)
    }
  }

  public mutating func add(_ stop: ProposedStop, to path: ProposedPath) {
    change(path) {
      $0.more.removeAll { $0.id == stop.id }
      $0.stops.append(stop)
    }
  }

  /// Gives one of a few a path of their own, which starts as the others' and changes by itself.
  public mutating func split(_ personID: String, from path: ProposedPath) {
    var (others, own) = (path, path)
    others.students.removeAll { $0.personID == personID }
    own.students.removeAll { $0.personID != personID }
    replace(path, with: [others, own].filter { !$0.students.isEmpty })
  }

  /// None at all gives these students nothing.
  public mutating func replace(_ path: ProposedPath, with others: [ProposedPath]) {
    rows = rows.flatMap { $0.id == path.id ? others : [$0] }
  }

  private mutating func change(_ path: ProposedPath, _ edit: (inout ProposedPath) -> Void) {
    guard let index = rows.firstIndex(where: { $0.id == path.id }) else { return }
    edit(&rows[index])
  }
}
