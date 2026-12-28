import Foundation

/// A message being written to families: whose, what it says and what it asks back.
public struct MessageDraft: Hashable, Sendable {
  /// What a message asks a family for, in the order they're offered.
  public enum Asks: CaseIterable, Hashable, Sendable {
    case nothing, yesNo, signature, file, choice
  }

  public enum Who: Hashable, Sendable {
    /// Some that the class's own records suggest, by the group's id.
    case group(String)
    case picked
    case everyone
  }

  public struct Student: Hashable, Identifiable, Sendable {
    public let id: String
    public let name: String
    /// Their adults who get messages. None is nobody to tell.
    public let adults: [String]
    /// What those adults read.
    public let languages: [String]

    public var isReached: Bool { !adults.isEmpty }

    public init(id: String, name: String, adults: [String], languages: [String]) {
      self.id = id
      self.name = name
      self.adults = adults
      self.languages = languages
    }
  }

  public struct Group: Hashable, Identifiable, Sendable {
    public let id: String
    public let studentIDs: [String]

    public init(id: String, studentIDs: [String]) {
      self.id = id
      self.studentIDs = studentIDs
    }
  }

  /// Whom a class's message can go to, as the school last said.
  public struct Recipients: Hashable, Sendable {
    public let students: [Student]
    public let groups: [Group]

    public init(students: [Student], groups: [Group]) {
      self.students = students
      self.groups = groups
    }
  }

  /// All of it, as it goes out.
  public struct Message: Hashable, Sendable {
    /// Nil for everyone, whoever is there when it's sent.
    public let studentIDs: [String]?
    public let words: String
    public let asks: Asks
    /// What a family picks one of.
    public let answers: [String]
    /// It goes to one family, so it's the start of a talk with them.
    public let isTalk: Bool
  }

  public static let mostLetters = 2000
  public static let mostAnswerLetters = 60
  public static let mostAnswers = 6
  private static let fewestAnswers = 2

  /// Whom it's for, never who that is: a class's records change while it's written, so each question
  /// below is asked with the recipients the screen shows.
  public var who: Who
  public private(set) var pickedIDs: Set<String> = []
  public var words = ""
  public var asks = Asks.nothing
  /// What a family picks one of, as typed.
  public var answers = ["", ""]

  /// It starts with the fewest it could be for: one student, the first group the records suggest that
  /// somebody would get it in, or nobody yet. `recipients` is nil for every family of a school.
  public init(to recipients: Recipients?, about studentID: String? = nil) {
    if let studentID {
      pickedIDs = [studentID]
      who = .picked
    } else if let recipients {
      let reached = Set(recipients.students.filter(\.isReached).map(\.id))
      let first = recipients.groups.first { !reached.isDisjoint(with: $0.studentIDs) }
      who = first.map { .group($0.id) } ?? .picked
    } else {
      who = .everyone
    }
  }

  public mutating func pick(_ ids: Set<String>) {
    pickedIDs = ids
    who = .picked
  }

  /// The students whose families get it.
  public func chosen(from recipients: Recipients) -> [Student] {
    let ids: Set<String>

    switch who {
    case .everyone: return recipients.students
    case .picked: ids = pickedIDs
    case .group(let id): ids = Set(recipients.groups.first { $0.id == id }?.studentIDs ?? [])
    }

    return recipients.students.filter { ids.contains($0.id) }
  }

  /// The group it was for isn't there anymore, such as "away today" once everyone came.
  public func hasLostItsGroup(in recipients: Recipients) -> Bool {
    if case .group(let id) = who { !recipients.groups.contains { $0.id == id } } else { false }
  }

  /// Nil while there's something left to write or to pick, or nobody would get it.
  public func message(to recipients: Recipients?) -> Message? {
    let words = words.trimmed
    let answers = asks == .choice ? answers.map(\.trimmed).filter { !$0.isEmpty } : []
    let chosen = recipients.map { chosen(from: $0) }

    guard !words.isEmpty, chosen?.contains(where: \.isReached) != false,
      asks != .choice || answers.count >= Self.fewestAnswers
    else {
      return nil
    }

    return Message(
      studentIDs: who == .everyone ? nil : chosen?.map(\.id), words: words, asks: asks,
      answers: answers, isTalk: chosen?.count == 1 && recipients?.students.count != 1)
  }
}

extension String {
  fileprivate var trimmed: String { trimmingCharacters(in: .whitespacesAndNewlines) }
}
