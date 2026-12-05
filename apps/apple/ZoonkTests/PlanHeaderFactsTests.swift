import XCTest

@testable import Zoonk

final class PlanHeaderFactsTests: XCTestCase {
  func testAPausedGoalCountsNoDaysToItsOwnDate() throws {
    let plan = try goalPlanFixture(targetDate: "2027-03-05")

    XCTAssertEqual(plan.daysLeft(isExam: false, isPaused: false), 60)
    XCTAssertNil(plan.daysLeft(isExam: false, isPaused: true))
  }

  func testAPausedExamStillCountsDownToItsDay() throws {
    let plan = try goalPlanFixture(targetDate: "2027-03-05")

    XCTAssertEqual(plan.daysLeft(isExam: true, isPaused: true), 60)
  }

  func testAMonthsYearIsSmallWithItsOwnUnitAndJoiningWord() {
    let cases = [
      ("en", "Dec", " 2026"), ("es", "dic", " 2026"), ("pt", "dez.", " de 2026"),
      ("fr", "déc.", " 2026"), ("de", "Dez.", " 2026"), ("it", "dic", " 2026"),
      ("ja", "12月", "2026年"), ("ko", "12월", "2026년 "), ("tr", "Ara", " 2026"),
      ("pl", "gru", " 2026"),
    ]

    for (identifier, month, year) in cases {
      let (text, range) = PlanDate.monthAndYear(
        "2026-12-14", locale: formattingLocale(identifier))
      let small = range.map { String(text[$0]) }

      XCTAssertEqual(small, year, identifier)
      XCTAssertEqual(text.replacingOccurrences(of: year, with: ""), month, identifier)
    }
  }

  func testAnEndDateNotSetSaysOnlyThat() {
    let value = PlanEndDateValue(target: nil, isExam: false, today: "2027-01-04")

    XCTAssertEqual(value.shown, "None set")
    XCTAssertFalse(value.isDate)
  }

  func testAnEndDateNotSetSaysTheEstimatedFinishAsEveryEstimate() {
    let day = PlanEndDateValue(
      target: nil, finish: ("2027-01-22", .day), isExam: false, today: "2027-01-04")
    let month = PlanEndDateValue(
      target: nil, finish: ("2027-04-20", .month), isExam: false, today: "2027-01-04")
    let nextYearsMonth = PlanEndDateValue(
      target: nil, finish: ("2028-04-20", .month), isExam: false, today: "2027-01-04")

    XCTAssertEqual(day.shown, "Jan 22", "an estimate is said aloud, never marked")
    XCTAssertEqual(day.spoken, "About Jan 22")
    XCTAssertTrue(day.isDate)
    XCTAssertEqual(month.shown, "Apr 2027", "a month always names its year")
    XCTAssertEqual(month.spoken, "About Apr 2027")
    XCTAssertEqual(nextYearsMonth.shown, "Apr 2028")
  }

  func testAnEndDateNotSetSaysTenPlusYearsPastTheYearsAPlanLaysOut() {
    let value = PlanEndDateValue(
      target: nil, finishesLater: true, isExam: false, today: "2027-01-04")

    XCTAssertEqual(value.shown, "10+ years")
    XCTAssertFalse(value.isDate)
  }

  func testTheFinishReadoutNamesItsMonthsYearEvenInThisYear() {
    XCTAssertEqual(PlanDate.finishText("2027-04-20", grain: .month), "April 2027")
  }

  func testTheExamAxisAndDateLeafNameOnlyYearsOtherThanToday() {
    let today = "2026-12-03"

    XCTAssertEqual(PlanDate.text("2026-12-27", today: today), "Dec 27")
    XCTAssertNil(PlanDate.leaf("2026-12-27", today: today).year)
    XCTAssertEqual(PlanDate.text("2027-11-14", today: today), "Nov 14, 2027")
    XCTAssertEqual(PlanDate.leaf("2027-11-14", today: today).year, "2027")
    XCTAssertEqual(PlanDate.longDay("2027-11-14", today: today), "November 14, 2027")
  }

  func testASetEndDateWinsOverTheEstimatedFinish() {
    let value = PlanEndDateValue(
      target: ("2027-03-05", false, .day), finish: ("2027-01-22", .day), isExam: false,
      today: "2027-01-04")

    XCTAssertEqual(value.shown, "Mar 5")
  }

  func testTheDailyTimeNamesTheWeekendsOwnTime() throws {
    let weekdays = try shape(weekend: nil)
    let both = try shape(weekend: 30)

    XCTAssertEqual(dailyTimeText(weekdays).text, "20\u{00A0}min")
    XCTAssertFalse(dailyTimeText(weekdays).hasWeekend)
    XCTAssertEqual(dailyTimeText(both).text, "20\u{00A0}min · 30\u{00A0}min weekends")
    XCTAssertTrue(dailyTimeText(both).hasWeekend)
  }

  func testTheDailyTimeSaysADayOutsideItsOwnSetting() throws {
    let weekdays = try shape(weekend: nil)
    let both = try shape(weekend: 30)

    XCTAssertEqual(dailyTimeText(weekdays, perDay: true).text, "20\u{00A0}min a day")
    XCTAssertEqual(
      dailyTimeText(both, perDay: true).text, "20\u{00A0}min · 30\u{00A0}min weekends")
  }

  private func shape(weekend: Int?) throws -> GoalPlan.WeekShape {
    let json = """
      {
        "canDiffer": true, "weekdayDays": [1, 2, 3, 4, 5], "weekdays": 20,
        "weekend": \(weekend.map(String.init) ?? "null"), "weekendDays": [0, 6]
      }
      """
    return try JSONDecoder().decode(GoalPlan.WeekShape.self, from: Data(json.utf8))
  }
}
