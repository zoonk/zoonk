import XCTest

@testable import Zoonk

final class PlanHeaderFactsTests: XCTestCase {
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

  func testTheExamAxisAndDateLeafNameOnlyYearsOtherThanToday() {
    let today = "2026-12-03"

    XCTAssertEqual(PlanDate.text("2026-12-27", today: today), "Dec 27")
    XCTAssertNil(PlanDate.leaf("2026-12-27", today: today).year)
    XCTAssertEqual(PlanDate.text("2027-11-14", today: today), "Nov 14, 2027")
    XCTAssertEqual(PlanDate.leaf("2027-11-14", today: today).year, "2027")
    XCTAssertEqual(PlanDate.longDay("2027-11-14", today: today), "November 14, 2027")
  }
}
