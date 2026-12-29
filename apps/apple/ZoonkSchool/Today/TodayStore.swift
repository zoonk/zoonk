import Foundation
import Observation
import ZoonkSchoolsAPI

typealias TeacherToday = ZoonkSchoolsAPI.Components.Schemas.ListTodayOutput
typealias TeacherMeeting = TeacherToday.MeetingsPayloadPayload
typealias UntakenRoll = ZoonkSchoolsAPI.Components.Schemas.UntakenRoll
typealias RoundTest = ZoonkSchoolsAPI.Components.Schemas.RoundTestToGive
typealias TownToday = ZoonkSchoolsAPI.Components.Schemas.OpenTownOutput
typealias SeenTownSchool = ZoonkSchoolsAPI.Components.Schemas.OpenTownSchoolOutput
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

/// One read for each kind of Today. Whoever is signed in has one, or two when they have children
/// at a school or work at a town's office too.
@MainActor
@Observable
final class TodayStore {
  let teacher: Resource<TeacherToday>
  /// A town's schools today and the tests they're taking, for whoever works at its office.
  let town: Resource<TownToday>
  /// One of its schools, by that school.
  let townSchools: SchoolReads<String, SeenTownSchool>
  /// A school's day by class, by that school. Whoever has only some of its classes is told there's
  /// none.
  let schools: SchoolReads<String, SchoolToday>
  let student: Resource<StudentToday>
  let family: Resource<FamilyToday>

  private let kept: KeptThings
  private let sessions: SchoolSessions
  private let clock: SchoolClock

  init(client: SchoolsClient, cache: SchoolCache, kept: KeptThings, clock: SchoolClock) {
    let sessions = cache.session
    self.kept = kept
    self.sessions = sessions
    self.clock = clock
    // A class begins and a child arrives while the phone is in a pocket.
    let fresh = Duration.seconds(60)

    teacher = cache.resource(audience: .signedIn, domains: [.today], maxAge: fresh) { session in
      try await client.ask(session) {
        try await $0.listToday(body: .json(.init(bringsTomorrow: true))).ok.body.json.data
      }
    }
    town = cache.resource(audience: .signedIn, domains: [.today], maxAge: fresh) { session in
      try await client.ask(session) {
        try await $0.openTown(body: .json(.init())).ok.body.json.data
      }
    }
    townSchools = SchoolReads(client, cache, domains: [.today]) {
      try await $0.openTownSchool(body: .json(.init(schoolId: $1))).ok.body.json.data
    }
    // What this device takes of a class's attendance changes it too.
    schools = SchoolReads(client, cache, domains: [.today, .classes], maxAge: fresh) {
      try await $0.seeSchoolDay(body: .json(.init(schoolId: $1))).ok.body.json.data
    }
    student = cache.resource(audience: .signedIn, domains: [.today], maxAge: fresh) { session in
      let day = try await client.ask(session) {
        try await $0.openMyDay(body: .json(.init())).ok.body.json.data
      }

      if let owner = sessions.current?.ownerID, sessions.authenticatedSession == session {
        kept.keep(day, as: Self.ownDay(of: owner), of: owner)
      }

      return day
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

  /// True until a town says it has nothing to show.
  var mayHaveTown: Bool {
    guard let day = town.value else { return true }
    return !day.schools.isEmpty || !day.tests.isEmpty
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

      today.untaken.removeAll {
        $0.classId == input.classID && $0.day == input.day && $0.slot == input.slot
      }

      return today
    }
  }

  /// A student's day opens as the school last said it, with no signal too.
  func restore() async {
    guard let person = sessions.current, person.who.kind == .student, student.value == nil else {
      return
    }

    let left = try? await kept.read(StudentToday.self, prefix: Self.ownDay(of: person.ownerID))
    if let day = left?.first, sessions.current?.id == person.id { student.offer(day) }
  }

  private static func ownDay(of owner: String) -> String { "own-day:\(owner)" }

  /// What the phone has is another day's, by the clock of a school their children go to.
  func isAnotherDays(in schools: [SchoolHere]) -> Bool {
    guard let day = family.value else { return false }
    let theirs = Set(day.children.map(\.schoolId))
    return dayTurned(
      since: day.readAt, now: clock.now,
      in: schools.filter { theirs.contains($0.id) }.map(\.timeZone))
  }
}
