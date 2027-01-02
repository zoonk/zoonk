import Foundation
import Testing
import ZoonkCore
import ZoonkSchoolCore

/// A child signs in on a device somebody else just used, and a family from a link anybody may have
/// forwarded: who ends up signed in is what can go wrong.
@MainActor
struct EnterFlowTests {
  private let ways = FakeWays()
  private let api = FakePeople()

  @Test func aChildTapsTheirPicturesOnTheirClassesTablet() async throws {
    let flow = flow(sharedBy: ["6A"])
    try await until { flow.shownClass != nil }
    #expect(flow.root == .number)

    flow.pick(ClassNumbers.Student(number: 4, way: .pictures))
    for picture in ["sun", "cat", "boat", "moon"] { flow.tap(picture: picture) }
    try await until { api.sessions?.current != nil }

    // Their class shares this device, so nobody asks whose it is.
    #expect(ways.given == ["6A 4 sun cat boat moon true"])
    #expect(api.sessions?.current?.token == "student")
  }

  @Test func anOlderStudentSaysWhoseDeviceItIsOnce() async throws {
    let flow = flow()
    flow.go(.classCode)
    flow.check("K7M2QP")
    try await until { flow.step == .number }
    flow.pick(ClassNumbers.Student(number: 9, way: .card))
    ways.refusals = [SchoolRefusal(code: "REFUSED", reason: "askDevice")]
    flow.check("ABC123")
    try await until { flow.step == .device }

    flow.say(isShared: false)
    try await until { api.sessions?.current != nil }
    #expect(ways.given == ["6A 9 ABC123 nil", "6A 9 ABC123 false"])
  }

  @Test func goingBackDropsWhatWasAsked() async throws {
    let flow = flow(sharedBy: ["6A"])
    try await until { flow.shownClass != nil }
    flow.pick(ClassNumbers.Student(number: 4, way: .pictures))
    ways.isHeld = true
    for picture in ["sun", "cat", "boat", "moon"] { flow.tap(picture: picture) }
    try await until { ways.given.count == 1 }

    flow.show([])
    ways.isHeld = false
    try await until { api.left.contains("student") }
    #expect(api.sessions?.current == nil)
    #expect(!flow.isBusy)
  }

  @Test func aCardNeverEndsAnAdultsSessionBySurprise() async throws {
    let flow = flow()
    let sessions = try #require(api.sessions)
    try await sessions.open(NewSchoolSession(token: "teacher", door: .account))

    flow.open(.card("held"))
    #expect(flow.peopleHere == ["Grace Lin"])
    #expect(ways.given.isEmpty)
    #expect(flow.root == .card("held") && flow.path.isEmpty)
    #expect(sessions.current?.token == "teacher")

    flow.endEveryone()
    try await until { sessions.current?.token == "student" }
    #expect(sessions.here.people.count == 1)
  }

  @Test func whatOnlyATeacherCanFixSendsAChildToThem() async throws {
    let flow = flow(sharedBy: ["6A"])
    try await until { flow.shownClass != nil }
    flow.pick(ClassNumbers.Student(number: 4, way: .pictures))
    ways.refusals = [SchoolRefusal(code: "REFUSED", reason: "stopped")]
    for picture in ["sun", "cat", "boat", "moon"] { flow.tap(picture: picture) }
    try await until { flow.step == .askTeacher(schoolLeft: false) }
    // Back is for the next child.
    #expect(flow.path == [.askTeacher(schoolLeft: false)])
  }

  @Test func aStudentsOneCodeGoesWithTheSchoolTheyPickAndThenWithWhoseDeviceItIs() async throws {
    let flow = flow()
    let schools = ["one", "two"].map { StudentsSchool(id: $0, school: .init(name: $0)) }
    ways.schools = schools
    try await openStudentCode(flow)

    flow.check("246810")
    try await until { flow.step == .pickSchool(schools) }
    flow.pick(schoolId: "two")
    try await until { flow.step == .device }
    flow.say(isShared: false)
    try await until { api.sessions?.current?.token == "student" }
    #expect(ways.given == ["246810 nil nil", "246810 two nil", "246810 two false"])
  }

  @Test func aStudentsCodeThatEndedMeanwhileIsSentAgainToTheSameEmail() async throws {
    let flow = flow()
    let email = try await openStudentCode(flow)

    flow.check("246810")
    try await until { flow.step == .device }
    ways.refusals = [SchoolRefusal(code: "REFUSED", reason: "gone")]
    flow.say(isShared: false)
    try await until { flow.problem == .gone }
    #expect(flow.step == .studentCode(email))

    flow.sendAgain()
    try await until { ways.studentCodes.count == 2 }
    #expect(ways.studentCodes == [email, email])
  }

  @Test func aFamilyTypesTheirAddressAndTheCodeAndAWrongOneEmptiesTheBoxes() async throws {
    let flow = flow()
    flow.go(.familyAddress)
    flow.address = "(503) 555-0142"
    ways.refusals = [SchoolRefusal(code: "REFUSED", reason: "cantReach")]
    flow.sendFamilyCode()
    try await until { flow.problem == .phoneNotReached }

    flow.address = " Rosa@Example.com "
    flow.sendFamilyCode()
    try await until { if case .familyCode = flow.step { true } else { false } }
    ways.refusals = [SchoolRefusal(code: "REFUSED", reason: "wrong")]
    flow.code = "111111"
    flow.check("111111")
    #expect(flow.code.isEmpty)
    try await until { flow.problem == .wrong }

    flow.sendAgain()
    try await until { ways.codesSent.count == 3 }
    // The same try at getting in, so an earlier code still on its way works too.
    #expect(ways.codesSent[1] == ways.codesSent[2])
    try await until { !flow.isBusy }

    flow.check("123456")
    try await until { api.sessions?.current?.token == "family" }
  }

  @Test func anAdultSaysTheChildrenAreTheirsBeforeTheyJoinTheAccount() async throws {
    let flow = flow()
    let sessions = try await openFamilyLinkAsTeacher(flow)

    flow.joinAccount()
    try await until { flow.hasJoined }
    #expect(sessions.here.people.map(\.token) == ["teacher"])
  }

  @Test func somebodyElseAtThatSchoolLeavesBeforeTheFamilysPageOpens() async throws {
    let flow = flow()
    let sessions = try await openFamilyLinkAsTeacher(flow)

    ways.refusals = [SchoolRefusal(code: "REFUSED", reason: "otherPerson", name: "Grace Lin")]
    flow.joinAccount()
    let other = EnterStep.familyAccount(
      .link("held"), code: "123456", name: "Grace Lin", isOther: true)
    try await until { flow.step == other }
    // Nobody left yet, and back is the code, not the question they answered.
    #expect(sessions.current?.token == "teacher")
    #expect(flow.path.count == 2)

    flow.notMe()
    try await until { sessions.current?.token == "family" }
    #expect(sessions.here.people.count == 1)
  }

  @Test func onlyOurAddressesOpenAnything() throws {
    let held: [(String, SchoolLink?)] = [
      ("https://schools.zoonk.com/card#abc", .card("abc")),
      ("https://schools.zoonk.com/pt/m#abc.def", .message("abc.def")),
      ("https://schools.zoonk.com/card", nil), ("https://schools.zoonk.com/prices#abc", nil),
      ("tel:123#abc", nil),
    ]

    for (address, link) in held { #expect(SchoolLink(try #require(URL(string: address))) == link) }
  }

  private func flow(sharedBy codes: [String] = []) -> EnterFlow {
    let sessions = SchoolSessions(
      api: api, store: PeopleHereInMemory(PeopleHere(classCodes: codes)))
    api.sessions = sessions
    return EnterFlow(waysIn: ways, sessions: sessions)
  }

  /// An older student's email typed, and its code on the way.
  @discardableResult
  private func openStudentCode(_ flow: EnterFlow) async throws -> StudentEmail {
    flow.go(.studentEmail)
    flow.studentEmail = " ava@uni.example "
    flow.sendStudentCode()
    try await until { flow.step != .studentEmail && !flow.isBusy }
    let email = try #require(ways.studentCodes.first)
    #expect(email.address == "ava@uni.example")
    #expect(flow.step == .studentCode(email))
    return email
  }

  /// A family's link opened on a teacher's phone, its code typed, and now whose the children are.
  private func openFamilyLinkAsTeacher(_ flow: EnterFlow) async throws -> SchoolSessions {
    let sessions = try #require(api.sessions)
    try await sessions.open(NewSchoolSession(token: "teacher", door: .account))
    flow.open(.message("held"))
    flow.sendFamilyCode()
    try await until { flow.step == .familyCode(.link("held"), sentTo: "r…@example.com") }
    flow.check("123456")
    try await until {
      flow.step
        == .familyAccount(.link("held"), code: "123456", name: "Grace Lin", isOther: false)
    }
    return sessions
  }

  private func until(_ isTrue: () -> Bool) async throws {
    for _ in 0..<5_000 where !isTrue() { await Task.yield() }
    try #require(isTrue())
  }
}

@MainActor
private final class FakePeople: SchoolSessionAPI {
  var sessions: SchoolSessions?
  var left: Set<String> = []

  func whoAmI(_ session: AuthenticatedSession) async throws -> SchoolPerson {
    switch session.bearerToken {
    case "teacher": SchoolPerson(kind: .adult, name: "Grace Lin", schools: [])
    case "student": SchoolPerson(kind: .student, name: "Ana", schools: [])
    default: SchoolPerson(kind: .family, name: "Rosa", schools: [])
    }
  }

  func leaveEverywhere(_ session: AuthenticatedSession) async throws {}
  func leave(_ session: AuthenticatedSession) async throws { left.insert(session.bearerToken) }
}

@MainActor
private final class FakeWays: WaysIn {
  var refusals: [SchoolRefusal] = []
  var isHeld = false
  private(set) var given: [String] = []
  private(set) var codesSent: [FamilyAddress] = []

  private func answer<Value>(_ value: Value) async throws -> Value {
    while isHeld { await Task.yield() }
    if !refusals.isEmpty { throw refusals.removeFirst() }
    return value
  }

  func sendEmailCode(to email: String) async throws { try await answer(()) }

  func account(email: String, code: String) async throws -> NewSchoolSession {
    try await answer(NewSchoolSession(token: "teacher", door: .account))
  }

  func findClass(_ code: String) async throws -> ClassNumbers {
    ClassNumbers(
      code: "6A", name: "6A", hasEmails: false,
      students: [.init(number: 4, way: .pictures), .init(number: 9, way: .card)],
      school: .init(name: "Riverbend School"))
  }

  func student(classCode: String, number: Int, given: String, isShared: Bool?) async throws
    -> NewSchoolSession
  {
    self.given.append("\(classCode) \(number) \(given) \(isShared.map(String.init) ?? "nil")")
    return try await answer(NewSchoolSession(token: "student", door: .school))
  }

  func card(_ link: String, isShared: Bool?) async throws -> NewSchoolSession {
    given.append(link)
    return try await answer(NewSchoolSession(token: "student", door: .school))
  }

  var schools: [StudentsSchool] = []
  private(set) var studentCodes: [StudentEmail] = []

  func sendStudentCode(to email: StudentEmail) async throws {
    studentCodes.append(email)
    try await answer(())
  }

  func student(_ email: StudentEmail, code: String, isShared: Bool?, schoolId: String?) async throws
    -> StudentAnswer
  {
    given.append("\(code) \(schoolId ?? "nil") \(isShared.map(String.init) ?? "nil")")
    if schoolId == nil, !schools.isEmpty { return .pickSchool(schools) }
    if isShared == nil { throw SchoolRefusal(code: "REFUSED", reason: "askDevice") }
    return try await answer(.started(NewSchoolSession(token: "student", door: .school)))
  }

  func familyCodeReachesPhones() async throws -> Bool { false }

  func sendFamilyCode(to address: FamilyAddress) async throws -> String? {
    codesSent.append(address)
    try await answer(())
    if case .link = address { return "r…@example.com" }
    return nil
  }

  func family(
    _ address: FamilyAddress, code: String, as session: AuthenticatedSession?, joinsAccount: Bool
  ) async throws -> NewSchoolSession? {
    if session != nil, !joinsAccount {
      throw SchoolRefusal(code: "REFUSED", reason: "adultSignedIn", name: "Grace Lin")
    }

    return try await answer(
      joinsAccount ? nil : NewSchoolSession(token: "family", door: .school))
  }
}
