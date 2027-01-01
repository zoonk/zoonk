import Foundation
import Testing
import ZoonkSchoolCore

/// The class on the cover is the one whose attendance a teacher takes.
struct DayNowTests {
  private struct Meeting {
    let name: String
    let times: ClassTimes
  }

  private func meeting(
    _ name: String, _ start: Int?, _ end: Int?, roll: String? = nil, untaken: Bool = false,
    told: Bool = false
  ) -> Meeting {
    Meeting(
      name: name,
      times: ClassTimes(
        start: start.map(at), end: end.map(at), rollKey: roll ?? name, isUntaken: untaken,
        isTold: told, isPlanned: true))
  }

  private func now(_ day: [Meeting], _ minute: Int) -> DayNow<Meeting> {
    DayNow(day, at: at(minute), times: \.times)
  }

  private func at(_ minute: Int) -> Date { Date(timeIntervalSince1970: Double(minute) * 60) }

  @Test func theNextClassShowsTenMinutesEarlyAndTheLastOnesQuestionWaits() {
    let day = [meeting("7B", 0, 50), meeting("8A", 50, 100), meeting("8C", 200, 250)]

    #expect(now(day, 39).current.map(\.name) == ["7B"])
    #expect(now(day, 39).unsaid.isEmpty)
    #expect(now(day, 41).current.map(\.name) == ["8A"])
    #expect(now(day, 41).unsaid.map(\.name) == ["7B"])
    // Nothing on, it's the next one, however far.
    #expect(now(day, 120).current.map(\.name) == ["8C"])
    #expect(now(day, 300).current.isEmpty)
  }

  @Test func aClassThatOwesItsAttendanceStaysUntilItEndsAndThenStillAsks() {
    let day = [meeting("7B", 0, 50, untaken: true), meeting("8A", 50, 100, untaken: true)]

    #expect(now(day, 45).current.map(\.name) == ["7B"])
    #expect(now(day, 55).untaken.map(\.name) == ["7B"])
  }

  @Test func aClassSomebodySpokeForLeavesItsPlaceToTheNext() {
    let day = [meeting("7B", 0, 50, told: true), meeting("8A", 120, 170)]
    #expect(now(day, 42).current.map(\.name) == ["8A"])
  }

  @Test func twoSchoolsAtTheSameHourShowBoth() {
    let day = [meeting("6A", 0, 50), meeting("night", 30, 80)]
    #expect(now(day, 10).current.map(\.name) == ["6A", "night"])
  }

  @Test func aRollForTheWholeDayIsAskedForOnce() {
    let day = [
      meeting("math", 0, 50, roll: "6A", untaken: true),
      meeting("art", 60, 100, roll: "6A", untaken: true),
      meeting("7B", 110, 150, untaken: true),
    ]

    #expect(now(day, 105).untaken.map(\.name) == ["math"])
    // The class on now has the same roll, so its cover already asks.
    #expect(now(day, 70).untaken.isEmpty)
  }

  @Test func aClassOpensItsPlanThenTakesAttendanceStartsAndAsksIfTheyFinished() {
    let untaken = meeting("7B", 20, 70, untaken: true).times
    let taken = meeting("7B", 20, 70).times

    #expect(untaken.step(at: at(0)) == .ready)
    #expect(untaken.step(at: at(15)) == .attendance)
    #expect(taken.step(at: at(25)) == .start)
    #expect(taken.step(at: at(63)) == .finish)
  }

  @Test func theRoadChecksWhatIsOverAndMarksWhatOwesItsAttendance() {
    func state(_ one: Meeting, _ minute: Int, isCurrent: Bool = false) -> RoadState {
      RoadState(
        of: one.times, isTaken: !one.times.isUntaken, isCurrent: isCurrent, at: at(minute))
    }

    #expect(state(meeting("7B", 0, 50), 60) == .done)
    #expect(state(meeting("7B", 0, 50, untaken: true), 60) == .untaken)
    #expect(state(meeting("7B", 0, 50), 10, isCurrent: true) == .now)
    #expect(state(meeting("7B", 100, 150), 10, isCurrent: true) == .plain)
    // Still packing up while the page is on the next one.
    #expect(state(meeting("7B", 0, 50), 45) == .done)
  }
}
