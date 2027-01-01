import Foundation
import ZoonkSchoolsAPI

struct LiveSchoolSessionAPI: SchoolSessionAPI {
  let client: SchoolsClient

  func whoAmI(_ session: AuthenticatedSession) async throws -> SchoolPerson {
    SchoolPerson(
      try await client.ask(session) { try await $0.whoAmI(body: .json(.init())).ok.body.json.data })
  }

  func leave(_ session: AuthenticatedSession) async throws {
    switch session.door {
    case .account: _ = try await client.ask(session) { try await $0.deleteCurrentSession() }
    // Nobody signed in with it.
    case .message: break
    case .school:
      _ = try await client.ask(session) { try await $0.leaveDevice(body: .json(.init())) }
    }
  }

  func leaveEverywhere(_ session: AuthenticatedSession) async throws {
    _ = try await client.ask(session) { try await $0.signOutEverywhere(body: .json(.init())).ok }
  }
}

extension SchoolPerson {
  init(_ who: ZoonkSchoolsAPI.Components.Schemas.WhoAmIOutput) {
    self.init(
      kind: Kind(rawValue: who.kind.rawValue) ?? .unknown, accountID: who.accountId,
      email: who.email, name: who.name, age: who.age,
      buddy: who.buddy.map { Buddy(kind: $0.value1.kind.rawValue, name: $0.value1.name) },
      schools: who.schools.map(SchoolHere.init))
  }
}

extension SchoolHere {
  fileprivate init(
    _ school: ZoonkSchoolsAPI.Components.Schemas.WhoAmIOutput.SchoolsPayloadPayload
  ) {
    self.init(
      id: school.id, name: school.name, personID: school.personId, color: school.color,
      crestURL: school.crestUrl.flatMap(URL.init), isFamily: school.isFamily,
      isTown: school.kind == .network, isSolo: school.kind == .solo, hasLessons: school.hasLessons,
      keepsRecords: school.keepsRecords, place: school.place,
      roles: school.roles.map { Role(name: $0.name, role: $0.role) }, timeZone: school.timeZone,
      areas: school.areas.additionalProperties.compactMapValues { Access(rawValue: $0.rawValue) })
  }
}
