import XCTest

@testable import Zoonk

final class PaneSpaceTests: XCTestCase {
  func testHingeSetsThePageWidthsInsteadOfTheTabletShare() {
    let book = PaneSpace(width: 867, hinge: 455.5...495.5)
    XCTAssertEqual(
      book.pages(primaryShare: 0.66, stacked: false), .init(primary: 455.5, gap: 40))
    XCTAssertEqual(
      book.pages(primaryShare: 0.62, stacked: true), .init(primary: 455.5, gap: 40))
    XCTAssertNil(PaneSpace(width: 867).panes(primaryShare: 0.66))
    XCTAssertNil(PaneSpace(width: 867, hinge: 480...520).panes(primaryShare: 0.5))
  }
}
