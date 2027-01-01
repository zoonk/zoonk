import Foundation
import ZoonkCore

/// A class as its device shows it: numbers, and nobody's name.
public struct ClassNumbers: Hashable, Sendable {
  public enum Way: Hashable, Sendable {
    case card, pictures
  }

  public struct Student: Hashable, Sendable {
    public let number: Int
    /// What a student of this grade gives: their pictures, or the code printed on their card.
    public let way: Way

    public init(number: Int, way: Way) {
      self.number = number
      self.way = way
    }
  }

  public struct School: Hashable, Sendable {
    public let name: String
    public let color: String?
    public let crestURL: URL?

    public init(name: String, color: String? = nil, crestURL: URL? = nil) {
      self.name = name
      self.color = color
      self.crestURL = crestURL
    }
  }

  public let code: String
  public let name: String
  /// Somebody in it gets in with an email of their own.
  public let hasEmails: Bool
  public let students: [Student]
  public let school: School

  public init(
    code: String, name: String, hasEmails: Bool, students: [Student], school: School
  ) {
    self.code = code
    self.name = name
    self.hasEmails = hasEmails
    self.students = students
    self.school = school
  }
}

/// The email an older student typed. `attempt` is one for each time somebody starts, as a family's is.
public struct StudentEmail: Hashable, Sendable {
  public let address: String
  public let attempt: UUID

  public init(address: String, attempt: UUID) {
    self.address = address
    self.attempt = attempt
  }
}

public struct StudentsSchool: Hashable, Sendable {
  public let id: String
  public let school: ClassNumbers.School

  public init(id: String, school: ClassNumbers.School) {
    self.id = id
    self.school = school
  }
}

/// What a right code sent to a student's own email leads to.
public enum StudentAnswer: Sendable {
  case started(NewSchoolSession)
  /// They study at more than one. The same code goes again with the one they pick.
  case pickSchool([StudentsSchool])
}

/// Where a family's code goes: to what a message's link was sent to, or to the address they typed.
public enum FamilyAddress: Hashable, Sendable {
  case link(String)
  /// `attempt` is one for each time somebody types an address, kept when they ask for a new code.
  case typed(String, attempt: UUID)
}

/// How each of the three gets in. Each throws `APIError` or `SchoolRefusal`.
@MainActor
public protocol WaysIn {
  func sendEmailCode(to email: String) async throws
  func account(email: String, code: String) async throws -> NewSchoolSession

  func findClass(_ code: String) async throws -> ClassNumbers
  /// `given` is a child's pictures by name, in order, or the code on an older student's card. A nil
  /// `isShared` lets the school ask whose device it is.
  func student(classCode: String, number: Int, given: String, isShared: Bool?) async throws
    -> NewSchoolSession
  /// `link` is what the square on their card holds.
  func card(_ link: String, isShared: Bool?) async throws -> NewSchoolSession

  /// Nobody is told whether a school has it.
  func sendStudentCode(to email: StudentEmail) async throws
  /// `schoolId` is the one they picked.
  func student(_ email: StudentEmail, code: String, isShared: Bool?, schoolId: String?) async throws
    -> StudentAnswer

  /// Whether a code can reach a phone yet; an email until then.
  func familyCodeReachesPhones() async throws -> Bool
  /// Where the code went, partly hidden, for a message's link. Nil for a typed address, where nobody
  /// is told whether a school knows it.
  func sendFamilyCode(to address: FamilyAddress) async throws -> String?
  /// Nil when the children joined the account in `session`. Whoever is signed in here is refused with
  /// `adultSignedIn` until they say, with `joinsAccount`, that the account is theirs.
  func family(
    _ address: FamilyAddress, code: String, as session: AuthenticatedSession?, joinsAccount: Bool
  ) async throws -> NewSchoolSession?
}
