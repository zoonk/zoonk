import XCTest

@testable import ZoonkCore

final class BoardFieldsTests: XCTestCase {
  func testAnOrderThatFinishesEarlyDoesNotGiveItsShareToAnotherUntilTomorrow() throws {
    let data = Data(
      #"""
      {"capacity":6,"days":5,"limits":{"high":6,"low":2},
       "columns":{"active":"Doing","done":"Done","waiting":"To do"},
       "cards":[{"label":"Invitations","work":4},{"label":"Posters","work":6},
         {"label":"Badges","work":6},{"label":"Flyers","work":9},
         {"label":"Signs","work":8},{"label":"Tickets","work":8}]}
      """#.utf8)
    guard case .run(let board) = try JSONDecoder().decode(BoardFields.self, from: data) else {
      return XCTFail("Expected a run")
    }
    var answer: ActivityAnswer?
    for _ in 0..<5 { answer = board.advance(answer) }
    let completed = try XCTUnwrap(answer)
    XCTAssertEqual(board.read(completed)?.done, [0])
    answer = board.retry(completed)
    XCTAssertEqual(answer?.positions, ["limit": 2, "day": 0, "previous": 6])
    XCTAssertEqual(board.changeLimit(try XCTUnwrap(board.read(answer))), completed)
    for _ in 0..<3 { answer = board.advance(answer) }
    let third = try XCTUnwrap(board.read(answer))
    XCTAssertEqual(third.progress, [1, 1, 0.5, 1.0 / 3, 0, 0])
    XCTAssertNil(board.changeLimit(third))
    for _ in 0..<2 { answer = board.advance(answer) }
    let last = try XCTUnwrap(board.read(answer))
    XCTAssertEqual(last.done, [0, 1, 2, 3])
    XCTAssertEqual(last.previous, 6)
    XCTAssertNil(board.changeLimit(last))
    XCTAssertNil(board.advance(answer))
    for invalid in [
      ["day": 5.5, "limit": 2], ["day": 5, "limit": 3], ["day": 5, "limit": 2, "previous": 2],
      ["day": 5, "limit": 2, "unused": 1],
    ] {
      XCTAssertFalse(board.complete(.controls(invalid)))
    }
  }
}
