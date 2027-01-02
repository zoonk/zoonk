import Testing
import ZoonkSchoolCore

/// A health alert that pushes the faces down puts another child under the teacher's finger, who is
/// then marked away and whose family is told.
struct RollAlertsTests {
  @Test func anAlertThatComesAfterATapLeavesTheFacesWhereTheyAre() {
    let kept = roll(["ana": [], "ben": ["Asthma"]])
    var alerts = RollAlerts()
    #expect(alerts.onFace(of: kept.students[1]) == ["Asthma"])

    alerts.touch(kept)
    let read = roll(["ana": ["Peanuts"], "ben": ["Asthma"]])
    #expect(read.students.map(alerts.onFace) == [[], ["Asthma"]])
    #expect(alerts.late(in: read).map(\.student.id) == ["ana"])
    #expect(alerts.late(in: read).map(\.alerts) == [["Peanuts"]])

    alerts.touch(read)
    #expect(alerts.onFace(of: read.students[0]) == [])
  }

  @Test func anAlertThatComesBeforeAnyTapIsOnTheFace() {
    let read = roll(["ana": ["Peanuts"]])
    let alerts = RollAlerts()
    #expect(alerts.onFace(of: read.students[0]) == ["Peanuts"])
    #expect(alerts.late(in: read).isEmpty)
  }

  /// A phone that was asleep all night still has yesterday's count.
  @Test func yesterdaysAttendanceSaysNothingOfToday() {
    let read = (day: "2026-12-24", slot: 2)
    #expect(
      RollPlace.today("2026-12-24", of: "7B", read: read)
        == RollPlace(classID: "7B", day: "2026-12-24", slot: 2))
    #expect(
      RollPlace.today("2026-12-25", of: "7B", read: read)
        == RollPlace(classID: "7B", day: "2026-12-25"))
  }

  private func roll(_ alerts: KeyValuePairs<String, [String]>) -> Roll {
    Roll(
      classID: "7B", className: "7B", day: "2026-12-25", today: "2026-12-25",
      yearStarts: "2026-08-24", codes: [], languages: ["en"], isOpen: true, revision: 0,
      seenBy: "t", slot: nil,
      students: alerts.map { id, alerts in
        Roll.Student(
          id: id, personID: id, name: ShownName(full: id, initials: "A", kept: id, short: id),
          alerts: alerts)
      })
  }
}
