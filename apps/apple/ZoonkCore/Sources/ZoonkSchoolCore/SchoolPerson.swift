import Foundation

/// Who the school says somebody is. The server decides what they may do: a screen shows what
/// `areas` and each read say, and works out nothing.
public struct SchoolPerson: Codable, Hashable, Sendable {
  public enum Kind: String, Codable, Sendable {
    case adult, family, student
    /// A kind of person newer than this build.
    case unknown
  }

  public struct Buddy: Codable, Hashable, Sendable {
    public let kind: String
    public let name: String?

    public init(kind: String, name: String?) {
      self.kind = kind
      self.name = name
    }
  }

  public let kind: Kind
  /// An adult's Zoonk account.
  public let accountID: String?
  /// Nil for a child and a family, whose session is no account.
  public let email: String?
  public let name: String?
  /// A student's, by their grade. Nil for everybody else, and for one in no class.
  public let age: Int?
  public let buddy: Buddy?
  public let schools: [SchoolHere]

  public init(
    kind: Kind, accountID: String? = nil, email: String? = nil, name: String?, age: Int? = nil,
    buddy: Buddy? = nil, schools: [SchoolHere]
  ) {
    self.kind = kind
    self.accountID = accountID
    self.email = email
    self.name = name
    self.age = age
    self.buddy = buddy
    self.schools = schools
  }

  /// Someone's own children go to one of the schools, a teacher's too.
  public var hasFamily: Bool { schools.contains(where: \.isFamily) }

  public var worksAtSchool: Bool { schools.contains { !$0.roles.isEmpty } }

  /// Their Today is about their children alone, so an only child's own page is right on it.
  public var hasOnlyFamily: Bool {
    kind == .family || (kind == .adult && hasFamily && !worksAtSchool)
  }

  /// They work at a town's office, whose day is its schools and the tests they take.
  public var hasTown: Bool {
    schools.contains { $0.isTown && ($0.areas["classes"] != nil || $0.areas["rounds"] != nil) }
  }
}

/// A school somebody belongs to, and what's theirs there.
public struct SchoolHere: Codable, Hashable, Identifiable, Sendable {
  /// Whether an area only shows or changes too, in the server's own word.
  public enum Access: String, Codable, Sendable {
    case change, see
  }

  public struct Role: Codable, Hashable, Sendable {
    /// What this school calls it.
    public let name: String?
    public let role: String

    public init(name: String?, role: String) {
      self.name = name
      self.role = role
    }
  }

  public let id: String
  public let name: String
  public let personID: String
  public let color: String?
  public let crestURL: URL?
  public let isFamily: Bool
  /// A town's or a group's own office, and none of its schools.
  public let isTown: Bool
  /// A teacher on their own, with no school around them.
  public let isSolo: Bool
  /// Without our lessons a student has their test days and their marks, and a teacher their own tests.
  public let hasLessons: Bool
  /// Families, messages and records: a school we haven't confirmed keeps none.
  public let keepsRecords: Bool
  /// Whose country's words, marks and terms it uses.
  public let place: String
  public let roles: [Role]
  public let timeZone: String
  public let areas: [String: Access]

  public init(
    id: String, name: String, personID: String, color: String? = nil, crestURL: URL? = nil,
    isFamily: Bool = false, isTown: Bool = false, isSolo: Bool = false, hasLessons: Bool = true,
    keepsRecords: Bool = true, place: String, roles: [Role] = [], timeZone: String,
    areas: [String: Access] = [:]
  ) {
    self.id = id
    self.name = name
    self.personID = personID
    self.color = color
    self.crestURL = crestURL
    self.isFamily = isFamily
    self.isTown = isTown
    self.isSolo = isSolo
    self.hasLessons = hasLessons
    self.keepsRecords = keepsRecords
    self.place = place
    self.roles = roles
    self.timeZone = timeZone
    self.areas = areas
  }

  /// They look after its people and classes, and aren't there only to teach.
  public var runsSchool: Bool {
    guard !isTown, !isSolo, let people = areas["people"] else { return false }
    return people == .change || areas["classes"] == .change || areas["teaching"] != .change
  }

  /// There are lessons to look for, and a class of theirs to give them to.
  public var hasLibrary: Bool { hasLessons && areas["teaching"] == .change }

  /// What the school pays is all there is for them here.
  public var onlyPays: Bool {
    areas["money"] != nil && areas.keys.allSatisfy { ["money", "settings"].contains($0) }
  }

  /// Something of the school's setup is theirs to see. Whoever only pays for it has that alone.
  public var hasSettings: Bool {
    areas["settings"] == .change || areas["classes"] == .change
      || (areas["money"] != nil && !onlyPays)
      || ["exports", "roles", "history"].contains { areas[$0] != nil }
  }

  /// A class's list goes by each student's number, so it says them. It's the place's `rollOrder`,
  /// which the contract doesn't carry.
  public var listsByNumber: Bool { place == "BR" }
}
