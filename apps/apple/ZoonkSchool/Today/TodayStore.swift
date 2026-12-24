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
  /// Writes a class in the diary, and its day asks no more about it.
  func said(_ how: HowItWent, of meeting: TeacherMeeting) {
    teacher.update { today in
      var today = today
      for index in today.meetings.indices where today.meetings[index] == meeting {
        today.meetings[index].state = how == .skipped ? .skipped : .taught
      }
      return today
    }
  }

  /// A class's attendance was just saved, so its day says how many are here with nothing asked again.
  func settle(_ input: RollToSend, here: Int, of: Int) {
    teacher.update { today in
      var today = today

      for index in today.meetings.indices {
        let meeting = today.meetings[index]

        if meeting.classId == input.classID, meeting.day == input.day,
          meeting.roll?.slot == input.slot
        {
          today.meetings[index].roll?.taken = .init(here: here, of: of)
        }
      }

      return today
    }
  }
}
