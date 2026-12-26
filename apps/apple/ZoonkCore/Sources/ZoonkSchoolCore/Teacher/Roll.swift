import Foundation

/// A student's enrollment to the code of what they are. Whoever isn't in it is simply here.
public typealias RollMarks = [String: String]

/// One class's attendance. A nil `day` and `slot` are today's and the one that comes next, which the
/// school picks.
public struct RollPlace: Codable, Hashable, Sendable {
  public let classID: String
  public var day: String?
  public var slot: Int?

  public init(classID: String, day: String? = nil, slot: Int? = nil) {
    self.classID = classID
    self.day = day
    self.slot = slot
  }
}

/// A place's own word for somebody who isn't simply here.
public struct RollCode: Codable, Hashable, Sendable {
  public enum Meaning: String, Codable, Sendable {
    case excused, late, notExpected, present, unexcused
    /// A meaning newer than this build.
    case unknown
  }

  public let key: String
  /// By language.
  public let label: [String: String]
  public let meaning: Meaning

  public init(key: String, label: [String: String], meaning: Meaning) {
    self.key = key
    self.label = label
    self.meaning = meaning
  }
}

extension [RollCode] {
  public func of(_ key: String?) -> RollCode? { first { $0.key == key } }

  public func meaning(_ meaning: RollCode.Meaning) -> RollCode? { first { $0.meaning == meaning } }

  /// What a first tap says of somebody.
  public var away: RollCode? { meaning(.unexcused) ?? first }
}

extension RollCode? {
  /// Whoever is here all the same, such as someone late or on a school trip.
  public var isHere: Bool { self.map { $0.meaning == .late || $0.meaning == .present } ?? true }
}

/// Who's in a class at one moment of one day, as its school has it.
public struct Roll: Codable, Hashable, Sendable {
  public enum Every: String, Codable, Sendable {
    case day, lesson, session
  }

  /// A lesson, or a part of the day, attendance is taken in.
  public struct Slot: Codable, Hashable, Sendable {
    public let slot: Int
    public let classSubjectID: String?
    public var isTaken: Bool
    public let starts: String?
    /// By language.
    public let subjectName: [String: String]?

    public init(
      slot: Int, classSubjectID: String? = nil, isTaken: Bool = false, starts: String? = nil,
      subjectName: [String: String]? = nil
    ) {
      self.slot = slot
      self.classSubjectID = classSubjectID
      self.isTaken = isTaken
      self.starts = starts
      self.subjectName = subjectName
    }
  }

  /// What a family said of a student who isn't in class, or comes later.
  public struct Told: Codable, Hashable, Sendable {
    public let comesLater: Bool
    public let words: String?

    public init(comesLater: Bool, words: String?) {
      self.comesLater = comesLater
      self.words = words
    }
  }

  public struct Student: Codable, Hashable, Identifiable, Sendable {
    /// Their enrollment.
    public let id: String
    public let personID: String
    public let name: ShownName
    /// The number on their card.
    public let number: Int?
    public var code: String?
    /// What everyone with them must know.
    public let alerts: [String]
    /// Somebody looked for them and found them.
    public let isFound: Bool
    public let foundWords: String?
    public let told: Told?

    public init(
      id: String, personID: String, name: ShownName, number: Int? = nil, code: String? = nil,
      alerts: [String] = [], isFound: Bool = false, foundWords: String? = nil, told: Told? = nil
    ) {
      self.id = id
      self.personID = personID
      self.name = name
      self.number = number
      self.code = code
      self.alerts = alerts
      self.isFound = isFound
      self.foundWords = foundWords
      self.told = told
    }
  }

  public let classID: String
  public let className: String
  public let day: String
  public let today: String
  public let yearStarts: String
  public let every: Every
  public let codes: [RollCode]
  public let languages: [String]
  public let canChange: Bool
  public let hasCards: Bool
  /// The class meets this day.
  public let isOpen: Bool
  public var revision: Int
  /// Who asked, at this school.
  public let seenBy: String
  public let takenBy: String?
  public var slot: Slot?
  public var slots: [Slot]
  public var students: [Student]

  public init(
    classID: String, className: String, day: String, today: String, yearStarts: String,
    every: Every = .day, codes: [RollCode], languages: [String], canChange: Bool = true,
    hasCards: Bool = false, isOpen: Bool = true, revision: Int, seenBy: String,
    takenBy: String? = nil, slot: Slot?, slots: [Slot] = [], students: [Student]
  ) {
    self.classID = classID
    self.className = className
    self.day = day
    self.today = today
    self.yearStarts = yearStarts
    self.every = every
    self.codes = codes
    self.languages = languages
    self.canChange = canChange
    self.hasCards = hasCards
    self.isOpen = isOpen
    self.revision = revision
    self.seenBy = seenBy
    self.takenBy = takenBy
    self.slot = slot
    self.slots = slots
    self.students = students
  }

  /// Everyone who isn't simply here.
  public var marks: RollMarks {
    RollMarks(uniqueKeysWithValues: students.compactMap { one in one.code.map { (one.id, $0) } })
  }

  /// The days its attendance can be looked at. A school sets up its year before the first day comes.
  public var daysSoFar: ClosedRange<String> { min(yearStarts, today)...today }

  public func isAt(_ place: RollPlace) -> Bool {
    classID == place.classID && (place.day == nil || day == place.day)
      && (place.slot == nil || slot?.slot == place.slot)
  }

  /// Everyone but who's away, for any reason.
  public func countHere(_ marks: RollMarks) -> Int {
    students.count { codes.of(marks[$0.id]).isHere }
  }

  /// What a look at a class holding up its cards says: whoever was seen is here, and whoever wasn't
  /// is away unless they had a mark already, such as a family's word that they'd be out. The teacher
  /// still puts it right by hand, and nothing counts until "Done".
  public func marks(fromCards seen: Set<String>, over marks: RollMarks) -> RollMarks {
    var after: RollMarks = [:]

    for student in students {
      let code = marks[student.id]
      after[student.id] =
        seen.contains(student.id)
        ? code.flatMap { codes.of($0).isHere ? $0 : nil } : code ?? codes.away?.key
    }

    return after
  }

  /// With what the school just saved on it, and nothing asked again.
  public func settled(by input: RollToSend, _ saved: SavedRoll) -> Roll {
    guard classID == input.classID, day == input.day else { return self }
    var roll = self

    for index in roll.slots.indices where roll.slots[index].slot == input.slot {
      roll.slots[index].isTaken = true
    }

    if roll.slot?.slot == input.slot {
      roll.slot?.isTaken = true
      roll.revision = saved.revision
      for index in roll.students.indices {
        roll.students[index].code = saved.marks[roll.students[index].id]
      }
    }

    return roll
  }
}
