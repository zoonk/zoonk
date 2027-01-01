import Foundation
import Observation

/// Who's missing in one class. Nothing counts until "Done", and another day or lesson starts with
/// none of this one's taps.
@MainActor
@Observable
final class AttendanceModel {
  private(set) var place: RollPlace
  private var taps = RollTaps()
  /// Whoever was tapped last, unless a second tap brought them back.
  private(set) var pickedID: String?
  private(set) var alerts = RollAlerts()

  init(place: RollPlace) {
    self.place = place
  }

  func marks(over base: RollBase) -> RollMarks { taps.now(over: base.marks) }

  func taking(_ base: RollBase) -> RollOnDevice? { base.taking(taps, at: .now) }

  func mark(_ student: String, as code: RollCode?, over base: RollBase) {
    alerts.touch(base.roll)
    var next = marks(over: base)
    next[student] = code?.key
    taps.say(next, over: base.marks)
    pickedID = code == nil ? nil : student
  }

  /// The faces then say who's missing, to be put right with a tap before "Done".
  func keepCards(_ seen: Set<String>, over base: RollBase) {
    alerts.touch(base.roll)
    taps.say(base.roll.marks(fromCards: seen, over: marks(over: base)), over: base.marks)
    pickedID = nil
  }

  func open(day: String, slot: Int? = nil) {
    place.day = day
    place.slot = slot
    forgetTaps()
  }

  func forgetTaps() {
    taps = RollTaps()
    alerts = RollAlerts()
    pickedID = nil
  }
}
