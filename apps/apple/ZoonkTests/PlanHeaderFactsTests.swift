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
      ("en", "Dec", " 2026"), ("pt", "dez.", " de 2026"), ("ja", "12月", "2026年"),
      ("ko", "12월", "2026년 "),
    ]

    for (identifier, month, year) in cases {
      let (text, range) = PlanDate.monthAndYear(
        "2026-12-14", locale: formattingLocale(identifier))
      let small = range.map { String(text[$0]) }

      XCTAssertEqual(small, year, identifier)
      XCTAssertEqual(text.replacingOccurrences(of: year, with: ""), month, identifier)
    }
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

  func testTheExamAxisAndDateLeafNameOnlyYearsOtherThanToday() {
    let today = "2026-12-03"

    XCTAssertEqual(PlanDate.text("2026-12-27", today: today), "Dec 27")
    XCTAssertNil(PlanDate.leaf("2026-12-27", today: today).year)
    XCTAssertEqual(PlanDate.text("2027-11-14", today: today), "Nov 14, 2027")
    XCTAssertEqual(PlanDate.leaf("2027-11-14", today: today).year, "2027")
    XCTAssertEqual(PlanDate.longDay("2027-11-14", today: today), "November 14, 2027")
  }
}
