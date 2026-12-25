import Foundation
import Observation
import ZoonkCore

/// What a session needs from the API.
@MainActor
public protocol SchoolSessionAPI: Sendable {
  func whoAmI(_ session: AuthenticatedSession) async throws -> SchoolPerson
  func leave(_ session: AuthenticatedSession) async throws
  func leaveEverywhere(_ session: AuthenticatedSession) async throws
}

/// The way in somebody just passed.
public struct NewSchoolSession: Sendable {
  public let token: String
  public let door: AuthenticatedSession.Door
  public let endsAt: Date?
  /// The class whose device this is, which its next student isn't asked about.
  public let sharedByClass: String?

  public init(
    token: String, door: AuthenticatedSession.Door, endsAt: Date? = nil,
    sharedByClass: String? = nil
  ) {
    self.token = token
    self.door = door
    self.endsAt = endsAt
    self.sharedByClass = sharedByClass
  }
}

/// The only writer of who is signed in. A phone goes from hand to hand in a classroom, so whatever a
/// part of the app keeps of a person goes when their session ends here (`whenLeft`), before anything
/// draws without it.
@MainActor
@Observable
public final class SchoolSessions: CacheSession {
  /// A tablet goes around a few classes, never a whole school's.
  private static let mostClasses = 8

  public private(set) var here: PeopleHere

  private let api: any SchoolSessionAPI
  private let store: any PeopleHereStoring
  @ObservationIgnored private var left: [(PersonHere) -> Void] = []
  @ObservationIgnored private var signedOut: [(PersonHere) -> Void] = []
  @ObservationIgnored private let now: () -> Date
  /// What the device keeps is older than `here`.
  @ObservationIgnored private var isBehind = false

  /// Whoever was here opens at once, with no signal too. Whether the school still knows them is
  /// `askAgain`'s.
  public init(
    api: any SchoolSessionAPI, store: any PeopleHereStoring, now: @escaping () -> Date = { Date() }
  ) {
    self.api = api
    self.store = store
    self.now = now
    here = (try? store.read()) ?? PeopleHere()

    if here.people.contains(where: hasEnded) {
      keep(withoutEnded())
    }
  }

  public var current: PersonHere? { here.current }
  public var authenticatedSession: AuthenticatedSession? { here.current?.session }

  public func whenChanged(_ reread: @escaping @MainActor (Set<DataDomain>) -> Void) {}

  /// `forget` hears each person whose session ends here, however it ends.
  public func whenLeft(_ forget: @escaping (PersonHere) -> Void) {
    left.append(forget)
  }

  /// `forget` hears each person who signs out here. However else a session ends, what they did and the
  /// school doesn't have yet stays, sealed, for the same person.
  public func whenSignedOut(_ forget: @escaping (PersonHere) -> Void) {
    signedOut.append(forget)
  }

  /// On each return to the app, the first one too: a session's last minute may have passed, or the
  /// school may have ended it.
  public func askAgain() async {
    if isBehind { write(here) }

    if here.people.contains(where: hasEnded) {
      keep(withoutEnded())
    }

    await withTaskGroup(of: Void.self) { group in
      for person in here.people {
        group.addTask { await self.refresh(person) }
      }
    }
  }

  /// The one signed in now joined a school, or was given a child.
  public func reread() async {
    if let current { await refresh(current) }
  }

  private func refresh(_ person: PersonHere) async {
    do {
      let who = try await api.whoAmI(person.session)

      guard let index = here.people.firstIndex(where: { $0.id == person.id }),
        here.people[index].who != who
      else {
        return
      }

      var next = here
      next.people[index].who = who
      keep(next)
    } catch APIError.unauthorized {
      await expire(person.session)
    } catch {
      // No signal, or our side's trouble: they stay in with what's known.
    }
  }

  /// Opens the app for whoever `new` is, once the API says who that is. A child is alone on a device:
  /// theirs ends every other session here. A family's joins the others, and an account takes the
  /// place of the last one. On a throw nothing changed, and the session nobody opened is given back.
  public func open(_ new: NewSchoolSession) async throws {
    let session = AuthenticatedSession(bearerToken: new.token, door: new.door)
    let who: SchoolPerson

    do {
      who = try await api.whoAmI(session)
      try Task.checkCancellation()
    } catch {
      tellLeft(session)
      throw error
    }

    let person = PersonHere(
      id: UUID(), token: new.token, door: new.door, who: who,
      // A clock a day ahead would end it at each return to the app, so there only the school does.
      endsAt: new.endsAt.flatMap { $0 > now() ? $0 : nil })

    let codes = [new.sharedByClass].compactMap(\.self) + here.classCodes
    var seen: Set<String> = []

    let stay = here.people.filter { Self.stays($0, beside: person) }

    for one in here.people where !stay.contains(one) && one.session != session {
      tellLeft(one.session)
    }

    keep(
      PeopleHere(
        people: stay + [person],
        currentID: person.id, schoolID: who.schools.first?.id,
        classCodes: Array(codes.filter { seen.insert($0).inserted }.prefix(Self.mostClasses))))
  }

  /// Another school: one of the same person's, or another session's on this device.
  public func open(school id: String, as person: PersonHere) {
    guard here.people.contains(where: { $0.id == person.id }) else { return }
    var next = here
    next.currentID = person.id
    next.schoolID = id
    keep(next)
  }

  public func expire(_ session: AuthenticatedSession) async {
    if let person = here.people.first(where: { $0.session == session }) {
      keep(here.removing(person))
    }
  }

  /// Leaves at once, with no signal too: what the device held is gone before anyone else has it. The
  /// server hears when it can, and a child's or a family's session ends by itself.
  public func signOut(_ person: PersonHere) {
    for forget in signedOut { forget(person) }
    leave(person)
  }

  /// Every device of an account, one that was lost too. On a throw nobody left: what the school didn't
  /// hear ended nothing there.
  public func signOutEverywhere(_ person: PersonHere) async throws {
    do {
      try await api.leaveEverywhere(person.session)
    } catch APIError.unauthorized {
      // It's over already, so there's nothing left to ask with: they log in again.
    }

    await expire(person.session)
  }

  /// Before a student comes in, whose session is alone on a device. A teacher whose tablet it is comes
  /// back later for what the school doesn't have yet.
  public func signOutEveryone() {
    here.people.forEach(leave)
  }

  private func leave(_ person: PersonHere) {
    tellLeft(person.session)
    keep(here.removing(person))
  }

  private func tellLeft(_ session: AuthenticatedSession) {
    // If it doesn't arrive, its token is nowhere anymore.
    Task { [api] in try? await api.leave(session) }
  }

  private static func stays(_ one: PersonHere, beside next: PersonHere) -> Bool {
    guard one.who.kind != .student, next.who.kind != .student else { return false }
    guard one.who.kind == next.who.kind else { return true }
    return next.who.kind == .family && one.who.personIDs.isDisjoint(with: next.who.personIDs)
  }

  private func hasEnded(_ person: PersonHere) -> Bool {
    person.endsAt.map { $0 <= now() } ?? false
  }

  private func withoutEnded() -> PeopleHere {
    here.people.filter(hasEnded).reduce(here) { $0.removing($1) }
  }

  private func keep(_ next: PeopleHere) {
    let gone = here.people.filter { person in !next.people.contains { $0.id == person.id } }
    here = next
    write(next)
    for person in gone { for forget in left { forget(person) } }
  }

  /// What can't be written is cleared, since the older one may open the app as somebody who left:
  /// whoever is here signs in again after it closes. What can't be cleared either is tried again on
  /// the next return to the app.
  private func write(_ next: PeopleHere) {
    do {
      try store.write(next)
      isBehind = false
    } catch {
      try? store.clear()
      isBehind = true
    }
  }
}

extension SchoolPerson {
  fileprivate var personIDs: Set<String> { Set(schools.map(\.personID)) }
}
