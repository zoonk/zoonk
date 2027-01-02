import Foundation
import ZoonkSchoolsAPI

struct LiveWaysIn: WaysIn {
  let client: SchoolsClient

  func sendEmailCode(to email: String) async throws {
    _ = try await client.ask(nil) {
      try await $0.createEmailSignInCode(body: .json(.init(email: email))).noContent
    }
  }

  func account(email: String, code: String) async throws -> NewSchoolSession {
    let token = try await client.ask(nil) {
      try await $0.createEmailCodeSession(body: .json(.init(code: code, email: email)))
        .ok.body.json.token
    }

    return NewSchoolSession(token: token, door: .account)
  }

  func findClass(_ code: String) async throws -> ClassNumbers {
    let found = try await client.ask(nil) {
      try await $0.findClass(body: .json(.init(code: code))).ok.body.json.data
    }

    return ClassNumbers(
      code: found.code, name: found.name, hasEmails: found.hasEmails,
      students: found.numbers.map {
        .init(number: $0.number, way: $0.way == .pictures ? .pictures : .card)
      },
      school: .init(
        name: found.school.name, color: found.school.color,
        crestURL: found.school.crestUrl.flatMap(URL.init)))
  }

  func student(classCode: String, number: Int, given: String, isShared: Bool?) async throws
    -> NewSchoolSession
  {
    let started = try await client.ask(nil) {
      try await $0.signInWithPictures(
        body: .json(
          .init(
            classCode: classCode, given: given, isSharedDevice: isShared, number: number))
      ).ok.body.json.data
    }

    return NewSchoolSession(
      token: started.token, door: .school, endsAt: started.endsAt,
      sharedByClass: isShared == false ? nil : classCode)
  }

  func card(_ link: String, isShared: Bool?) async throws -> NewSchoolSession {
    let started = try await client.ask(nil) {
      try await $0.signInWithScan(body: .json(.init(isSharedDevice: isShared, link: link)))
        .ok.body.json.data
    }

    return NewSchoolSession(
      token: started.token, door: .school, endsAt: started.endsAt,
      sharedByClass: isShared == false ? nil : started.classCode)
  }

  func sendStudentCode(to email: StudentEmail) async throws {
    _ = try await client.ask(nil) {
      try await $0.askForStudentCode(
        body: .json(
          .init(address: email.address, attemptId: email.attempt.uuidString.lowercased()))
      ).ok
    }
  }

  func student(_ email: StudentEmail, code: String, isShared: Bool?, schoolId: String?) async throws
    -> StudentAnswer
  {
    let answer = try await client.ask(nil) {
      try await $0.signInStudentByEmail(
        body: .json(
          .init(
            address: email.address, attemptId: email.attempt.uuidString.lowercased(), code: code,
            isSharedDevice: isShared, schoolId: schoolId))
      ).ok.body.json.data
    }

    if let started = answer.session?.value1 {
      return .started(
        NewSchoolSession(token: started.token, door: .school, endsAt: started.endsAt))
    }

    return .pickSchool(
      answer.schools.map {
        .init(
          id: $0.id,
          school: .init(
            name: $0.name, color: $0.color, crestURL: $0.crestUrl.flatMap(URL.init)))
      })
  }

  func familyCodeReachesPhones() async throws -> Bool {
    try await client.ask(nil) {
      try await $0.seeFamilyDoor(body: .json(.init())).ok.body.json.data.takesPhones
    }
  }

  func sendFamilyCode(to address: FamilyAddress) async throws -> String? {
    switch address {
    case .link(let link):
      return try await client.ask(nil) {
        try await $0.askForFamilyCode(body: .json(.init(link: link))).ok.body.json.data.sentTo
      }
    case .typed(let typed, let attempt):
      _ = try await client.ask(nil) {
        try await $0.askForCodeByAddress(
          body: .json(.init(address: typed, attemptId: attempt.uuidString.lowercased()))
        ).ok
      }
      return nil
    }
  }

  func family(
    _ address: FamilyAddress, code: String, as session: AuthenticatedSession?, joinsAccount: Bool
  ) async throws -> NewSchoolSession? {
    let started =
      switch address {
      case .link(let link):
        try await client.ask(session) {
          try await $0.signInFamily(
            body: .json(.init(code: code, joinsAccount: joinsAccount, link: link))
          ).ok.body.json.data.session?.value1
        }
      case .typed(let typed, let attempt):
        try await client.ask(session) {
          try await $0.signInFamilyByAddress(
            body: .json(
              .init(
                address: typed, attemptId: attempt.uuidString.lowercased(), code: code,
                joinsAccount: joinsAccount))
          ).ok.body.json.data.session?.value1
        }
      }

    return started.map {
      NewSchoolSession(token: $0.token, door: .school, endsAt: $0.endsAt)
    }
  }
}
