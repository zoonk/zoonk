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
    /// What their adults who get messages read. None is nobody to tell.
    public let languages: [String]

    public init(id: String, name: String, languages: [String]) {
      self.id = id
      self.name = name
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

  public static let mostLetters = 2000
  public static let mostAnswerLetters = 60
  public static let mostAnswers = 6
  private static let fewestAnswers = 2

  public let students: [Student]
  public let groups: [Group]
  /// To every family of a school, with nobody to pick.
  public let isToSchool: Bool
  public var who: Who
  public private(set) var pickedIDs: Set<String>
  public var words = ""
  public var asks = Asks.nothing
  /// What a family picks one of, as typed.
  public var answers = ["", ""]

  /// It starts with the fewest it could be for: one student, the first group the records suggest, or
  /// nobody yet.
  public init(students: [Student], groups: [Group], about studentID: String?) {
    self.students = students
    self.groups = groups
    isToSchool = false
    pickedIDs = studentID.map { [$0] } ?? []
    who = studentID == nil ? groups.first.map { .group($0.id) } ?? .picked : .picked
  }

  /// To every family of a school.
  public static func toSchool() -> MessageDraft { MessageDraft() }

  private init() {
    students = []
    groups = []
    isToSchool = true
    pickedIDs = []
    who = .everyone
  }

  public mutating func pick(_ ids: Set<String>) {
    pickedIDs = ids
    who = .picked
  }

  /// The students whose families get it.
  public var chosen: [Student] {
    switch who {
    case .everyone: return students
    case .picked: return students.filter { pickedIDs.contains($0.id) }
    case .group(let id):
      let ids = Set(groups.first { $0.id == id }?.studentIDs ?? [])
      return students.filter { ids.contains($0.id) }
    }
  }

  /// Nil for every family of the class, whoever is in it when it's sent.
  public var chosenIDs: [String]? { who == .everyone ? nil : chosen.map(\.id) }

  public var wordsToSend: String { words.trimmingCharacters(in: .whitespacesAndNewlines) }

  public var answersToSend: [String] {
    answers.map { $0.trimmingCharacters(in: .whitespacesAndNewlines) }.filter { !$0.isEmpty }
  }

  public var canSend: Bool {
    !wordsToSend.isEmpty && (isToSchool || !chosen.isEmpty)
      && (asks != .choice || answersToSend.count >= Self.fewestAnswers)
  }

  /// It goes to one family, so it's the start of a talk with them.
  public var isTalk: Bool { !isToSchool && chosen.count == 1 && students.count > 1 }

  /// Whose family wouldn't get it.
  public var unreached: [Student] { chosen.filter(\.languages.isEmpty) }

  /// What it's put into for them, each once.
  public var languages: [String] {
    var seen: Set<String> = []
    return chosen.flatMap(\.languages).filter { seen.insert($0).inserted }
  }
}
