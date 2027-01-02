import Foundation
import Observation
import ZoonkSchoolsAPI

typealias ClassPaths = ZoonkSchoolsAPI.Components.Schemas.SeeClassPathsOutput
typealias StudentSkill = ZoonkSchoolsAPI.Components.Schemas.SeeStudentSkillOutput
typealias SaidAnswer = ZoonkSchoolsAPI.Components.Schemas.SaidAnswer
typealias DoneWork = ZoonkSchoolsAPI.Components.Schemas.DoneWork

extension DataDomain {
  /// What students are on, and who has no path yet.
  static let paths = DataDomain.school("paths")
}

/// Who paths are for.
struct PathsFor: Hashable, Sendable {
  let classID: String
  var classSubjectID: String?
  /// Everybody who needs a hand when it's empty.
  var personIDs: [String] = []
  /// Left out, it's what each of them needs first.
  var skillID: String?

  /// The paths of this one's students to another skill.
  func to(_ goal: PathGoal, for path: ProposedPath) -> PathsFor {
    PathsFor(
      classID: classID, classSubjectID: path.classSubjectID,
      personIDs: path.students.map(\.personID), skillID: goal.id)
  }
}

/// A practice somebody wants to see.
struct PracticeQuestionsKey: Hashable, Sendable {
  let classSubjectID: String
  let questionIDs: [String]
}

struct StudentSkillKey: Hashable, Sendable {
  let personID: String
  let skillID: String
}

/// How one student does: the path they're on and what they did.
struct StudentWork: Equatable, Sendable {
  struct Path: Equatable, Identifiable, Sendable {
    let id: String
    let classSubjectID: String
    let goal: PathGoal
    let stops: [GivenStop]
    let isFinished: Bool
    let mayChange: Bool
    /// The answers that said they needed it.
    let why: [SaidAnswer]
  }

  /// Nil between two years.
  let classID: String?
  /// At the school.
  let today: String?
  let paths: [Path]
  let done: [DoneWork]
}

/// Who got a path, and who already had one.
struct PathsGiven: Equatable, Sendable {
  let givenTo: Int
  let had: Int
}

/// Learning paths: who needs one, what they'd do, and what each student is on.
@MainActor
@Observable
final class PathsStore {
  /// Of a class.
  let shares: SchoolReads<String, ClassPaths>
  let proposed: SchoolReads<PathsFor, ProposedPaths>
  /// What a teacher changed in them, by the page they're on. Coming back to it loses nothing.
  var changes: [PathsFor: PathChanges] = [:]
  let questions: SchoolReads<PracticeQuestionsKey, [QuestionToGive]>
  /// Of a student.
  let work: SchoolReads<String, StudentWork>
  let skills: SchoolReads<StudentSkillKey, StudentSkill>

  private let client: SchoolsClient
  private let cache: SchoolCache

  init(client: SchoolsClient, cache: SchoolCache) {
    self.client = client
    self.cache = cache
    shares = SchoolReads(client, cache, domains: [.classes, .paths]) {
      try await $0.seeClassPaths(body: .json(.init(classId: $1))).ok.body.json.data
    }
    // What was proposed a while ago may be given by now, or written.
    proposed = SchoolReads(client, cache, domains: [.paths], maxAge: .zero) {
      let found = try await $0.openPaths(
        body: .json(
          .init(
            classId: $1.classID, classSubjectId: $1.classSubjectID,
            personIds: $1.personIDs.isEmpty ? nil : $1.personIDs, skillId: $1.skillID))
      ).ok.body.json.data?.value1
      guard let found else { return nil }
      return ProposedPaths(needsPlan: found.needsPlan, rows: try found.rows.map(ProposedPath.init))
    }
    questions = SchoolReads(client, cache, domains: []) {
      try PracticeJSON.recode(
        try await $0.seePracticeQuestions(
          body: .json(.init(classSubjectId: $1.classSubjectID, itemIds: $1.questionIDs))
        ).ok.body.json.data)
    }
    work = SchoolReads(client, cache, domains: [.students, .paths]) {
      StudentWork(
        try await $0.seeStudentWork(body: .json(.init(personId: $1))).ok.body.json.data)
    }
    skills = SchoolReads(client, cache, domains: [.students, .paths]) {
      try await $0.seeStudentSkill(
        body: .json(.init(personId: $1.personID, skillId: $1.skillID))
      ).ok.body.json.data?.value1
    }
  }

  /// Reads the paths to the skills picked on a page again. Reading the page does nothing for them: the
  /// school's side doesn't know they were picked.
  func readPickedAgain(on page: PathsFor) async {
    let before = changes[page]?.picked ?? []
    var now: [ProposedPath] = []
    for path in before {
      let read = proposed[page.to(path.goal, for: path)]
      await read.refresh()
      let found = read.lastReadFailed ? [] : read.value?.rows ?? []
      now += found.isEmpty ? [path] : found
    }
    if !before.isEmpty { changes[page]?.readAgain(before, as: now) }
  }

  /// Gives each of these students theirs, at once. Whoever got one in the meantime keeps it.
  func give(_ paths: [ProposedPath], in classID: String, key: UUID) async
    -> MutationResult<SchoolAnswer<PathsGiven>>
  {
    await change(key) {
      let given = try await $0.givePaths(
        headers: .init(idempotencyKey: $1),
        body: .json(
          .init(
            classId: classID,
            paths: paths.map { path in
              .init(
                classSubjectId: path.classSubjectID,
                enrollmentIds: path.students.map(\.enrollmentID), goalSkillId: path.goal.id,
                stops: path.stops.map(Self.toGive))
            }))
      ).ok.body.json.data
      return PathsGiven(givenTo: given.givenTo.count, had: given.had.count)
    }
  }

  /// Has what the paths on a page are missing written. It shows up in minutes.
  func make(_ asked: [ProposedPaths.Asked], on page: PathsFor) async
    -> MutationResult<SchoolAnswer<Void>>
  {
    // It has no key: what's being written already isn't asked for twice.
    let result: MutationResult<SchoolAnswer<Void>> = await change(UUID()) { client, _ in
      _ = try await client.askForStops(
        body: .json(
          .init(
            asks: asked.map {
              .init(
                age: $0.age, classSubjectId: $0.classSubjectID, gradeKey: $0.gradeKey,
                itemIds: $0.topicIDs, skillIds: $0.skillIDs)
            }))
      ).ok
    }
    if case .done(.done) = result { await readPickedAgain(on: page) }
    return result
  }

  /// At the end of the path `workID` is on.
  func add(_ stop: ProposedStop, after workID: String, key: UUID) async
    -> MutationResult<SchoolAnswer<Void>>
  {
    let result: MutationResult<SchoolAnswer<Void>> = await change(key) {
      _ = try await $0.addToPath(
        headers: .init(idempotencyKey: $1),
        body: .json(.init(assignmentId: workID, stop: Self.toGive(stop)))
      ).ok
    }
    // They're on another path by now, or it's on this one already.
    if case .done(.refused(let refusal)) = result, refusal.reason == "notThere" {
      cache.invalidate([.paths])
    }
    return result
  }

  /// False once somebody opened it.
  func takeBack(_ workID: String, key: UUID) async -> MutationResult<SchoolAnswer<Bool>> {
    await change(key) {
      try await $0.takeBackWork(
        headers: .init(idempotencyKey: $1), body: .json(.init(assignmentId: workID))
      ).ok.body.json.data.takenBack
    }
  }

  /// Nothing a teacher changed is there for whoever signs in next.
  func forget() {
    changes = [:]
  }

  private func change<Value: Sendable>(
    _ key: UUID, _ operation: (ZoonkSchoolsAPI.Client, String) async throws -> Value
  ) async -> MutationResult<SchoolAnswer<Value>> {
    await cache.change(invalidating: [.paths, .work]) { [client] session in
      try await client.change(session, key: key) { try await operation($0, $1) }
    }
  }

  private static func toGive(_ stop: ProposedStop) -> SchoolSchemas.StopToGive {
    switch stop.kind {
    case .lesson: .StopToGiveLesson(.init(kind: .lesson, lessonId: stop.lessonID ?? ""))
    case .practice:
      .StopToGivePractice(
        .init(itemIds: stop.questionIDs, kind: .practice, skillId: stop.skillID))
    }
  }
}

// MARK: What the contract says

extension StopKind {
  /// Nothing this build doesn't know may be given, or said to be something else.
  fileprivate init(known kind: some RawRepresentable<String>) throws {
    switch kind.rawValue {
    case "lesson": self = .lesson
    case "practice": self = .practice
    default: throw APIError.updateNeeded
    }
  }
}

extension PathGoal {
  fileprivate init(_ goal: SchoolSchemas.LearningPathGoal) {
    self.init(id: goal.id, name: goal.name, picture: goal.picture?.url)
  }
}

extension ProposedStop {
  fileprivate init(_ stop: SchoolSchemas.FoundStop) throws {
    let state: State =
      switch stop.state {
      case .making: .making
      case .missing: .missing
      case .ready: .ready
      case .unrecognized: throw APIError.updateNeeded
      }
    self.init(
      kind: try StopKind(known: stop.kind), title: stop.title,
      picture: stop.picture?.url, state: state, topicID: stop.itemId, questionIDs: stop.itemIds,
      lessonID: stop.lessonId, minutes: stop.minutes, skillID: stop.skillId)
  }
}

extension ProposedPath {
  fileprivate init(_ row: SchoolSchemas.PathRow) throws {
    self.init(
      age: row.age, gradeKey: row.gradeKey, classSubjectID: row.classSubjectId,
      goal: PathGoal(row.goal), goals: row.goals.map(PathGoal.init),
      stops: try row.stops.map(ProposedStop.init), more: try row.more.map(ProposedStop.init),
      students: row.students.map {
        .init(personID: $0.personId, enrollmentID: $0.enrollmentId, name: ShownName($0.name))
      })
  }
}

extension GivenStop {
  fileprivate init?(_ stop: SchoolSchemas.PathStop) {
    guard let kind = try? StopKind(known: stop.kind) else { return nil }
    self.init(
      id: stop.assignmentId, kind: kind, title: stop.title, picture: stop.picture?.url,
      lessonID: stop.lessonId, skillID: stop.skillId, isDone: stop.isDone, isOpened: stop.isOpened)
  }
}

extension StudentWork {
  fileprivate init(_ seen: SchoolSchemas.SeeStudentWorkOutput) {
    self.init(
      classID: seen.classId, today: seen.today,
      paths: seen.paths.map { path in
        Path(
          id: path.id, classSubjectID: path.classSubjectId,
          goal: PathGoal(id: path.goal.id, name: path.goal.name, picture: nil),
          stops: path.stops.compactMap(GivenStop.init), isFinished: path.isFinished,
          mayChange: path.mayChange, why: path.why)
      }, done: seen.done)
  }
}
