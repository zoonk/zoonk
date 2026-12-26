import Foundation
import Testing
import ZoonkCore
import ZoonkSchoolCore

/// Children pass one tablet around, so what a session leaves behind is another child's to see.
@MainActor
struct SchoolSessionsTests {
  private let api = SessionAPI()
  private let store = PeopleHereInMemory()

  @Test func aChildIsAloneOnADevice() async throws {
    let sessions = SchoolSessions(api: api, store: store)
    var left: [String] = []
    sessions.whenLeft { left.append($0.token) }
    api.people = ["teacher": .teacher, "ana": .student("ana"), "leo": .student("leo")]

    try await sessions.open(NewSchoolSession(token: "teacher", door: .account))
    try await sessions.open(NewSchoolSession(token: "ana", door: .school, sharedByClass: "6A"))
    try await sessions.open(NewSchoolSession(token: "leo", door: .school, sharedByClass: "6A"))

    #expect(sessions.here.people.map(\.token) == ["leo"])
    #expect(left == ["teacher", "ana"])
    await api.waitUntilLeft("teacher")
    await api.waitUntilLeft("ana")
    #expect(sessions.here.classCodes == ["6A"])
    #expect(store.here == sessions.here)
  }

  @Test func aParentOfTwoSchoolsHoldsBothAndSwitches() async throws {
    let sessions = SchoolSessions(api: api, store: store)
    api.people = ["one": .family("one"), "two": .family("two"), "again": .family("one")]
    try await sessions.open(NewSchoolSession(token: "one", door: .school))
    try await sessions.open(NewSchoolSession(token: "two", door: .school))

    #expect(sessions.here.school?.id == "school-two")
    let first = try #require(sessions.here.people.first)
    sessions.open(school: "school-one", as: first)
    #expect(sessions.authenticatedSession?.bearerToken == "one")

    // The same family's new session takes the old one's place.
    try await sessions.open(NewSchoolSession(token: "again", door: .school))
    #expect(sessions.here.people.map(\.token) == ["two", "again"])
  }

  @Test func aSessionTheSchoolEndedClosesTheAppAndOneWithNoSignalStays() async throws {
    let sessions = SchoolSessions(api: api, store: store)
    var left: [String] = []
    sessions.whenLeft { left.append($0.token) }
    api.people = ["ana": .student("ana")]
    try await sessions.open(NewSchoolSession(token: "ana", door: .school))

    api.failure = .network
    await sessions.askAgain()
    #expect(sessions.current?.token == "ana")

    api.failure = .unauthorized
    await sessions.askAgain()
    #expect(sessions.current == nil)
    #expect(left == ["ana"])
    #expect(store.here?.people.isEmpty == true)
  }

  @Test func aSessionPastItsLastMinuteIsGoneBeforeAnythingDraws() async throws {
    let start = Date(timeIntervalSince1970: 1_000)
    api.people = ["ana": .student("ana")]
    let sessions = SchoolSessions(api: api, store: store, now: { start })
    try await sessions.open(
      NewSchoolSession(token: "ana", door: .school, endsAt: start.addingTimeInterval(60)))

    let kept = SchoolSessions(api: api, store: store, now: { start.addingTimeInterval(59) })
    #expect(kept.current?.token == "ana")
    let ended = SchoolSessions(api: api, store: store, now: { start.addingTimeInterval(60) })
    #expect(ended.current == nil)
    #expect(store.here?.people.isEmpty == true)
  }

  @Test func aChildWhoLeftIsNeverOpenedAgainWhenTheDeviceCantKeepIt() async throws {
    let store = FullStore()
    let sessions = SchoolSessions(api: api, store: store)
    api.people = ["ana": .student("ana")]
    try await sessions.open(NewSchoolSession(token: "ana", door: .school))

    store.isFull = true
    sessions.signOut(try #require(sessions.current))
    #expect(SchoolSessions(api: api, store: store).current == nil)

    // Neither written nor cleared, it's tried again on the next return.
    store.isFull = false
    try await sessions.open(NewSchoolSession(token: "ana", door: .school))
    store.isFull = true
    store.isLocked = true
    sessions.signOut(try #require(sessions.current))
    store.isFull = false
    store.isLocked = false
    await sessions.askAgain()
    #expect(SchoolSessions(api: api, store: store).current == nil)
  }

  /// The system may start the app after a restart, before anybody unlocked the device.
  @Test func whoeverWasHereIsStillHereOnceTheDeviceIsUnlocked() async throws {
    let store = FullStore()
    api.people = ["teacher": .teacher]
    try await SchoolSessions(api: api, store: store)
      .open(NewSchoolSession(token: "teacher", door: .account))

    store.isUnopened = true
    let sessions = SchoolSessions(api: api, store: store)
    #expect(sessions.isUnread)
    sessions.readAgain()
    #expect(sessions.isUnread)

    store.isUnopened = false
    api.failure = .network
    await sessions.askAgain()
    #expect(sessions.current?.token == "teacher")
    #expect(!sessions.isUnread)
  }

  @Test func aDeviceThatNeverSaysWhoWasHereAsksThemToComeIn() async {
    let store = FullStore()
    store.isUnopened = true
    let sessions = SchoolSessions(api: api, store: store)
    await sessions.askAgain()
    #expect(!sessions.isUnread)
    #expect(sessions.current == nil)
  }

  @Test func aSessionNobodyOpenedIsGivenBack() async {
    let sessions = SchoolSessions(api: api, store: store)
    api.failure = .network

    await #expect(throws: APIError.network) {
      try await sessions.open(NewSchoolSession(token: "ana", door: .school))
    }

    await api.waitUntilLeft("ana")
    #expect(sessions.current == nil)
  }

  @Test func nobodyLeavesEveryDeviceBeforeTheSchoolHeardIt() async throws {
    let sessions = SchoolSessions(api: api, store: store)
    api.people = ["teacher": .teacher]
    try await sessions.open(NewSchoolSession(token: "teacher", door: .account))
    let teacher = try #require(sessions.current)

    api.failure = .network
    await #expect(throws: APIError.network) { try await sessions.signOutEverywhere(teacher) }
    #expect(sessions.current == teacher)

    // Another device ended this session first.
    api.failure = .unauthorized
    try await sessions.signOutEverywhere(teacher)
    #expect(sessions.current == nil)
  }

  @Test func whatTheSchoolChangedShowsOnReturn() async throws {
    let sessions = SchoolSessions(api: api, store: store)
    api.people = ["teacher": .teacher]
    try await sessions.open(NewSchoolSession(token: "teacher", door: .account))
    let id = sessions.current?.id

    api.people["teacher"] = SchoolPerson(kind: .adult, name: "Grace Lin", schools: [])
    await sessions.askAgain()

    #expect(sessions.current?.who.schools.isEmpty == true)
    #expect(sessions.current?.id == id)
  }
}

@MainActor
struct SchoolAnswerTests {
  @Test func aRefusalAndAChangeHeldForTheOfficeAreAnswers() async throws {
    let api = SessionAPI()
    api.people = ["teacher": .teacher]
    let sessions = SchoolSessions(api: api, store: PeopleHereInMemory())
    try await sessions.open(NewSchoolSession(token: "teacher", door: .account))
    let cache = SessionCache(session: sessions)
    let refusal = SchoolRefusal(code: "REFUSED", reason: "yearClosed")

    let refused = await cache.change { _ -> Int in throw refusal }
    let held = await cache.change { _ -> Int in throw HeldForOffice() }

    guard case .done(.refused(refusal)) = refused, case .done(.held) = held else {
      Issue.record("A refusal and a held change reach the screen, not a failure")
      return
    }
  }

  @Test func aRefusalIsReadWhateverItsDetails() throws {
    let refused = try decode(
      #"{"error": {"code": "REFUSED", "details": {"reason": "adultSignedIn", "name": "Grace Lin"}, "message": ""}}"#
    )
    #expect(refused == SchoolRefusal(code: "REFUSED", reason: "adultSignedIn", name: "Grace Lin"))
    #expect(
      try decode(#"{"error": {"code": "NEW", "details": [1], "message": ""}}"#)
        == SchoolRefusal(code: "NEW"))
  }

  private func decode(_ json: String) throws -> SchoolRefusal {
    try JSONDecoder().decode(SchoolRefusal.self, from: Data(json.utf8))
  }
}

private final class FullStore: PeopleHereStoring {
  private struct Refused: Error {}

  var isFull = false
  var isLocked = false
  var isUnopened = false
  private var here: PeopleHere?

  func read() throws -> PeopleHere? {
    if isUnopened { throw Refused() }
    return here
  }

  func write(_ here: PeopleHere) throws {
    if isFull { throw Refused() }
    self.here = here
  }

  func clear() throws {
    if isLocked { throw Refused() }
    here = nil
  }
}

@MainActor
final class SessionAPI: SchoolSessionAPI {
  var people: [String: SchoolPerson] = [:]
  var failure: APIError?
  private var left: Set<String> = []

  func whoAmI(_ session: AuthenticatedSession) async throws -> SchoolPerson {
    if let failure { throw failure }
    guard let person = people[session.bearerToken] else { throw APIError.unauthorized }
    return person
  }

  func leave(_ session: AuthenticatedSession) async throws {
    left.insert(session.bearerToken)
  }

  func leaveEverywhere(_ session: AuthenticatedSession) async throws {
    if let failure { throw failure }
    left.insert(session.bearerToken)
  }

  func waitUntilLeft(_ token: String) async {
    while !left.contains(token) { await Task.yield() }
  }
}

extension SchoolPerson {
  static let teacher = SchoolPerson(
    kind: .adult, accountID: "account", name: "Grace Lin", schools: [.named("riverbend")])

  static func student(_ name: String) -> SchoolPerson {
    SchoolPerson(kind: .student, name: name, schools: [.named("riverbend", person: name)])
  }

  static func family(_ name: String) -> SchoolPerson {
    SchoolPerson(kind: .family, name: name, schools: [.named("school-\(name)", person: name)])
  }
}

extension SchoolHere {
  static func named(_ id: String, person: String = "person") -> SchoolHere {
    SchoolHere(id: id, name: id, personID: person, place: "US-OR", timeZone: "America/Los_Angeles")
  }
}
