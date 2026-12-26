import Foundation
import Testing
import ZoonkSchoolCore

/// The class on the card is the one whose attendance a teacher takes.
struct DayNowTests {
  private struct Meeting {
    let name: String
    let times: ClassTimes
  }

  private func meeting(
    _ name: String, _ start: Int?, _ end: Int?, roll: String? = nil, untaken: Bool = false
  ) -> Meeting {
    Meeting(
      name: name,
      times: ClassTimes(
        start: start.map(at), end: end.map(at), rollKey: roll ?? name, isUntaken: untaken))
  }

  private func now(_ day: [Meeting], _ minute: Int) -> DayNow<Meeting> {
    DayNow(day, at: at(minute), times: \.times)
  }

  private func at(_ minute: Int) -> Date { Date(timeIntervalSince1970: Double(minute) * 60) }

  @Test func theNextClassShowsTenMinutesEarlyAndNeverOverTheOneStillOn() {
    let day = [meeting("6A", 0, 50), meeting("7B", 55, 100), meeting("8C", 200, 250)]

    #expect(now(day, 48).current.map(\.name) == ["6A"])
    #expect(now(day, 50).current.map(\.name) == ["7B"])
    #expect(now(day, 50).later.map(\.name) == ["8C"])
    // Nothing on, it's the next one, however far.
    #expect(now(day, 120).current.map(\.name) == ["8C"])
    #expect(now(day, 300).current.isEmpty)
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
    // The class on now has the same roll, so its card already asks.
    #expect(now(day, 70).untaken.isEmpty)
  }
}
