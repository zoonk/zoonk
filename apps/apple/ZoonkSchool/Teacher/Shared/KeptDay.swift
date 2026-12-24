import Foundation
import ZoonkSchoolsAPI

/// A teacher's day and who's in each of its classes, kept on the device so both open at once and in a
/// room with no signal. First names only, two days at most, and renewed whenever the app is open.
@MainActor
final class KeptDay {
  private static let fresh = Duration.seconds(10 * 60)

  private let client: SchoolsClient
  private let kept: KeptThings
  private let sessions: SchoolSessions
  private let today: TodayStore
  private var held: (owner: String, day: WireKeptDay, rolls: [Roll])?
  private var renewed: (owner: String, at: ContinuousClock.Instant)?
  /// What else a day of these classes needs with no signal.
  var whenRenewed: (WireKeptDay) async -> Void = { _ in }

  init(client: SchoolsClient, kept: KeptThings, sessions: SchoolSessions, today: TodayStore) {
    self.client = client
    self.kept = kept
    self.sessions = sessions
    self.today = today
  }

  /// Of whoever is signed in.
  var rolls: [Roll] {
    guard let held, held.owner == sessions.current?.ownerID else { return [] }
    return held.rolls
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
    held = (owner, day, day.rolls.map(Roll.init))
    today.teacher.offer(day.today)
  }

  private func isFresh(for owner: String) -> Bool {
    renewed.map { $0.owner == owner && ContinuousClock.now - $0.at < Self.fresh } ?? false
  }

  private func name(_ owner: String) -> String { "day:\(owner)" }
}
