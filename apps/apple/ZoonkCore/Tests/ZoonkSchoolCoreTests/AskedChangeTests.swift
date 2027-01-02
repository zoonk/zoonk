import Foundation
import Testing
import ZoonkCore
import ZoonkSchoolCore

@MainActor
struct AskedChangeTests {
  /// Two children of one class have the same homework, on one tablet.
  @Test func whatOneChildLeftOnItsWayIsNeverSentAsTheNext() async throws {
    let sessions = SchoolSessions(api: Children(), store: PeopleHereInMemory())
    let cache = SessionCache(session: sessions)
    try await sessions.open(NewSchoolSession(token: "ana", door: .school))
    let ana = sessions.authenticatedSession
    var sentAs: [String] = []
    try await cache.changed(as: ana) { sentAs.append($0.bearerToken) }

    try await sessions.open(NewSchoolSession(token: "ben", door: .school))
    await #expect(throws: CancellationError.self) {
      try await cache.changed(as: ana) { sentAs.append($0.bearerToken) }
    }
    #expect(sentAs == ["ana"])
  }
}

private struct Children: SchoolSessionAPI {
  func whoAmI(_ session: AuthenticatedSession) async throws -> SchoolPerson {
    SchoolPerson(kind: .student, name: session.bearerToken, schools: [])
  }

  func leave(_ session: AuthenticatedSession) async throws {}
  func leaveEverywhere(_ session: AuthenticatedSession) async throws {}
}
