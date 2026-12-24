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

  func testASpreadOffAHingeNeedsAWindowWiderThanItIsTallAndSomethingToLookAt() {
    let portrait = CGSize(width: 1032, height: 1376)
    XCTAssertNil(
      PaneSpace(width: 1032).panes(
        primaryShare: 0.5, stacked: false, window: portrait, reading: .page))

    let landscape = CGSize(width: 1376, height: 1032)
    XCTAssertEqual(
      PaneSpace(width: 1376).panes(
        primaryShare: 0.5, stacked: false, window: landscape, reading: .page),
      .init(primary: 688, gap: 0))
    XCTAssertNil(
      PaneSpace(width: 1376).panes(
        primaryShare: 0.5, stacked: false, window: landscape,
        reading: SpreadReading(hasPassage: true)))

    let phone = CGSize(width: 956, height: 440)
    XCTAssertEqual(
      PaneSpace(width: 832).panes(primaryShare: 0.5, stacked: false, window: phone),
      .init(primary: 416, gap: 0))
    XCTAssertEqual(
      PaneSpace(width: 867, hinge: 413...453).panes(
        primaryShare: 0.5, stacked: false, window: CGSize(width: 867, height: 900)),
      .init(primary: 413, gap: 40))
  }
}
