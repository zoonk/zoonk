import XCTest

@testable import ZoonkCore

final class TimelineScaleTests: XCTestCase {
  func testTimelineSeparatesNearbyDatesAndKeepsGuessesOnTheirSideOfTheAnchor() {
    let fields = TimelineFields(
      anchors: [.init(label: "Treaty", year: 3)], end: 2000,
      events: [.init(id: "a", label: "First", year: -1), .init(id: "b", label: "Second", year: 1)],
      start: -3000)
    XCTAssertEqual(fields.hits([.init(id: "a", year: -1), .init(id: "b", year: 2)]), ["a", "b"])
    XCTAssertEqual(fields.hits([.init(id: "a", year: 1), .init(id: "b", year: 1)]), ["b"])
    XCTAssertFalse(fields.accepts(3, for: fields.events[1]))
    XCTAssertFalse(fields.accepts(4, for: fields.events[1]))
  }
}
