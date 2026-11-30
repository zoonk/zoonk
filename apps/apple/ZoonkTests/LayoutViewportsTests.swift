#if DEBUG
  import XCTest

  @testable import Zoonk

  final class LayoutViewportsTests: XCTestCase {
    func testAFullWidthListCellShowsInsideARegularWidthColumn() {
      let viewports = LayoutViewports(window: CGRect(x: 0, y: 24, width: 1032, height: 1344))
      let column = CGRect(x: 132, y: 80, width: 768, height: 1190)
      let cell = CGRect(x: 0, y: 120, width: 1032, height: 44)

      XCTAssertTrue(viewports.shows(cell, clips: [column], listCell: true))
      XCTAssertFalse(viewports.shows(cell, clips: [column]))
    }

    func testTheBarsAndSideOfTheViewportStillExcludeListCells() {
      let viewports = LayoutViewports(window: CGRect(x: 0, y: 24, width: 1032, height: 1344))
      let column = CGRect(x: 132, y: 80, width: 768, height: 1190)

      XCTAssertFalse(
        viewports.shows(
          CGRect(x: 0, y: 70, width: 1032, height: 44), clips: [column], listCell: true))
      XCTAssertFalse(
        viewports.shows(
          CGRect(x: 0, y: 120, width: 100, height: 44), clips: [column], listCell: true))
    }
  }
#endif
