import Foundation
import Testing
import ZoonkCore
import ZoonkSchoolCore

/// Who a class's record says was away. Two people take it, a phone sends it late, and a wrong one
/// sends somebody looking for a child who's in the room.
@MainActor
struct RollTests {
  private let away = RollCode(key: "A", label: ["en": "Away"], meaning: .unexcused)
  private let late = RollCode(key: "L", label: ["en": "Late"], meaning: .late)
  private let excused = RollCode(key: "E", label: ["en": "Excused"], meaning: .excused)

  @Test func cardsSayWhoIsHereAndKeepWhatWasKnownOfWhoIsnt() {
    let roll = roll(["ana", "bo", "cy", "di"])
    let marks = roll.marks(
      fromCards: ["ana", "bo"], over: ["ana": "L", "bo": "A", "cy": "E"])
    #expect(marks == ["ana": "L", "cy": "E", "di": "A"])
    #expect(roll.countHere(marks) == 2)
  }

  /// Weeks before the first day, which is when a new school looks around.
  @Test func aClassWhoseYearHasntStartedStillHasItsCalendar() {
    var roll = roll(["ana"])
    #expect(roll.daysSoFar == "2026-08-01"..."2026-12-24")
    roll = Roll(
      classID: "c", className: "6A", day: "2026-12-25", today: "2026-12-25",
      yearStarts: "2027-02-01", codes: [], languages: ["en"], isOpen: false, revision: 0,
      seenBy: "t", slot: nil, students: [])
    #expect(roll.daysSoFar == "2026-12-25"..."2026-12-25")
  }

  @Test func oneSaidAgainNamesTheOneBeforeItAndKeepsWhatWasSeenFirst() throws {
    let first = try #require(
      RollBase(roll(["ana", "bo"]), waiting: nil).saying(["ana": "A"]))
    let waiting = waiting(first)
    let again = try #require(
      RollBase(roll(["ana", "bo"], revision: 4), waiting: waiting)
        .saying(["ana": "A", "bo": "A"])?.after(waiting))

    #expect(again.input.earlier == [waiting.key])
    #expect(again.input.seen.revision == 0)
    #expect(again.input.marks == ["ana": "A", "bo": "A"])
  }

  @Test func whatTheDeviceKeepsHoldsNoFamilyName() throws {
    var ava = roll(["ava"])
    ava.students = [
      Roll.Student(
        id: "ava", personID: "p",
        name: ShownName(full: "Ava Miles", initials: "AM", kept: "Ava M. · 3", short: "Ava Miles"))
    ]
    let kept = try #require(RollBase(ava, waiting: nil).saying(["ava": "A"]))
    #expect(!String(decoding: try JSONEncoder().encode(kept), as: UTF8.self).contains("Miles"))
    #expect(kept.students.map(\.name) == ["Ava M. · 3"])
  }

  @Test func aColleaguesWordOnTheSameStudentWaitsForTheTeacherToChoose() throws {
    let mine = try #require(
      RollBase(roll(["ana", "bo", "cy"]), waiting: nil).saying(["ana": "A", "cy": "A"]))
    let asked = mine.asking(
      roll(["ana", "bo", "cy", "new"], revision: 3, marks: ["bo": "L", "cy": "A", "new": "A"]))
    #expect(!asked.isReady)
    #expect(asked.disputed.map(\.id) == ["ana", "bo"])

    let marks = asked.takingTheirs(for: ["bo"])
    #expect(marks == ["ana": "A", "bo": "L", "cy": "A", "new": "A"])
    let answered = asked.answered(marks)
    #expect(answered.isReady)
    #expect(answered.input.seen.revision == 3)
    #expect(answered.input.seen.marks == ["bo": "L", "cy": "A", "new": "A"])
  }

  @Test func whoJoinedMeanwhileIsAskedAboutByName() throws {
    let mine = try #require(
      RollBase(roll(["ana"]), waiting: nil).saying(["ana": "A"]))
    #expect(mine.asking(SavedRoll(marks: ["ana": "A"], revision: 1, here: 0, of: 1)) == nil)
    let asked = try #require(
      mine.asking(
        SavedRoll(
          marks: ["ana": "A"], revision: 1, here: 1, of: 2,
          unseen: [.init(id: "cy", name: "Cy")])))
    #expect(!asked.isReady)

    let answered = asked.answered(["ana": "A", "cy": "A"])
    #expect(answered.input.seen.students == ["ana", "cy"])
    #expect(answered.input.seen.revision == 1)
  }

  @Test func whatWasJustSavedShowsWithNothingAskedAgain() throws {
    var shown = roll(["ana", "bo"])
    shown.slots = [Roll.Slot(slot: 1), Roll.Slot(slot: 2)]
    let sent = try #require(RollBase(shown, waiting: nil).saying(["ana": "A"])).input
    let saved = SavedRoll(marks: ["ana": "A"], revision: 1, here: 1, of: 2)

    let settled = shown.settled(by: sent, saved)
    #expect(settled.marks == ["ana": "A"])
    #expect(settled.revision == 1)
    #expect(settled.slots.map(\.isTaken) == [true, false])

    // The same class's next lesson keeps its own marks.
    var next = shown
    next.slot = Roll.Slot(slot: 2)
    #expect(next.settled(by: sent, saved).marks.isEmpty)
    #expect(next.settled(by: sent, saved).slots.map(\.isTaken) == [true, false])
  }

  @Test func aNewerListUnderTheTapsKeepsWhatOthersSaidSince() throws {
    var taps = RollTaps()
    let old = roll(["ana", "bo", "cy"], marks: ["cy": "E"])
    taps.say(["ana": "A", "cy": "E"], over: old.marks)
    taps.say([:], over: old.marks)

    // Meanwhile the office said that Bo is excused, and so is Ana.
    let newer = RollBase(
      roll(["ana", "bo", "cy"], revision: 3, marks: ["ana": "E", "bo": "E", "cy": "E"]),
      waiting: nil)
    taps.say(["ana": "L", "bo": "E"], over: newer.marks)
    #expect(taps.now(over: newer.marks) == ["ana": "L", "bo": "E"])

    let sent = try #require(newer.taking(taps, at: .now)).input
    #expect(sent.marks == ["ana": "L", "bo": "E"])
    #expect(sent.seen.marks == ["bo": "E", "cy": "E"])
    #expect(sent.seen.revision == 3)
  }

  private func waiting(_ content: RollOnDevice) -> Waiting<RollOnDevice> {
    Waiting(
      key: UUID(), kind: "roll", place: content.place, owner: "grace", label: "6A", saidAt: .now,
      content: content)
  }

  private func roll(_ ids: [String], revision: Int = 0, marks: RollMarks = [:]) -> Roll {
    Roll(
      classID: "6A", className: "6A", day: "2026-12-24", today: "2026-12-24",
      yearStarts: "2026-08-01", codes: [away, late, excused], languages: ["en"],
      revision: revision, seenBy: "grace", takenBy: "Dana Cole", slot: Roll.Slot(slot: 1),
      students: ids.map {
        Roll.Student(
          id: $0, personID: $0, name: ShownName(full: $0, initials: $0, kept: $0, short: $0),
          code: marks[$0])
      })
  }
}

extension RollBase {
  /// With taps that make the list say `marks`.
  fileprivate func saying(_ marks: RollMarks) -> RollOnDevice? {
    var taps = RollTaps()
    taps.say(marks, over: self.marks)
    return taking(taps, at: .now)
  }
}
