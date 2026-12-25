import Foundation
import Observation
import ZoonkSchoolsAPI

/// A teacher's classes of today and tomorrow and who's in each, kept on the device so they open at once
/// and in a room with no signal. First names only, two days at most, and renewed whenever the app is
/// open. Each opens on its own day alone.
@MainActor
@Observable
final class KeptDay {
  private struct Held {
    let owner: String
    let day: TeacherToday
    /// With the school each is of.
    let rolls: [(school: String, roll: Roll)]
  }

  private static let fresh = Duration.seconds(10 * 60)

  @ObservationIgnored private let client: SchoolsClient
  @ObservationIgnored private let kept: KeptThings
  @ObservationIgnored private let sessions: SchoolSessions
  @ObservationIgnored private let today: TodayStore
  @ObservationIgnored private let clock: SchoolClock
  private var held: Held?
  @ObservationIgnored private var renewed: (owner: String, at: ContinuousClock.Instant)?
  /// What else a day of these classes needs with no signal.
  @ObservationIgnored var whenRenewed: (WireKeptDay) async -> Void = { _ in }

  init(
    client: SchoolsClient, kept: KeptThings, sessions: SchoolSessions, today: TodayStore,
    clock: SchoolClock
  ) {
    self.client = client
    self.kept = kept
    self.sessions = sessions
    self.today = today
    self.clock = clock
  }

  /// Of whoever is signed in.
  private var own: Held? { held.flatMap { $0.owner == sessions.current?.ownerID ? $0 : nil } }

  private var rolls: [Roll] {
    guard let own else { return [] }
    let days = own.day.days(at: clock.now)
    return own.rolls.filter { days.isToday($0.roll.day, at: $0.school) }.map(\.roll)
  }

  /// A place that names no lesson is the class's lesson on now or next. Once they're all over it's the
  /// first nobody took, as the school picks it.
  func roll(at place: RollPlace) -> Roll? {
    let rolls = rolls.filter { $0.isAt(place) }
    guard let own, place.slot == nil, rolls.count > 1 else { return rolls.first }
    let meetings = own.day.on(clock.now).meetings.filter {
      $0.classId == place.classID && $0.roll != nil
    }
    let now = DayNow(meetings, at: clock.now, times: \.times).current.first?.roll?.slot
    return rolls.first { $0.slot?.slot == now } ?? rolls.first { $0.slot?.isTaken == false }
      ?? rolls.last
  }

  /// The day it is at a class's school.
  func today(of classID: String) -> String? {
    if let own, let school = own.day.meetings.first(where: { $0.classId == classID })?.schoolId {
      return own.day.days(at: clock.now).today(at: school)
    }

    return sessions.here.school.flatMap {
      SchoolDays(at: clock.now, zones: [$0.id: $0.timeZone]).today(at: $0.id)
    }
  }

  /// What Today draws: what the school last said, or once that day is over and nothing newer came,
  /// what was kept for this one.
  func drawn(_ read: TeacherToday) -> TeacherToday {
    let now = clock.now
    let isOver = read.days(at: read.asOf) != read.days(at: now)
    return (isOver ? own?.day ?? read : read).on(now)
  }

  /// What the last opening left, before anything is asked of the school.
  func restore() async {
    guard let owner = sessions.current?.ownerID,
      let day = try? await kept.read(WireKeptDay.self, prefix: name(owner)).first,
      sessions.current?.ownerID == owner
    else {
      return
    }

    show(day, of: owner)
  }

  /// `isChanged` once somebody's attendance was saved, which the one kept doesn't say.
  func renew(isChanged: Bool = false) async {
    guard let person = sessions.current, person.who.schools.contains(where: { !$0.roles.isEmpty }),
      isChanged || !isFresh(for: person.ownerID)
    else {
      return
    }

    let owner = person.ownerID
    // With no signal it's the one this device already had.
    guard
      let answer = try? await client.ask(
        person.session, { try await $0.openKeptDay(body: .json(.init())).ok.body.json }),
      // They may have signed out meanwhile, and then nothing of theirs is written again.
      sessions.current?.id == person.id
    else {
      return
    }

    renewed = (owner, .now)

    guard let day = answer.data?.value1 else {
      held = nil
      kept.forget(name(owner))
      return
    }

    show(day, of: owner)
    kept.keep(day, as: name(owner), of: owner)
    if !isChanged { await whenRenewed(day) }
  }

  private func show(_ day: WireKeptDay, of owner: String) {
    held = Held(
      owner: owner, day: day.today, rolls: day.rolls.map { ($0.schoolId, Roll($0)) })
    today.teacher.offer(day.today)
  }

  private func isFresh(for owner: String) -> Bool {
    renewed.map { $0.owner == owner && ContinuousClock.now - $0.at < Self.fresh } ?? false
  }

  private func name(_ owner: String) -> String { "day:\(owner)" }
}

extension TeacherToday {
  func days(at moment: Date) -> SchoolDays {
    SchoolDays(
      at: moment, zones: Dictionary(schools.map { ($0.id, $0.timeZone) }, uniquingKeysWith: { $1 }))
  }

  /// Only what falls on the day it is at each school.
  fileprivate func on(_ now: Date) -> TeacherToday {
    let days = days(at: now)
    var today = self
    today.meetings = meetings.filter { days.isToday($0.day, at: $0.schoolId) }
    if let next, !days.isAhead(next.day, at: next.schoolId) { today.next = nil }
    return today
  }
}
