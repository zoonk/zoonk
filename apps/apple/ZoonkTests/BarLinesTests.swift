import XCTest

@testable import Zoonk

/// A phone's bar shares its lines as main's and Android's do.
final class BarLinesTests: XCTestCase {
  private typealias Slot = BarLinesLayout.Slot

  private func lines(
    _ slots: [Slot], width: CGFloat, isWide: Bool = false, stacks: Bool = false
  ) -> [[Int]] {
    BarLinesLayout.lines(slots, width: width, gap: 8, isWide: isWide, stacks: stacks)
      .map { $0.map(\.0) }
  }

  private func widths(
    _ slots: [Slot], width: CGFloat, isWide: Bool = false, scale: CGFloat = 1
  ) -> [[CGFloat]] {
    BarLinesLayout.lines(slots, width: width, gap: 8, isWide: isWide, scale: scale)
      .map { $0.map(\.1) }
  }

  func testAnAnswerTakesTheLineAboveTheMainActionAndAskEvenWhenTheyFit() {
    let slots = [
      Slot(oneLine: 140), Slot(oneLine: 92, isMain: true),
      Slot(oneLine: 44, isGlyph: true),
    ]

    XCTAssertEqual(lines(slots, width: 358), [[0], [1, 2]])
    XCTAssertEqual(widths(slots, width: 358), [[358], [306, 44]])
  }

  func testAShortSecondActionStaysBesideTheMainOneUntilTheyDontFit() {
    let slots = [
      Slot(oneLine: 90, staysBeside: true), Slot(oneLine: 92, isMain: true),
      Slot(oneLine: 44, isGlyph: true),
    ]

    XCTAssertEqual(widths(slots, width: 358), [[90, 208, 44]])
    XCTAssertEqual(lines(slots, width: 220), [[0], [1, 2]])
  }

  func testReplayStaysBesideTheMainActionAndTheSecondLabelMovesAbove() {
    let slots = [
      Slot(oneLine: 44, isGlyph: true), Slot(oneLine: 160), Slot(oneLine: 130, isMain: true),
    ]

    XCTAssertEqual(lines(slots, width: 370), [[1], [0, 2]])
    XCTAssertEqual(widths(slots, width: 370), [[370], [44, 318]])
  }

  func testThreeLabeledButtonsTakeSeparateLinesOnACompactBar() {
    let slots = [
      Slot(oneLine: 100), Slot(oneLine: 90), Slot(oneLine: 80, isMain: true),
    ]

    XCTAssertEqual(widths(slots, width: 358), [[358], [358], [358]])
  }

  func testALongMainLabelCanWrapWithReplayAndAskOnItsLine() {
    let slots = [
      Slot(oneLine: 64, isGlyph: true), Slot(oneLine: 180, isMain: true),
      Slot(oneLine: 64, isGlyph: true),
    ]

    XCTAssertEqual(widths(slots, width: 200), [[64, 56, 64]])
  }

  func testAccessibilitySizesKeepBackReplayAndAskTogetherWhenCheckNeedsTheLine() {
    let slots = [
      Slot(oneLine: 68, isGlyph: true, isWayBack: true), Slot(oneLine: 200),
      Slot(oneLine: 68, isGlyph: true), Slot(oneLine: 150, isMain: true),
      Slot(oneLine: 68, isGlyph: true),
    ]

    let rows = BarLinesLayout.lines(slots, width: 288, gap: 8, stacks: true)

    XCTAssertEqual(rows.map { $0.map(\.0) }, [[1], [0, 2, 4], [3]])
    XCTAssertEqual(rows.map { $0.map(\.1) }, [[288], [68, 68, 68], [288]])
    XCTAssertEqual(lines(slots, width: 420, stacks: true), [[1], [0, 2, 3, 4]])
  }

  func testEveryWidthIsWholePixelsSoNoLabelLosesAFractionOfItsLineToDrawing() {
    // Two labels in an iPhone Duo pane, at 3 pixels a point.
    let slots = [Slot(oneLine: 131.2), Slot(oneLine: 100.5, isMain: true)]

    let row = widths(slots, width: 351.4, scale: 3)

    XCTAssertEqual(row.count, 1)
    XCTAssertGreaterThanOrEqual(row[0][0], 131.2)
    for width in row[0] {
      XCTAssertEqual((width * 3).rounded(), width * 3, accuracy: 0.0001)
    }
  }

  func testOnAWideBarButtonsThatDontFitWrapRatherThanSqueeze() {
    let slots = [Slot(oneLine: 260), Slot(oneLine: 220), Slot(oneLine: 160, isMain: true)]

    XCTAssertEqual(widths(slots, width: 600, isWide: true), [[260, 220], [160]])
  }

  func testAtAccessibilitySizesEachLabeledButtonTakesALineWithTheAskBesideTheMainAction() {
    let slots = [
      Slot(oneLine: 100), Slot(oneLine: 90, isMain: true), Slot(oneLine: 44, isGlyph: true),
    ]

    XCTAssertEqual(lines(slots, width: 358, stacks: true), [[0], [1, 2]])
    XCTAssertEqual(
      BarLinesLayout.lines(slots, width: 358, gap: 8, stacks: true).map { $0.map(\.1) },
      [[358], [306, 44]])
  }

  func testASheetsFooterStacksItsAnswersWithTheMainOneOnTopOnAPhone() {
    let slots = [Slot(oneLine: 80), Slot(oneLine: 130, isMain: true)]
    let footer = BarLinesLayout.lines(slots, width: 358, gap: 8, isFooter: true)

    XCTAssertEqual(footer.map { $0.map(\.0) }, [[1], [0]])
    XCTAssertEqual(footer.map { $0.map(\.1) }, [[358], [358]])
  }

  func testATaskBarInASheetKeepsItsRowUnderItsWayBack() {
    let slots = [
      Slot(oneLine: 44, isGlyph: true, isWayBack: true), Slot(oneLine: 135),
      Slot(oneLine: 90, isMain: true),
    ]

    XCTAssertEqual(
      BarLinesLayout.lines(slots, width: 358, gap: 8, isFooter: true).map { $0.map(\.0) },
      [[1], [0, 2]])
  }

  func testAWideSheetsFooterKeepsItsAnswersInARowEndingWithTheMainOne() {
    let slots = [Slot(oneLine: 80), Slot(oneLine: 130, isMain: true)]

    XCTAssertEqual(
      BarLinesLayout.lines(slots, width: 700, gap: 8, isWide: true, isFooter: true)
        .map { $0.map(\.0) },
      [[0, 1]])
  }

  func testARowInsideAWideBarAsksForRoomThatKeepsItsMainLabelWhole() {
    // Explain's Continue and the buddy's ask on iPad, at 2 pixels a point.
    let width = BarLinesLayout.oneLineWidth([111.3, 44.1], gap: 8, scale: 2)
    let slots = [Slot(oneLine: 111.3, isMain: true), Slot(oneLine: 44.1, isGlyph: true)]

    for isWide in [false, true] {
      XCTAssertEqual(widths(slots, width: width, isWide: isWide, scale: 2), [[111.5, 44.5]])
    }
  }
}
