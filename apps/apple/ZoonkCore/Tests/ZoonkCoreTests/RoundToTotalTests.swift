import XCTest

@testable import ZoonkCore

/// Expected values are what main's `roundToTotal` returns for the same rows.
final class RoundToTotalTests: XCTestCase {
  func testRowsAddUpToTheRoundedTotal() {
    XCTAssertEqual(roundToTotal([12.5, 9, 7.5, 6]), [13, 9, 7, 6])
    XCTAssertEqual(roundToTotal([1.68, 6.72]), [2, 6])
    XCTAssertEqual(roundToTotal([0, 0]), [0, 0])
    XCTAssertEqual(roundToTotal([]), [])
  }
}
