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

    func testPinnedChromeCutsOnlyTheColumnItOverlaps() {
      let viewports = LayoutViewports(window: CGRect(x: 0, y: 24, width: 800, height: 900))
      let row = CGRect(x: 420, y: 140, width: 360, height: 56)
      let pinnedHeader = CGRect(x: 400, y: 106, width: 400, height: 58)
      let besideIt = CGRect(x: 0, y: 106, width: 400, height: 58)

      XCTAssertFalse(viewports.shows(row, clips: [], coveredBy: [pinnedHeader]))
      XCTAssertTrue(viewports.shows(row, clips: [], coveredBy: [besideIt]))
      XCTAssertTrue(
        viewports.shows(row.offsetBy(dx: 0, dy: 24), clips: [], coveredBy: [pinnedHeader]))
    }
  }
#endif
