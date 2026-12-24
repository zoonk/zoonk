import Observation
import ZoonkSchoolsAPI

typealias TeacherToday = ZoonkSchoolsAPI.Components.Schemas.ListTodayOutput
typealias TeacherMeeting = TeacherToday.MeetingsPayloadPayload
typealias StudentToday = ZoonkSchoolsAPI.Components.Schemas.OpenMyDayOutput
typealias StudentItem = ZoonkSchoolsAPI.Components.Schemas.DayItem
typealias FamilyChild = ZoonkSchoolsAPI.Components.Schemas.ListChildrenOutputPayload

/// A family's day: their children, and whether a school waits for an answer.
struct FamilyToday: Equatable {
  let children: [FamilyChild]
  let hasQuestions: Bool
}

extension DataDomain {
  static let today = DataDomain.school("today")
}

/// One read for each kind of Today. Whoever is signed in has one or, a parent who teaches, two.
@MainActor
@Observable
final class TodayStore {
  let teacher: Resource<TeacherToday>
  let student: Resource<StudentToday>
  let family: Resource<FamilyToday>

  init(client: SchoolsClient, cache: SchoolCache) {
    // A class begins and a child arrives while the phone is in a pocket.
    let fresh = Duration.seconds(60)

    teacher = cache.resource(audience: .signedIn, domains: [.today], maxAge: fresh) { session in
      try await client.ask(session) {
        try await $0.listToday(body: .json(.init())).ok.body.json.data
      }
    }
    student = cache.resource(audience: .signedIn, domains: [.today], maxAge: fresh) { session in
      try await client.ask(session) {
        try await $0.openMyDay(body: .json(.init())).ok.body.json.data
      }
    }
    family = cache.resource(audience: .signedIn, domains: [.today], maxAge: fresh) { session in
      async let children = client.ask(session) {
        try await $0.listChildren(body: .json(.init())).ok.body.json.data
      }
      async let questions = client.ask(session) {
        try await $0.listQuestions(body: .json(.init())).ok.body.json.data
      }
      return FamilyToday(
        children: try await children, hasQuestions: try await !questions.isEmpty)
    }
  }
}
