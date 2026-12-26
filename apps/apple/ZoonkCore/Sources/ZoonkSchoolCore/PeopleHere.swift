import Foundation
import ZoonkCore

/// Somebody signed in on this device: their token, who the school says they are and, for a child or
/// a family, until when.
public struct PersonHere: Codable, Hashable, Identifiable, Sendable {
  /// This sign-in's, so one person's screens never outlive it.
  public let id: UUID
  public let token: String
  public let door: AuthenticatedSession.Door
  public internal(set) var who: SchoolPerson
  public let endsAt: Date?

  public init(
    id: UUID, token: String, door: AuthenticatedSession.Door, who: SchoolPerson, endsAt: Date? = nil
  ) {
    self.id = id
    self.token = token
    self.door = door
    self.who = who
    self.endsAt = endsAt
  }

  public var session: AuthenticatedSession {
    AuthenticatedSession(bearerToken: token, door: door)
  }

  /// Whose what this device keeps is, the same each time they sign in: an adult's account, or a
  /// child's or a family's one person at one school.
  public var ownerID: String { who.accountID ?? who.schools.first?.personID ?? "" }
}

/// Everybody signed in on this device. An adult's one account opens every school they work at, and
/// each school's family has a session of its own, so a parent of two schools holds two.
public struct PeopleHere: Codable, Hashable, Sendable {
  public internal(set) var people: [PersonHere] = []
  /// Whoever the screens are for.
  public internal(set) var currentID: UUID?
  public internal(set) var schoolID: String?
  /// The codes of the classes that share this device, the last used first. Their students are never
  /// asked whose it is.
  public internal(set) var classCodes: [String] = []

  public init(
    people: [PersonHere] = [], currentID: UUID? = nil, schoolID: String? = nil,
    classCodes: [String] = []
  ) {
    self.people = people
    self.currentID = currentID
    self.schoolID = schoolID
    self.classCodes = classCodes
  }

  public var current: PersonHere? { people.first { $0.id == currentID } }

  /// The school whose name is on the screens, one of `current`'s.
  public var school: SchoolHere? {
    let schools = current?.who.schools ?? []
    return schools.first { $0.id == schoolID } ?? schools.first
  }

  func removing(_ gone: PersonHere) -> PeopleHere {
    var here = self
    here.people.removeAll { $0.id == gone.id }

    if currentID == gone.id {
      here.currentID = here.people.first?.id
      here.schoolID = nil
    }

    return here
  }
}

public protocol PeopleHereStoring {
  /// Throws while the device can't open it, such as before its first unlock.
  func read() throws -> PeopleHere?
  func write(_ here: PeopleHere) throws
  func clear() throws
}

public final class PeopleHereInMemory: PeopleHereStoring {
  public private(set) var here: PeopleHere?

  public init(_ here: PeopleHere? = nil) {
    self.here = here
  }

  public func read() -> PeopleHere? { here }
  public func write(_ here: PeopleHere) { self.here = here }
  public func clear() { here = nil }
}
