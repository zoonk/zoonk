import Foundation
import Observation
import ZoonkSchoolsAPI

typealias SchoolSchemas = ZoonkSchoolsAPI.Components.Schemas
typealias OwnSubjects = SchoolSchemas.OpenMySubjectsOutput
typealias OwnSubjectPage = SchoolSchemas.OpenMySubjectOutput
typealias OwnCertificates = SchoolSchemas.SeeCertificatesOutput
typealias OwnTestResult = SchoolSchemas.SeeOwnTestOutput
typealias OwnTalk = SchoolSchemas.SeeTalkOutput
typealias SharedMarks = SchoolSchemas.SeeSharedMarksOutput

extension DataDomain {
  /// What a student was given, and what they made of it.
  static let ownWork = DataDomain.school("ownWork")
}

extension Set<DataDomain> {
  /// Their day and their subjects say what's left.
  static let ownWork: Set<DataDomain> = [.ownWork, .today]
}

/// Nil until a teacher shares some, which the page says in its own words.
struct OwnMarks: Equatable {
  let shared: SharedMarks?
}

extension Resource {
  /// Writes what the school just saved for `session` into what was read before. Another student may
  /// have the device by the time it answers, and theirs stays as it is.
  func note(as session: AuthenticatedSession, _ change: (inout Value) -> Void) {
    guard reader == AnyHashable(session) else { return }

    update {
      var now = $0
      change(&now)
      return now
    }
  }
}

/// One read for each thing somebody opened, made on first use.
@MainActor
final class ReadsByID<ID: Hashable, Value: Equatable & Sendable> {
  private var made: [ID: Resource<Value>] = [:]
  private let make: (ID) -> Resource<Value>

  init(_ make: @escaping (ID) -> Resource<Value>) {
    self.make = make
  }

  subscript(id: ID) -> Resource<Value> {
    if let read = made[id] { return read }
    let read = make(id)
    made[id] = read
    return read
  }
}

/// A student's own pages. The session says whose they are: a child's is theirs alone, at their one
/// school.
@MainActor
@Observable
final class StudentStore {
  let subjects: Resource<OwnSubjects>
  /// Every course they finished here, whatever year it was.
  let certificates: Resource<OwnCertificates>
  let marks: Resource<OwnMarks>
  /// Who they can ask for, and who's coming. It changes by the minute, so each look asks again.
  let talk: Resource<OwnTalk>

  @ObservationIgnored let subject: ReadsByID<String, OwnSubjectPage>
  /// A language's next lesson and the week's minutes, which each thing done in it changes.
  @ObservationIgnored let language: ReadsByID<OwnLanguage, MyLanguage>
  @ObservationIgnored let testResult: ReadsByID<String, OwnTestResult>
  @ObservationIgnored let work: ReadsByID<String, GivenWork>
  // What a student does on these pages is written into the read as the school saves it, and each
  // opening asks again, so one opened again is as they left it, with no signal too.
  @ObservationIgnored let practice: ReadsByID<String, SchoolPractice>
  /// Read as an activity opens, so its end knows at once.
  @ObservationIgnored let nextOnPath: ReadsByID<String, NextOnPath>
  @ObservationIgnored let handIn: ReadsByID<String, OwnWork>
  @ObservationIgnored let reading: ReadsByID<String, TextToReadAloud>
  @ObservationIgnored let test: ReadsByID<String, TestRead>
  /// The school's, which says how much of a test is left.
  @ObservationIgnored let serverClock = ServerClock()

  @ObservationIgnored private(set) lazy var lesson = ReadsByID<GivenLesson, LessonLoad> {
    [client, cache, weak self] given in
    cache.resource(audience: .signedIn, domains: [.ownWork]) { session in
      let seen = try await SchoolLessonAPI(client: client).lesson(given, session)
      self?.lessonFacts[given] = seen.facts
      return .ready(seen.lesson)
    }
  }

  /// What the school's side said beside each lesson.
  private(set) var lessonFacts: [GivenLesson: LessonFacts] = [:]
  /// What they answered in a lesson and the school doesn't have yet.
  @ObservationIgnored let lessons: KeptLessons

  let client: SchoolsClient
  let cache: SchoolCache
  private let kept: KeptThings

  init(client: SchoolsClient, cache: SchoolCache, kept: KeptThings) {
    self.client = client
    self.cache = cache
    self.kept = kept
    lessons = KeptLessons(kept: kept)
    let sessions = cache.session

    subjects = cache.resource(audience: .signedIn, domains: [.ownWork]) { session in
      try await client.ask(session) {
        try await $0.openMySubjects(body: .json(.init())).ok.body.json.data
      }
    }
    certificates = cache.resource(audience: .signedIn, domains: [.ownWork]) { session in
      let person = try sessions.ownID
      return try await client.ask(session) {
        try await $0.seeCertificates(body: .json(.init(personId: person))).ok.body.json.data
      }
    }
    marks = cache.resource(audience: .signedIn) { session in
      let person = try sessions.ownID
      return OwnMarks(
        shared: try await client.ask(session) {
          try await $0.seeSharedMarks(body: .json(.init(personId: person))).ok.body.json.data?
            .value1
        })
    }
    talk = cache.resource(audience: .signedIn, maxAge: .zero) { session in
      let person = try sessions.ownID
      return try await client.ask(session) {
        try await $0.seeTalk(body: .json(.init(personId: person))).ok.body.json.data
      }
    }
    subject = ReadsByID { id in
      cache.resource(audience: .signedIn, domains: [.ownWork]) { session in
        try await client.ask(session) {
          try await $0.openMySubject(body: .json(.init(classSubjectId: id))).ok.body.json.data
        }
      }
    }
    language = ReadsByID { language in
      cache.resource(audience: .signedIn, domains: [.ownWork]) { session in
        try await client.ask(session) {
          try await $0.seeMyLanguage(
            body: .json(
              .init(classSubjectId: language.classSubjectID, courseId: language.courseID))
          ).ok.body.json.data
        }
      }
    }
    testResult = ReadsByID { id in
      cache.resource(audience: .signedIn, domains: [.ownWork]) { session in
        let person = try sessions.ownID
        let seen = try await client.ask(session) {
          try await $0.seeOwnTest(body: .json(.init(assignmentId: id, personId: person)))
            .ok.body.json.data
        }
        return try (seen?.value1).orNotFound()
      }
    }
    work = ReadsByID { id in
      cache.resource(audience: .signedIn, domains: [.ownWork]) { session in
        try await SchoolLessonAPI(client: client).work(id, session)
      }
    }
    practice = ReadsByID { id in
      cache.resource(audience: .signedIn, domains: [.ownWork], maxAge: .zero) { session in
        try await SchoolPracticeAPI.read(id, client: client, session)
      }
    }
    nextOnPath = ReadsByID { id in
      cache.resource(audience: .signedIn, domains: [.ownWork]) { session in
        try await NextOnPath.read(id, client: client, session)
      }
    }
    handIn = ReadsByID { id in
      cache.resource(audience: .signedIn, domains: [.ownWork], maxAge: .zero) { session in
        try await OwnWork.read(id, client: client, session)
      }
    }
    reading = ReadsByID { id in
      cache.resource(audience: .signedIn, domains: [.ownWork], maxAge: .zero) { session in
        try await TextToReadAloud.read(id, client: client, session)
      }
    }
    test = ReadsByID { [serverClock] id in
      cache.resource(audience: .signedIn, domains: [.ownWork], maxAge: .zero) { session in
        let seen = try await client.ask(session) {
          try await $0.seeTestToTake(body: .json(.init(assignmentId: id))).ok.body.json.data
        }
        let shown = try (seen?.value1).orNotFound()
        serverClock.hear(shown.now)

        // The open one goes on with no signal, also after the app was closed.
        if let owner = sessions.current?.ownerID, sessions.authenticatedSession == session {
          let name = Self.name(ofTest: id, of: owner)
          if shown.open == nil { kept.forget(name) } else { kept.keep(shown, as: name, of: owner) }
        }

        return try TestRead(shown)
      }
    }
  }

  /// Whoever these were left. The reads drop theirs by themselves.
  func forget() {
    lessonFacts = [:]
  }

  private static func name(ofTest id: String, of owner: String) -> String {
    "test:\(owner):\(id)"
  }

  /// Puts on the screen the open test an earlier run of the app left, until the school answers. Time
  /// nobody was here for is given back, so its clock goes on from now.
  func restoreTest(_ id: String) async {
    guard let owner = cache.session.current?.ownerID, test[id].value == nil else { return }
    let left = try? await kept.read(
      TestToTake.self, prefix: Self.name(ofTest: id, of: owner)
    ).first
    guard var left, cache.session.current?.ownerID == owner else { return }
    left.now = serverClock.now
    if let read = try? TestRead(left) { test[id].offer(read) }
  }

  /// Everything said in it on this device, sent or not, and how long is left.
  /// `session` is whoever opened it.
  func keepTest(
    _ id: String, _ answers: [String: PracticeAnswer], left: Duration?,
    as session: AuthenticatedSession?
  ) {
    guard session == cache.session.authenticatedSession,
      let owner = cache.session.current?.ownerID, let before = test[id].value,
      let read = try? before.saying(answers, left: left, at: serverClock.now)
    else {
      return
    }

    // One on its way says more than this, such as what was said on another device.
    if !test[id].isRefreshing { test[id].update { _ in read } }
    kept.keep(read.shown, as: Self.name(ofTest: id, of: owner), of: owner)
  }

  /// Keeps the free lines on the device, since a call needs no signal. Who's there and who's coming
  /// changes by the minute.
  func keepLines() async {
    await talk.prepare()
    guard let owner = cache.session.current?.ownerID, var lines = talk.value else { return }
    lines.asked = nil
    lines.helpers = []
    lines.isAnybodyThere = false
    kept.keep(lines, as: Self.lines(of: owner), of: owner)
  }

  /// Shows those until the school answers, and asks it though an earlier try failed.
  func openTalk() async {
    if let owner = cache.session.current?.ownerID, talk.value == nil,
      let lines = try? await kept.read(OwnTalk.self, prefix: Self.lines(of: owner)).first,
      cache.session.current?.ownerID == owner
    {
      talk.offer(lines)
    }

    await talk.load()
  }

  private static func lines(of owner: String) -> String { "own-lines:\(owner)" }

  func startTest(_ id: String, key: UUID) async -> MutationResult<SchoolAnswer<Void>> {
    let started = await cache.change { [client] session in
      _ = try await client.change(session, key: key) {
        try await $0.startTest(
          headers: .init(idempotencyKey: $1), body: .json(.init(assignmentId: id))
        ).ok
      }
    }

    // Started, or no longer possible: the test read again says which.
    guard case .done = started else { return started }
    await test[id].refresh()
    return .done(.done(()))
  }

  /// Reads what a press on `item` opens before it's pressed, so its first screen is there at once.
  func prepare(_ item: StudentItem) async {
    guard case .lesson(let assignmentID) = item.opening else { return }
    await work[assignmentID].prepare()
    guard let given = work[assignmentID].value?.lesson else { return }
    await lesson[given].prepare()
  }

  /// Whoever of the class gets to a lesson first opens it for everyone. Answers with the assignment
  /// it opened as.
  func openLesson(_ next: UnopenedLesson, key: UUID) async
    -> MutationResult<SchoolAnswer<String>>
  {
    await cache.change(invalidating: .ownWork) { [client] session in
      try await client.change(session, key: key) {
        try await $0.openNextLesson(
          headers: .init(idempotencyKey: $1),
          body: .json(
            .init(
              classSubjectId: next.classSubjectID, courseId: next.courseID,
              lessonId: next.lessonID))
        ).ok.body.json.data.assignmentId
      }
    }
  }

  /// The one they have for a finished course, or a new one when the course's end was missed. Answers
  /// with its code.
  func takeCertificate(classSubjectID: String, courseID: String, key: UUID) async
    -> MutationResult<SchoolAnswer<String>>
  {
    await cache.change(invalidating: [.ownWork]) { [client] session in
      try await client.change(session, key: key) {
        try await $0.takeCertificate(
          headers: .init(idempotencyKey: $1),
          body: .json(.init(classSubjectId: classSubjectID, courseId: courseID))
        ).ok.body.json.data.code
      }
    }
  }

  func pickBuddy(kind: BuddyKind, name: String?, key: UUID) async
    -> MutationResult<SchoolAnswer<Void>>
  {
    guard let kind = SchoolSchemas.StudentBuddy.KindPayload(rawValue: kind.rawValue) else {
      return .failed(.unavailable)
    }

    return await cache.change { [client, cache] session in
      let person = try cache.session.ownID
      _ = try await client.change(session, key: key) {
        try await $0.pickBuddy(
          headers: .init(idempotencyKey: $1),
          body: .json(.init(buddy: .init(kind: kind, name: name), personId: person))
        ).ok
      }
    }
  }

  /// The one they picked hears first, with no reason asked. The page then says who knows.
  func askForPerson(_ helperID: String, key: UUID) async -> MutationResult<SchoolAnswer<Void>> {
    await cache.change { [client, cache] session in
      let person = try cache.session.ownID
      _ = try await client.change(session, key: key) {
        try await $0.askForPerson(
          headers: .init(idempotencyKey: $1),
          body: .json(.init(personId: person, helperId: helperID))
        ).ok
      }
    }
  }
}

extension SchoolSessions {
  /// A student's session is one person's at one school.
  var ownID: String {
    get throws {
      guard let school = here.school else { throw CancellationError() }
      return school.personID
    }
  }
}

extension Optional {
  /// The same answer for what isn't there and what isn't theirs.
  func orNotFound() throws -> Wrapped {
    guard let self else { throw APIError.notFound }
    return self
  }
}
