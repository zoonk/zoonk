import Testing
import ZoonkSchoolCore

/// What families are offered is the hours their teacher pressed.
struct MeetingHoursTests {
  @Test func hoursInARowAreOneEveningAndAGapStartsAnother() {
    let hours = [
      WeekHour(day: "2027-01-14", hour: 19), WeekHour(day: "2027-01-13", hour: 23),
      WeekHour(day: "2027-01-14", hour: 18), WeekHour(day: "2027-01-14", hour: 9),
    ]

    #expect(
      hours.evenings.map { [$0.day, $0.starts, $0.ends] } == [
        ["2027-01-13", "23:00", "23:59"], ["2027-01-14", "09:00", "10:00"],
        ["2027-01-14", "18:00", "20:00"],
      ])
  }
}
