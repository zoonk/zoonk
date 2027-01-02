import Foundation

/// What a screen showed when its teacher said who's missing, so the school can tell what changed
/// since.
public struct SeenRoll: Codable, Hashable, Sendable {
  public var marks: RollMarks
  public var revision: Int
  public var students: [String]

  public init(marks: RollMarks, revision: Int, students: [String]) {
    self.marks = marks
    self.revision = revision
    self.students = students
  }
}

/// Who's missing from one class, as it's sent.
public struct RollToSend: Codable, Hashable, Sendable {
  public let by: String
  public let classID: String
  public let classSubjectID: String?
  public let day: String
  public let slot: Int
  public let takenAt: Date
  public var marks: RollMarks
  public var seen: SeenRoll
  /// This device's own saves of the same attendance that may have got there with nobody hearing so.
  public var earlier: [UUID] = []
}

/// What the school has once it saved one.
public struct SavedRoll: Hashable, Sendable {
  public let marks: RollMarks
  public let revision: Int
  public let here: Int
  public let of: Int
  /// Saved without them, since they weren't on the teacher's screen or somebody is looking for them.
  public let unseen: [RollOnDevice.Person]

  public init(
    marks: RollMarks, revision: Int, here: Int, of: Int, unseen: [RollOnDevice.Person] = []
  ) {
    self.marks = marks
    self.revision = revision
    self.here = here
    self.of = of
    self.unseen = unseen
  }
}

/// A class's attendance on its way to the school, with what its screens need until it gets there.
public struct RollOnDevice: Codable, Hashable, Sendable {
  public struct Person: Codable, Hashable, Identifiable, Sendable {
    public let id: String
    public let name: String

    public init(id: String, name: String) {
      self.id = id
      self.name = name
    }
  }

  /// What someone else saved meanwhile, when it says something different about a student.
  public struct Theirs: Codable, Hashable, Sendable {
    public let marks: RollMarks
    public let revision: Int
    public let takenBy: String?
  }

  public var input: RollToSend
  public let codes: [RollCode]
  public let languages: [String]
  /// Each student the screen showed, in its order.
  public let students: [Person]
  public let here: Int
  public private(set) var theirs: Theirs?
  public private(set) var unseen: [Person] = []

  /// Its teacher has nothing to answer first.
  public var isReady: Bool { theirs == nil && unseen.isEmpty }

  public func isOf(_ roll: Roll) -> Bool {
    input.classID == roll.classID && input.day == roll.day && input.slot == roll.slot?.slot
  }

  /// What the waiting change is about.
  public var place: String { "\(input.classID):\(input.day):\(input.slot)" }

  /// Somebody else changed the same class first, and said something else about somebody.
  public func asking(_ now: Roll) -> RollOnDevice {
    var next = self
    next.theirs = Theirs(marks: now.marks, revision: now.revision, takenBy: now.takenBy)
    return next
  }

  /// Nil when the school has all of it.
  public func asking(_ saved: SavedRoll) -> RollOnDevice? {
    guard !saved.unseen.isEmpty else { return nil }
    var next = self
    next.input.earlier = []
    next.input.marks = saved.marks
    next.input.seen.marks = saved.marks
    next.input.seen.revision = saved.revision
    next.unseen = saved.unseen
    return next
  }

  /// Whoever the two said something different about.
  public var disputed: [Person] {
    guard let theirs else { return [] }
    return students.filter { input.marks[$0.id] != theirs.marks[$0.id] }
  }

  /// Of two people's words, theirs for `ids` and this teacher's for the rest. Someone this device
  /// never showed stays as they said.
  public func takingTheirs(for ids: Set<String>) -> RollMarks {
    let theirs = theirs?.marks ?? [:]
    let shown = Set(students.map(\.id))
    var marks = theirs.filter { !shown.contains($0.key) }
    for id in shown { marks[id] = ids.contains(id) ? theirs[id] : input.marks[id] }
    return marks
  }

  /// What its teacher says to a question of ours, on top of what's saved now.
  public func answered(_ marks: RollMarks) -> RollOnDevice {
    var next = self
    next.input.earlier = []
    next.input.marks = marks
    next.input.seen.marks = theirs?.marks ?? input.seen.marks
    next.input.seen.revision = theirs?.revision ?? input.seen.revision
    next.input.seen.students += unseen.map(\.id)
    next.theirs = nil
    next.unseen = []
    return next
  }
}

/// What the attendance screen starts from: what this device last said about the class, or else what
/// the school has.
public struct RollBase: Equatable, Sendable {
  public let roll: Roll
  public let waiting: Waiting<RollOnDevice>?

  public init(_ roll: Roll, waiting: Waiting<RollOnDevice>?) {
    self.roll = roll
    self.waiting = waiting
  }

  /// Somebody said "Done" before, so no marks means everyone was here.
  public var isTaken: Bool { waiting != nil || roll.revision > 0 }
  public var marks: RollMarks { waiting?.content.input.marks ?? roll.marks }

  /// What was on the screen when each student was tapped, so what somebody else said since is a
  /// question and never lost.
  private func seen(by taps: RollTaps) -> SeenRoll {
    var seen =
      waiting?.content.input.seen
      ?? SeenRoll(marks: taps.seen(over: roll.marks), revision: roll.revision, students: [])
    seen.students = roll.students.map(\.id)
    return seen
  }

  /// Says who isn't there, everybody else on the screen being here. Nil where the class has no
  /// attendance to take.
  public func taking(_ taps: RollTaps, at now: Date) -> RollOnDevice? {
    guard let slot = roll.slot else { return nil }
    let marks = taps.now(over: marks)

    return RollOnDevice(
      input: RollToSend(
        by: roll.seenBy, classID: roll.classID, classSubjectID: slot.classSubjectID,
        day: roll.day, slot: slot.slot, takenAt: now, marks: marks, seen: seen(by: taps)),
      codes: roll.codes, languages: roll.languages,
      // Two children with one name can need their family's to be told apart, which a device never keeps.
      students: roll.students.map { RollOnDevice.Person(id: $0.id, name: $0.name.kept) },
      here: roll.countHere(marks))
  }
}

extension RollOnDevice {
  /// Said again before the school answered the last one.
  public func after(_ before: Waiting<RollOnDevice>?) -> RollOnDevice {
    var next = self
    if let before { next.input.earlier = before.content.input.earlier + [before.key] }
    return next
  }
}
