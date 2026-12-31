import XCTest

@testable import Zoonk

final class PlanHeaderFactsTests: XCTestCase {
  func testTheExamAxisAndDateLeafNameOnlyYearsOtherThanToday() {
    let today = "2026-12-03"

    XCTAssertEqual(PlanDate.text("2026-12-27", today: today), "Dec 27")
    XCTAssertNil(PlanDate.leaf("2026-12-27", today: today).year)
    XCTAssertEqual(PlanDate.text("2027-11-14", today: today), "Nov 14, 2027")
    XCTAssertEqual(PlanDate.leaf("2027-11-14", today: today).year, "2027")
    XCTAssertEqual(PlanDate.longDay("2027-11-14", today: today), "November 14, 2027")
  }
}
