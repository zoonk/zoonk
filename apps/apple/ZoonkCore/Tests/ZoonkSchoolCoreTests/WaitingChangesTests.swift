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

  @Test(arguments: WayOut.allCases)
  func itsNobodysButWhoseItIsAndIsSentOnceTheyreBack(how: WayOut) async throws {
    let app = try await open("grace")
    school.failure = APIError.network
    app.take("3A", "Ana")

    switch how {
    case .logsOut: app.sessions.signOut(try #require(app.sessions.current))
    case .studentTakesIt: app.sessions.signOutEveryone()
    case .schoolEndsIt:
      await app.sessions.expire(try #require(app.sessions.authenticatedSession))
    }

    school.failure = nil
    try await app.signIn("henry")
    await app.settle()
    #expect(app.places.isEmpty)
    #expect(school.saved.isEmpty)

    let again = await reopen()
    try await again.signIn("grace")
    #expect(again.places == ["3A"])
    await again.waiting.sendAll()
    await again.waiting.sendAll()
    #expect(school.saved.map(\.away) == [["Ana"]])
  }

  enum WayOut: CaseIterable { case logsOut, studentTakesIt, schoolEndsIt }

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
  }

  @Test func whatTheSchoolTurnedDownWithNobodyLookingIsSaidWhenTheyreBack() async throws {
    let app = try await open("grace")
    school.failure = APIError.notFound
    app.take("3A")
    await app.settle()
    app.sessions.signOut(try #require(app.sessions.current))
    app.kept.forgetCopies(exceptOf: [])
    await app.settle()

    let again = await reopen()
    try await again.signIn("henry")
    #expect(again.waiting.refused.isEmpty)
    try await again.signIn("grace")
    let refused = try #require(again.waiting.refused.first)
    #expect(refused.place == "3A")
    again.waiting.acknowledge(refused)
    await again.settle()
    #expect(await reopen().waiting.refused.isEmpty)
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
    var heard: [(isWaiting: Bool, tries: Int)] = []
    app.waiting.whenWaiting = { [school] in heard.append((isWaiting: $0, tries: school.tries)) }
    school.failure = APIError.network
    app.take("3A")
    await app.waiting.sendAll()
    // Asked for before the first request too, since the system may stop the app during it.
    #expect(heard.first?.isWaiting == true)
    #expect(heard.first?.tries == 0)
    #expect(heard.last?.isWaiting == true)

    school.failure = nil
    await app.waiting.sendAll()
    #expect(heard.last?.isWaiting == false)
  }

  /// After a restart nothing on the device opens until its first unlock.
  @Test func whatCouldntBeReadAtFirstIsSentOnceItCan() async throws {
    let first = try await open("grace")
    school.failure = APIError.network
    first.take("3A", "Ana")
    await first.settle()

    await files.lock(true)
    school.failure = nil
    let again = await reopen()
    var isWoken = false
    again.waiting.whenWaiting = { isWoken = $0 }
    await again.waiting.sendAll()
    #expect(school.saved.isEmpty)
    #expect(isWoken)

    await files.lock(false)
    await again.waiting.sendAll()
    #expect(school.saved.map(\.away) == [["Ana"]])
    #expect(!isWoken)
  }

  /// The system gives an app that was just left a moment, and stops one that doesn't let go.
  @Test func whoeverCantWaitAnyLongerIsLetGoWhileTheRoundGoesOn() async throws {
    let app = try await open("grace")
    school.isHeld = true
    app.take("3A", "Ana")
    let asked = Task { await app.waiting.sendAll() }
    while school.tries == 0 { await Task.yield() }
    asked.cancel()
    await asked.value
    #expect(school.saved.isEmpty)

    school.isHeld = false
    await app.waiting.sendAll()
    #expect(school.saved.map(\.away) == [["Ana"]])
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
  private struct Locked: Error {}

  private var files: [String: Data] = [:]
  private var isLocked = false

  var names: Set<String> { Set(files.keys) }

  func lock(_ isLocked: Bool) { self.isLocked = isLocked }
  func readAll(prefix: String) throws -> [String: Data] {
    if isLocked { throw Locked() }
    return files.filter { $0.key.hasPrefix(prefix) }
  }
  func write(_ content: Data, as name: String) { files[name] = content }
  func delete(_ name: String) { files[name] = nil }
}
