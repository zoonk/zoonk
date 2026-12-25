import Foundation
import Observation
import ZoonkSchoolsAPI

typealias TeacherToday = ZoonkSchoolsAPI.Components.Schemas.ListTodayOutput
typealias TeacherMeeting = TeacherToday.MeetingsPayloadPayload
typealias StudentToday = ZoonkSchoolsAPI.Components.Schemas.OpenMyDayOutput
typealias StudentItem = ZoonkSchoolsAPI.Components.Schemas.DayItem
typealias FamilyChild = ZoonkSchoolsAPI.Components.Schemas.ListChildrenOutputPayload

/// A family's day: their children, what a school waits for an answer to, and meetings that fit one
/// trip.
struct FamilyToday: Equatable {
  let children: [FamilyChild]
  let questions: [FamilyQuestion]
  let meetings: [MeetingTogether]
  let readAt: Date

  /// Those booked with one tap aren't asked about again one by one.
  var asked: [FamilyQuestion] {
    let together = Set(meetings.map(\.deliveryId))
    return questions.filter { !together.contains($0.deliveryId) }
  }

  /// Each school's, in the order they happen.
  var together: [[MeetingTogether]] {
    Dictionary(grouping: meetings, by: \.schoolId)
      .sorted { $0.key < $1.key }
      .map { $0.value.sorted { $0.startsAt < $1.startsAt } }
  }

  var asksNothing: Bool { questions.isEmpty && meetings.isEmpty }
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

  private let clock: SchoolClock

  init(client: SchoolsClient, cache: SchoolCache, clock: SchoolClock) {
    self.clock = clock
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
    family = cache.resource(
      audience: .signedIn, domains: [.today, .family, .messages], maxAge: fresh
    ) { session in
      let readAt = clock.now
      async let children = client.ask(session) {
        try await $0.listChildren(body: .json(.init())).ok.body.json.data
      }
      async let questions = client.ask(session) {
        try await $0.listQuestions(body: .json(.init())).ok.body.json.data
      }
      async let meetings = client.ask(session) {
        try await $0.listMeetingsTogether(body: .json(.init())).ok.body.json.data
      }
      return FamilyToday(
        children: try await children, questions: try await questions, meetings: try await meetings,
        readAt: readAt)
    }
  }

  /// What the phone has is another day's, by the clock of a school their children go to.
  func isAnotherDays(in schools: [SchoolHere]) -> Bool {
    guard let day = family.value else { return false }
    let theirs = Set(day.children.map(\.schoolId))
    return dayTurned(
      since: day.readAt, now: clock.now,
      in: schools.filter { theirs.contains($0.id) }.map(\.timeZone))
  }
}
