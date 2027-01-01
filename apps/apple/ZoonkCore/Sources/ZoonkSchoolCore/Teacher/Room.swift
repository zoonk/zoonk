import Foundation
import ZoonkCore

/// A question a whole class is asked.
public struct RoomQuestion: Codable, Hashable, Identifiable, Sendable {
  public struct Picture: Codable, Hashable, Sendable {
    public let url: String
    public let alt: String
    public let width: Int?
    public let height: Int?

    public init(url: String, alt: String, width: Int?, height: Int?) {
      self.url = url
      self.alt = alt
      self.width = width
      self.height = height
    }
  }

  public let id: String
  public let question: String
  public let context: String?
  public let picture: Picture?
  public let visual: LessonVisual?
  /// Nil for true or false, whose words are the app's own.
  public let options: [String]?
  public let right: Int
  public let level: Double
  public let reason: String?

  public init(
    id: String, question: String, context: String? = nil, picture: Picture? = nil,
    visual: LessonVisual? = nil, options: [String]?, right: Int, level: Double = 0,
    reason: String? = nil
  ) {
    self.id = id
    self.question = question
    self.context = context
    self.picture = picture
    self.visual = visual
    self.options = options
    self.right = right
    self.level = level
    self.reason = reason
  }

  public var choices: Int { options?.count ?? 2 }
}

/// What a class is about to be asked, and who's in it.
public struct Room: Codable, Hashable, Sendable {
  public struct Student: Codable, Hashable, Identifiable, Sendable {
    /// Their enrollment.
    public let id: String
    public let personID: String
    public var name: ShownName
    public var isAway: Bool
    /// The number on their card.
    public let number: Int?

    public init(
      id: String, personID: String? = nil, name: ShownName, isAway: Bool = false,
      number: Int? = nil
    ) {
      self.id = id
      self.personID = personID ?? id
      self.name = name
      self.isAway = isAway
      self.number = number
    }
  }

  /// A subject or a skill to ask about instead.
  public struct Choice: Codable, Hashable, Identifiable, Sendable {
    public let id: String
    /// By language, or under no language when it has one name.
    public let name: [String: String]
    /// A subject's own word in every school.
    public let key: String?
    public let picture: String?

    public init(
      id: String, name: [String: String], key: String? = nil, picture: String? = nil
    ) {
      self.id = id
      self.name = name
      self.key = key
      self.picture = picture
    }
  }

  /// A lesson to put on the board, or a topic to have one written about.
  public struct Titled: Codable, Hashable, Identifiable, Sendable {
    public let id: String
    public let title: String
    public let picture: String?

    public init(id: String, title: String, picture: String? = nil) {
      self.id = id
      self.title = title
      self.picture = picture
    }
  }

  public struct Questions: Codable, Hashable, Sendable {
    public let title: String
    public let skillID: String
    /// The test the class was given, when it's one.
    public let testID: String?
    /// The server's own word for what was asked, sent back with the answers.
    public let sealed: String
    public let questions: [RoomQuestion]

    public init(
      title: String, skillID: String, testID: String? = nil, sealed: String,
      questions: [RoomQuestion]
    ) {
      self.title = title
      self.skillID = skillID
      self.testID = testID
      self.sealed = sealed
      self.questions = questions
    }
  }

  public let classID: String
  public let className: String
  public let classSubjectID: String
  public private(set) var day: String
  public let seenBy: String
  public let languages: [String]
  public let offersCards: Bool
  public var students: [Student]
  public let subjects: [Choice]
  public let skills: [Choice]
  public let lessons: [Titled]
  /// The one official topic the class is at, when there's nothing to ask and no lesson to show.
  public let topic: Titled?
  /// The tables of the class's last race, by enrollment.
  public let teams: [[String]]
  /// Nil when nothing of this class's can be asked yet.
  public let set: Questions?

  public init(
    classID: String, className: String, classSubjectID: String, day: String, seenBy: String,
    languages: [String], offersCards: Bool, students: [Student], subjects: [Choice] = [],
    skills: [Choice] = [], lessons: [Titled] = [], topic: Titled? = nil,
    teams: [[String]] = [], set: Questions?
  ) {
    self.classID = classID
    self.className = className
    self.classSubjectID = classSubjectID
    self.day = day
    self.seenBy = seenBy
    self.languages = languages
    self.offersCards = offersCards
    self.students = students
    self.subjects = subjects
    self.skills = skills
    self.lessons = lessons
    self.topic = topic
    self.teams = teams
    self.set = set
  }

  /// Asked on another day than it was read, what the class says counts for that day, and whoever was
  /// away may be back.
  public func asked(on day: String) -> Room {
    guard day != self.day else { return self }
    var room = self
    room.day = day
    for index in room.students.indices { room.students[index].isAway = false }
    return room
  }

  public var here: [Student] { students.filter { !$0.isAway } }

  /// As a device keeps it: first names alone.
  public var withFirstNames: Room {
    var room = self
    for index in room.students.indices {
      let name = room.students[index].name
      room.students[index].name = ShownName(
        full: name.kept, initials: name.initials, kept: name.kept, short: name.kept)
    }
    return room
  }

  /// Who sits at each table of `teams` now: whoever is here, with whoever is new at the first. As even
  /// as they go where there were none.
  public func seated(at teams: [[String]]) -> [[String]] {
    let here = here.map(\.id)
    var last = teams.map { $0.filter(here.contains) }
    guard last.count >= RoomRun.fewestTeams else { return Self.split(RoomRun.mostTeams, here) }
    let placed = Set(last.flatMap(\.self))
    last[0] += here.filter { !placed.contains($0) }
    return last
  }

  /// Tables in the class's own order, as even as they go, for a teacher who hasn't picked any.
  public static func split(_ count: Int, _ ids: [String]) -> [[String]] {
    (0..<count).map { team in
      ids.indices.filter { $0 * count / ids.count == team }.map { ids[$0] }
    }
  }
}

/// What a class is asked: a skill of one of its subjects, or one test it was given. What's nil is the
/// school's pick.
public struct RoomPlace: Codable, Hashable, Sendable {
  public let classID: String
  public var classSubjectID: String?
  public var skillID: String?
  public let testID: String?

  public init(
    classID: String, classSubjectID: String? = nil, skillID: String? = nil, testID: String? = nil
  ) {
    self.classID = classID
    self.classSubjectID = classSubjectID
    self.skillID = skillID
    self.testID = testID
  }
}
