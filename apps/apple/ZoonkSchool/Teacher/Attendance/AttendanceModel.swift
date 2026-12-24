import Observation

/// Who's missing in one class. Nothing counts until "Done", and another day or lesson starts with
/// none of this one's taps.
@MainActor
@Observable
final class AttendanceModel {
  private(set) var place: RollPlace
  /// Nil until the first tap.
  private var edits: RollMarks?
  /// Whoever was tapped last, unless a second tap brought them back.
  private(set) var pickedID: String?

  init(place: RollPlace) {
    self.place = place
  }

  func marks(over base: RollBase) -> RollMarks { edits ?? base.marks }

  func mark(_ student: String, as code: RollCode?, over base: RollBase) {
    var next = marks(over: base)
    next[student] = code?.key
    edits = next
    pickedID = code == nil ? nil : student
  }

  /// The faces then say who's missing, to be put right with a tap before "Done".
  func keepCards(_ seen: Set<String>, over base: RollBase) {
    edits = base.roll.marks(fromCards: seen, over: marks(over: base))
    pickedID = nil
  }

  func open(day: String, slot: Int? = nil) {
    place.day = day
    place.slot = slot
    edits = nil
    pickedID = nil
  }
}
