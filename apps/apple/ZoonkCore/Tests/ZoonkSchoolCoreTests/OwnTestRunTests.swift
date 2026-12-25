import Foundation
import Testing
import ZoonkCore
import ZoonkSchoolCore

/// A child's test in a room whose signal comes and goes: an answer lost or sent twice is their mark.
@MainActor
struct OwnTestRunTests {
  fileprivate typealias Run = OwnTestRun<String, Int>

  private let school = School()
  private let files = TestFiles()
  private let people = PeopleHereInMemory(
    PeopleHere(
      people: [
        PersonHere(
          id: UUID(), token: "ana", door: .school,
          who: SchoolPerson(
            kind: .student, name: "Ana",
            schools: [SchoolHere(id: "s", name: "S", personID: "ana", place: "us", timeZone: "UTC")]
          ))
      ]))

  init() {
    people.write(
      PeopleHere(people: people.here!.people, currentID: people.here!.people[0].id, schoolID: "s"))
  }

  @Test func answersGivenWithNoSignalReachTheSchoolOnceAfterTheAppWasClosed() async throws {
    let first = await open()
    school.isOffline = true
    first.run.say(0, isTyped: false)
    first.run.say(1, isTyped: false)
    first.run.goOn()
    first.run.say(0, isTyped: false)
    await first.waiting.sendAll()
    #expect(first.run.isUnsent)
    first.run.goOn()
    first.run.handIn()
    try await eventually { first.run.hasFailed }
    #expect(!first.run.isOver)
    await first.kept.settle()

    // Nothing to ask of the school yet, and the test goes on where it was.
    let again = await open()
    #expect(again.run.running?.answers == ["a": 1, "b": 0])
    #expect(again.run.running?.index == 2)
    school.isOffline = false
    await again.waiting.sendAll()
    #expect(school.said.map(\.answer) == [1, 0])
    #expect(!again.run.isUnsent)

    again.run.handIn()
    try await eventually { again.run.isOver }
    #expect(school.handedIn == 1)
  }

  @Test func halfANumberTypedIsNotSentUntilTheyPause() async throws {
    let app = await open(pause: { _ in try await Task.sleep(for: .milliseconds(40)) })
    app.run.say(1, isTyped: true)
    app.run.say(12, isTyped: true)
    #expect(app.waiting.own.isEmpty)
    try await eventually { !school.said.isEmpty }
    #expect(school.said.map(\.answer) == [12])
  }

  @Test func aNumberTheyClearIsTakenBackAndStaysSoWhenTheTestOpensAgain() async throws {
    let first = await open()
    first.run.say(nil, isTyped: true)
    first.run.goOn()
    #expect(first.waiting.own.isEmpty)
    first.run.say(12, isTyped: false)
    await first.waiting.sendAll()
    first.run.say(nil, isTyped: true)
    #expect(first.run.running?.answered == [false, false])
    first.run.close()
    await first.waiting.sendAll()
    #expect(school.said.map(\.answer) == [12, nil])
    await first.kept.settle()

    let again = await open()
    await again.run.take(school.test)
    #expect(again.run.running?.answers == [:])
  }

  @Test func theYearsFirstTestAsksItsNextQuestionFromTheAnswerAndWaitsForTheLine() async throws {
    school.isFirst = true
    let app = await open()
    app.run.goOn()
    #expect(!app.run.isMoving)
    app.run.say(0, isTyped: false)
    #expect(school.said.isEmpty)

    school.isOffline = true
    app.run.goOn()
    try await eventually { !app.run.isMoving }
    #expect(app.run.running?.question?.id == "a")
    #expect(app.run.isUnsent)

    school.isOffline = false
    app.run.goOn()
    try await eventually { !app.run.isMoving }
    #expect(app.run.running?.question?.id == "b")
    #expect(app.run.running?.asked == 1)
    #expect(school.said.map(\.answer) == [0])
  }

  @Test(arguments: [true, false], [true, false])
  func answersThatNeverGotThereAreToldOnceAndNeverCalledHandedIn(
    isRefused: Bool, isOnTheScreen: Bool
  ) async throws {
    let app = await open()
    school.isOffline = true
    app.run.say(0, isTyped: false)
    app.run.goOn()
    app.run.say(1, isTyped: false)
    await app.waiting.sendAll()
    if !isOnTheScreen { app.run.close() }

    school.isOffline = false
    if isRefused {
      school.refusal = SchoolRefusal(code: "REFUSED", reason: "yearClosed")
    } else {
      school.isOver = true
    }
    await app.waiting.sendAll()
    #expect(school.said.isEmpty)
    #expect(app.waiting.own.isEmpty)
    #expect(app.waiting.refused.map(\.label) == ["Planets"])
    #expect(app.run.isOver == isOnTheScreen)
    #expect(app.run.hasLost == isOnTheScreen)
  }

  @Test func theTimeTheSchoolGivesBackIsTheirsAndOnlyItsOwnEndHandsTheTestIn() async throws {
    // The tablet was closed in the middle, and the end it kept is long past.
    school.left = -300
    let app = await open()
    app.run.say(1, isTyped: false)
    school.left = 9 * 60
    app.run.timeUp()
    try await eventually { !app.run.isMoving }
    #expect(school.handedIn == 0)
    #expect(!app.run.isOver)
    #expect(try #require(app.run.left) > .seconds(8 * 60))

    school.left = 0
    app.run.timeUp()
    try await eventually { app.run.isOver }
    #expect(school.handedIn == 1)
    #expect(!app.run.hasLost)
  }

  @Test func withNoSignalAtTheEndTheTestWaitsForTheSchoolToSay() async throws {
    school.left = 0
    let app = await open()
    school.isOffline = true
    app.run.timeUp()
    try await eventually { !app.run.isMoving }
    #expect(!app.run.isOver)
    #expect(!app.run.hasFailed)
    #expect(school.handedIn == 0)
  }

  @Test func aTestOpenedAgainHasEveryAnswerTheyGave() async throws {
    let first = await open()
    first.run.say(1, isTyped: false)
    first.run.goOn()
    first.run.say(0, isTyped: false)
    await first.waiting.sendAll()
    first.run.close()
    await first.kept.settle()

    // It opens as it was when they began, and then the school says what it has.
    let again = await open()
    await again.run.take(school.test)
    #expect(again.run.running?.answers == ["a": 1, "b": 0])
    #expect(again.run.running?.index == 2)
  }

  @Test func whatTheSchoolSaysLaterNeverTakesWhatTheyAreDoing() async throws {
    let first = await open()
    first.run.say(1, isTyped: false)
    first.run.goOn()
    first.run.say(1, isTyped: false)
    await first.waiting.sendAll()
    await first.kept.settle()

    let again = await open()
    let read = school.test
    again.run.say(0, isTyped: false)
    await again.run.take(read)
    #expect(again.run.running?.answers == ["a": 0, "b": 1])
    #expect(again.run.running?.index == 0)
  }

  /// A tablet set to last year still shows the time that's really left.
  @Test func theTimeLeftIsTheSchoolsWhateverTheDevicesDateSays() {
    var running = ContinuousClock.now
    let clock = ServerClock(running: { running }, date: { .distantPast })
    #expect(clock.now == .distantPast)
    let noon = Date(timeIntervalSince1970: 1_800_000_000)
    clock.hear(noon)
    running += .seconds(60)
    #expect(clock.now == noon + 60)
    // One that took longer to arrive says less.
    clock.hear(noon + 55)
    #expect(clock.now == noon + 60)
  }

  @MainActor
  private struct App {
    let run: Run
    let waiting: WaitingChanges
    let kept: KeptThings
  }

  /// Opens the app on the test's page, on the same device each time.
  private func open(
    pause: @escaping (Duration) async throws -> Void = { try await Task.sleep(for: $0) }
  ) async -> App {
    let sessions = SchoolSessions(api: NoSessions(), store: people)
    let kept = KeptThings(files: files)
    let kind = TestAnswers<String, Int> { [school] said, key, _ in
      try school.answer(said, key)
    }
    let waiting = WaitingChanges(kinds: [kind], kept: kept, sessions: sessions)
    let run = Run(
      api: school, waiting: waiting, kind: kind, clock: ServerClock(), pause: pause)
    await run.take(school.began)
    return App(run: run, waiting: waiting, kept: kept)
  }
}

/// The school's side of one test: it keeps the time and the last thing said about each question.
@MainActor
private final class School: OwnTestAPI {
  var isFirst = false
  var isOffline = false
  var isOver = false
  /// In seconds. Nil for no clock.
  var left: TimeInterval?
  var refusal: SchoolRefusal?
  var handedIn = 0
  private(set) var said: [SaidOnTest<Int>] = []
  private var keys: Set<UUID> = []

  private let questions = ["a", "b"].map { AskedOnTest(id: $0, question: $0) }

  /// As it was read when they started it.
  var began: OwnTest<String, Int> { test(said: [:]) }

  /// As it's read now.
  var test: OwnTest<String, Int> {
    test(
      said: Dictionary(said.map { ($0.questionID, $0) }) { $1 }
        .compactMapValues { said in said.answer.map { ($0, said.at) } })
  }

  private var endsAt: Date? { left.map { .now + $0 } }

  private func test(said: [String: (answer: Int, at: Date?)]) -> OwnTest<String, Int> {
    OwnTest(
      state: .open, title: "Planets", total: 2, minutes: 30, isFirst: isFirst, isLarge: false,
      isAgain: false, seesResults: false,
      open: .init(
        workID: "work", questions: isFirst ? [questions[0]] : questions, said: said,
        endsAt: endsAt))
  }

  func answer(_ given: SaidOnTest<Int>, _ key: UUID) throws -> TestBeat<String> {
    if isOffline { throw APIError.network }
    if let refusal { throw refusal }
    if !isOver, keys.insert(key).inserted { said.append(given) }
    return TestBeat(
      isOver: isOver, endsAt: endsAt, now: .now,
      after: .next(isFirst && given.questionID == "a" ? questions[1] : nil))
  }

  func beat(_ workID: String) async throws -> TestBeat<String> {
    if isOffline { throw APIError.network }
    return TestBeat(isOver: isOver, endsAt: endsAt, now: .now)
  }

  func handIn(_ workID: String) async throws {
    if isOffline { throw APIError.network }
    handedIn += 1
  }
}

private struct NoSessions: SchoolSessionAPI {
  func whoAmI(_ session: AuthenticatedSession) async throws -> SchoolPerson {
    throw APIError.network
  }

  func leave(_ session: AuthenticatedSession) async throws {}
  func leaveEverywhere(_ session: AuthenticatedSession) async throws {}
}

private actor TestFiles: KeptFiles {
  private var files: [String: Data] = [:]

  func readAll(prefix: String) -> [String: Data] { files.filter { $0.key.hasPrefix(prefix) } }
  func write(_ content: Data, as name: String) { files[name] = content }
  func delete(_ name: String) { files[name] = nil }
}
