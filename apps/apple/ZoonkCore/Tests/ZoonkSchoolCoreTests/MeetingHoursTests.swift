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

  /// A Tuesday, with a family at five.
  private let tuesday = WeekHour(day: "2027-01-12", hour: 8)

  @Test func aFamilyBookedForTodayIsStillThereThatMorning() {
    let five = WeekHour(day: "2027-01-12", hour: 17)
    let week = MeetingWeekDays(now: tuesday, weeksAhead: 0, after: 15, meetings: [five])

    #expect(
      week.days == ["2027-01-12", "2027-01-13", "2027-01-14", "2027-01-15", "2027-01-18"])
    #expect(week.hours == 15...20)
    #expect(!week.hasBegun(five))
    #expect(week.hasBegun(WeekHour(day: "2027-01-12", hour: 8)))
  }

  @Test func aWeekendDayIsThereOnceItHasAMeeting() {
    let saturday = WeekHour(day: "2027-01-16", hour: 9)
    let week = MeetingWeekDays(now: tuesday, weeksAhead: 0, after: 15, meetings: [saturday])

    #expect(week.days.contains("2027-01-16"))
    #expect(!week.days.contains("2027-01-17"))
    #expect(week.hours == 9...20)
  }

  @Test func aDayThatsOverGivesWayToTomorrow() {
    let late = WeekHour(day: "2027-01-12", hour: 20)
    let empty = MeetingWeekDays(now: late, weeksAhead: 0, after: 15, meetings: [])
    #expect(empty.days.first == "2027-01-13")

    let still = MeetingWeekDays(now: late, weeksAhead: 0, after: 15, meetings: [late])
    #expect(still.days.first == "2027-01-12")
  }

  @Test func otherHoursAreSentToTheMinute() {
    let evening = Evening(day: "2027-01-16", from: 18 * 60 + 30, to: 19 * 60 + 30)

    #expect([evening.starts, evening.ends] == ["18:30", "19:30"])
    #expect(MeetingWeekDays.saturday(after: "2027-01-12") == "2027-01-16")
    #expect(MeetingWeekDays.saturday(after: "2027-01-16") == "2027-01-23")
  }
}
