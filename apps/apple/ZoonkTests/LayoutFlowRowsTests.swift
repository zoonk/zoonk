#if DEBUG
  import XCTest

  @testable import Zoonk

  final class LayoutFlowRowsTests: XCTestCase {
    func testStaticRowReportsItsPaddedFrameInsideItsOwnBlock() {
      let block = UUID()
      let first = UUID()
      let second = UUID()
      let frame = CGRect(x: 30, y: 538, width: 342, height: 40.33)
      let next = frame.offsetBy(dx: 0, dy: 40.67)
      let rows = LayoutFlowRows(rows: [
        first: .init(kind: .flowRow, order: 0, block: block, frame: frame),
        second: .init(kind: .flowRow, order: 1, block: block, frame: next),
        UUID(): .init(kind: .flowRow, order: 2, block: UUID(), frame: frame),
      ])
      let review = LayoutRegistry.Record(
        kind: .row(.listGroup), order: 3, block: block, frame: frame.insetBy(dx: 0, dy: 11))
      let lesson = LayoutRegistry.Record(
        kind: .row(.listGroup), order: 4, block: block, flowRow: second,
        frame: next.insetBy(dx: 0, dy: 11))

      XCTAssertEqual(rows.enclosing(review)?.id, first)
      XCTAssertEqual(rows.enclosing(review)?.frame, frame)
      XCTAssertEqual(rows.enclosing(lesson)?.id, second)
      XCTAssertEqual(rows.enclosing(lesson)?.frame, next)
    }
  }
#endif
