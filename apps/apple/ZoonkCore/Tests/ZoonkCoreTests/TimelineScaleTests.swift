import XCTest

@testable import ZoonkCore

final class TimelineScaleTests: XCTestCase {
  func testTakesAGuessAsCloseUntilSomethingElseComesBetween() {
    let fields = TimelineFields(
      anchors: [.init(label: "Treaty", year: 1520)], end: 2000,
      events: [
        .init(id: "a", label: "First", year: 1550), .init(id: "b", label: "Second", year: 1900),
      ],
      start: 1000)
    let (first, second) = (fields.events[0], fields.events[1])

    XCTAssertNil(fields.way(from: 1945, to: second), "within 5% of the line")
    XCTAssertEqual(fields.way(from: 1960, to: second), .earlier)
    XCTAssertEqual(fields.way(from: 1700, to: second), .later)
    XCTAssertNil(fields.way(from: 1595, to: first))
    XCTAssertEqual(fields.way(from: 1510, to: first), .later, "the treaty comes between")
  }

  func testSpreadsLabelsWithoutReorderingThem() {
    let spread = TimelineScale.spread([100, 10, 95], gap: 20, top: 10, bottom: 110)
    XCTAssertEqual(spread, [110, 10, 90])
  }
}
