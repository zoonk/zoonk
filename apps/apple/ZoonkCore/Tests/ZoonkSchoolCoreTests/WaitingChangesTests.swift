import CryptoKit
import Foundation
import Testing
import ZoonkCore
import ZoonkSchoolCore

/// A teacher's day in a room with no signal: what's lost or saved twice here is a class's record.
@MainActor
struct WaitingChangesTests {
  private let school = School()
  private let files = MemoryFiles()
  private let store = PeopleHereInMemory()
  private let api = SessionAPI()
  private let clock = Clock()

  init() {
    api.people = [
      "grace": SchoolPerson(kind: .adult, accountID: "grace", name: "Grace", schools: []),
      "henry": SchoolPerson(kind: .adult, accountID: "henry", name: "Henry", schools: []),
      "mara": .family("mara"),
    ]
  }

  @Test func aDayWithNoSignalIsSavedOnceAfterTheDeviceRestarts() async throws {
    let first = try await open("grace")
    school.failure = APIError.network
    first.take("3A", "Ana")
    first.take("4B")
    await first.settle()

    let again = await reopen()
    #expect(again.places == ["3A", "4B"])
    school.failure = nil
    await again.waiting.sendAll()
    await again.waiting.sendAll()
    #expect(school.saved.map(\.away) == [["Ana"], []])
    await again.settle()
    #expect(await files.names.isEmpty)
  }

  @Test func anAnswerToWhatWasSaidBeforeChangesNothingOfWhatsSaidNow() async throws {
    let app = try await open("grace")
    school.isHeld = true
    app.take("3A", "Ana")
    while school.tries == 0 { await Task.yield() }
    let first = app.waiting.own(school).map(\.key)
    app.take("3A", "Ana", "Bo")
    #expect(app.waiting.own(school).map(\.key) != first)

    school.isHeld = false
    await app.waiting.sendAll()
    #expect(school.saved.last?.away == ["Ana", "Bo"])
    #expect(app.places.isEmpty)
  }

  @Test func itsNobodysButWhoseItIsAndWaitsForThemUnlessTheySignOut() async throws {
    let app = try await open("grace")
    school.failure = APIError.network
    app.take("3A", "Ana")

    // The school ends her session, and another teacher signs in on the same device.
    await app.sessions.expire(try #require(app.sessions.authenticatedSession))
    try await app.signIn("henry")
    school.failure = nil
    await app.waiting.sendAll()
    #expect(app.places.isEmpty)
    #expect(school.saved.isEmpty)

    try await app.signIn("grace")
    #expect(app.places == ["3A"])
    await app.waiting.sendAll()
    #expect(school.saved.count == 1)

    school.failure = APIError.network
    app.take("4B")
    app.sessions.signOut(try #require(app.sessions.current))
    await app.settle()
    #expect(await files.names.isEmpty)
  }

  @Test func aStudentWhoTakesTheTabletLeavesItsTeachersWorkForThem() async throws {
    let app = try await open("grace")
    school.failure = APIError.network
    app.take("3A")
    app.sessions.signOutEveryone()
    #expect(app.places.isEmpty)
    try await app.signIn("grace")
    #expect(app.places == ["3A"])
  }

  @Test func twoPeopleOnOneDeviceEachSeeOnlyTheirOwnAndBothAreSent() async throws {
    let app = try await open("grace")
    school.failure = APIError.network
    app.take("3A")
    try await app.signIn("mara")
    #expect(app.places.isEmpty)

    school.failure = nil
    await app.waiting.sendAll()
    #expect(school.saved.count == 1)
  }

  @Test func oneTheSchoolTurnsDownIsSaidAndOneItCantAnswerNeverHoldsTheRest() async throws {
    let app = try await open("grace")
    school.failures = ["3A": APIError.unavailable, "4B": APIError.notFound]
    app.take("3A")
    app.take("4B")
    app.take("5C")
    await app.waiting.sendAll()

    #expect(app.places == ["3A"])
    #expect(school.saved.count == 1)
    let refused = try #require(app.waiting.refused.first)
    #expect(refused.place == "4B")
    app.waiting.acknowledge(refused)
    #expect(app.waiting.refused.isEmpty)
  }

  @Test(arguments: [
    (SchoolRefusal(code: "REFUSED", reason: "yearClosed"), true),
    (SchoolRefusal(code: "PLAN_ENDED"), true),
    (SchoolRefusal(code: "VALIDATION_ERROR"), true),
    (SchoolRefusal(code: "REFUSED", reason: "otherPerson"), false),
    (SchoolRefusal(code: "TOO_MANY_TRIES"), false),
  ])
  func onlyAFinalNoEndsAChange(refusal: SchoolRefusal, isFinal: Bool) async throws {
    let app = try await open("grace")
    school.failure = refusal
    app.take("3A")
    await app.waiting.sendAll()
    #expect(app.places.isEmpty == isFinal)
    #expect(app.waiting.refused.isEmpty != isFinal)
  }

  @Test func oneWithTheOfficeIsSaved() async throws {
    let app = try await open("grace")
    school.failure = HeldForOffice()
    app.take("3A")
    await app.waiting.sendAll()
    #expect(app.places.isEmpty)
    #expect(app.waiting.refused.isEmpty)
  }

  @Test func withTheLineDownOnlyOneIsTried() async throws {
    let app = try await open("grace")
    school.failure = APIError.network
    app.take("3A")
    app.take("4B")
    await app.waiting.sendAll()
    school.tries = 0
    await app.waiting.sendAll()
    #expect(school.tries == 1)
    #expect(app.waiting.own.map(\.wasTried) == [true, false])
  }

  @Test func oneThatAsksItsPersonSomethingStaysUntilTheySayIt() async throws {
    let app = try await open("grace")
    school.asks = true
    app.take("3A", "Ana")
    await app.waiting.sendAll()
    await app.waiting.sendAll()
    #expect(school.tries == 1)
    #expect(!app.waiting.hasSomethingToSend)

    school.asks = false
    app.waiting.put(school, place: "3A", label: "3A") { before in
      Marks(away: (before?.content.away ?? []) + (before?.content.theirs ?? []))
    }
    await app.waiting.sendAll()
    #expect(school.saved.map(\.away) == [["Ana", "Bo"]])
  }

  @Test func whatTheSchoolTurnedDownIsSaidOnlyToWhoeverDidIt() async throws {
    let app = try await open("grace")
    let grace = try #require(app.sessions.current)
    school.failure = APIError.notFound
    app.take("3A")
    try await app.signIn("mara")
    await app.waiting.sendAll()
    #expect(app.waiting.refused.isEmpty)
    app.sessions.open(school: "", as: grace)
    #expect(app.waiting.refused.map(\.place) == ["3A"])

    app.sessions.signOut(grace)
    try await app.signIn("grace")
    #expect(app.waiting.refused.isEmpty)
  }

  @Test func whoeverSignsOutWhileTheDiskIsReadLeavesNothing() async throws {
    let first = try await open("grace")
    school.failure = APIError.network
    first.take("3A")
    await first.settle()

    let again = makeApp()
    await files.hold()
    async let loaded: Void = again.waiting.load()
    while await !files.isAsked { await Task.yield() }
    again.take("4B")
    again.sessions.signOut(try #require(again.sessions.current))
    await files.release()
    await loaded
    try await again.signIn("grace")
    await again.settle()
    #expect(again.places.isEmpty)
    #expect(await files.names.isEmpty)
  }

  @Test func afterTwoDaysTheDeviceKeepsNothing() async throws {
    let app = try await open("grace")
    school.failure = APIError.network
    app.take("3A")
    await app.settle()

    clock.now.addTimeInterval(2 * 24 * 60 * 60)
    #expect(await reopen().places.isEmpty)
    #expect(await files.names.isEmpty)
  }

  @Test func theAppIsWokenOnlyWhileSomethingWaits() async throws {
    let app = try await open("grace")
    var heard: [Bool] = []
    app.waiting.whenWaiting = { heard.append($0) }
    school.failure = APIError.network
    app.take("3A")
    await app.waiting.sendAll()
    school.failure = nil
    await app.waiting.sendAll()
    #expect(heard == [true, false])
  }

  private func open(_ token: String) async throws -> OpenApp {
    let app = await reopen()
    try await app.signIn(token)
    return app
  }

  /// The app opened on the same device each time.
  private func reopen() async -> OpenApp {
    let app = makeApp()
    await app.waiting.load()
    return app
  }

  private func makeApp() -> OpenApp {
    let sessions = SchoolSessions(api: api, store: store)
    let kept = KeptThings(files: files, now: { [clock] in clock.now })
    let waiting = WaitingChanges(
      kinds: [school], kept: kept, sessions: sessions, now: { [clock] in clock.tick() })
    return OpenApp(school: school, sessions: sessions, kept: kept, waiting: waiting)
  }
}

struct SealedFolderTests {
  private let folder = FileManager.default.temporaryDirectory.appending(path: UUID().uuidString)

  @Test func onlyItsKeyOpensWhatsKeptAndNoFilePassesForAnother() async throws {
    defer { try? FileManager.default.removeItem(at: folder) }
    let keys = OneKey()
    let kept = SealedFolder(folder: folder, keys: keys)
    let ana = Data("Ana is away".utf8)
    try await kept.write(ana, as: "roll:3A")
    try await kept.write(Data("Bo".utf8), as: "roll:4B")
    let onDisk = try Data(contentsOf: folder.appending(path: "roll:3A"))
    #expect(onDisk.range(of: Data("Ana".utf8)) == nil)
    #expect(
      try await SealedFolder(folder: folder, keys: keys).readAll(prefix: "roll:3")["roll:3A"] == ana
    )

    try onDisk.write(to: folder.appending(path: "roll:5C"))
    #expect(try await kept.readAll(prefix: "roll:").keys.sorted() == ["roll:3A", "roll:4B"])

    #expect(try await SealedFolder(folder: folder, keys: OneKey()).readAll(prefix: "").isEmpty)
    #expect(try FileManager.default.contentsOfDirectory(atPath: folder.path).isEmpty)
  }

  @Test func whatALockedDeviceCantOpenStays() async throws {
    defer { try? FileManager.default.removeItem(at: folder) }
    let keys = OneKey()
    try await SealedFolder(folder: folder, keys: keys).write(Data("Ana".utf8), as: "roll:3A")
    await #expect(throws: LockedKey.Locked.self) {
      try await SealedFolder(folder: folder, keys: LockedKey()).readAll(prefix: "")
    }
    #expect(try await SealedFolder(folder: folder, keys: keys).readAll(prefix: "").count == 1)
  }
}

private struct OneKey: SealKeyStoring {
  let key = SymmetricKey(size: .bits256)
  func open() -> SymmetricKey { key }
}

private struct LockedKey: SealKeyStoring {
  struct Locked: Error {}
  func open() throws -> SymmetricKey { throw Locked() }
}

@MainActor
private struct OpenApp {
  let school: School
  let sessions: SchoolSessions
  let kept: KeptThings
  let waiting: WaitingChanges

  var places: [String] { waiting.own.map(\.place) }

  func signIn(_ token: String) async throws {
    try await sessions.open(
      NewSchoolSession(token: token, door: token == "mara" ? .school : .account))
  }

  func take(_ place: String, _ away: String...) {
    waiting.put(school, place: place, label: place) { _ in Marks(away: away) }
  }

  /// Once what was said is on the disk.
  func settle() async {
    await waiting.sendAll()
    await kept.settle()
  }
}

private struct Marks: Codable, Sendable {
  let away: [String]
  var theirs: [String]?
}

@MainActor
private final class Clock {
  var now = Date(timeIntervalSince1970: 1_000_000)

  /// Nobody says two things in the same instant.
  func tick() -> Date {
    now.addTimeInterval(1)
    return now
  }
}

/// The school, which may be out of reach.
@MainActor
private final class School: WaitingKind {
  let name = "marks"
  private(set) var saved: [Marks] = []
  var tries = 0
  var failure: (any Error)?
  var failures: [String: any Error] = [:]
  var asks = false
  var isHeld = false

  func isReady(_ content: Marks) -> Bool { content.theirs == nil }

  func send(_ waiting: Waiting<Marks>, as session: AuthenticatedSession) async throws -> Sent<Marks>
  {
    tries += 1
    while isHeld { await Task.yield() }
    if let failure = failure ?? failures[waiting.place] { throw failure }
    if asks { return .asks(Marks(away: waiting.content.away, theirs: ["Bo"])) }
    saved.append(waiting.content)
    return .saved
  }
}

actor MemoryFiles: KeptFiles {
  private var files: [String: Data] = [:]

  private var isHeld = false
  private(set) var isAsked = false

  var names: Set<String> { Set(files.keys) }

  func readAll(prefix: String) async -> [String: Data] {
    let found = files.filter { $0.key.hasPrefix(prefix) }
    isAsked = true
    while isHeld { await Task.yield() }
    return found
  }

  /// A disk that takes its time.
  func hold() {
    isHeld = true
    isAsked = false
  }

  func release() { isHeld = false }
  func write(_ content: Data, as name: String) { files[name] = content }
  func delete(_ name: String) { files[name] = nil }
}
