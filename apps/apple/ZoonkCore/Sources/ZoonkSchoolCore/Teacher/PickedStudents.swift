/// Which students of a class something is for, such as its minutes a week.
public struct PickedStudents: Equatable, Sendable {
  public private(set) var picked: Set<String>
  private let here: [String]

  /// `saved` is empty for the whole class. Whoever left the class since isn't picked any more, and
  /// with all of them gone it starts as a new one does, with everybody.
  public init(here: [String], saved: [String]) {
    let left = Set(saved).intersection(here)
    self.here = here
    picked = left.isEmpty ? Set(here) : left
  }

  public var isEveryone: Bool { !here.isEmpty && picked == Set(here) }

  /// What's saved: nobody listed is the whole class, whoever joins it later too.
  public var listed: [String] { isEveryone ? [] : here.filter(picked.contains) }

  public mutating func toggle(_ id: String) { picked.formSymmetricDifference([id]) }

  public mutating func toggleEveryone() { picked = isEveryone ? [] : Set(here) }
}
