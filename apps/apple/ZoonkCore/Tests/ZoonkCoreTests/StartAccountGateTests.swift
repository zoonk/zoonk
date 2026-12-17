import XCTest

@testable import ZoonkCore

final class StartAccountGateTests: XCTestCase {
  func testAGuestWhoSignsUpFromTheGateGetsTheBox() {
    let gate = StartAccountGate.shown(nil, reading: true)
    let signingIn = StartAccountGate.shown(gate, reading: nil)

    XCTAssertNil(signingIn)
    XCTAssertEqual(StartAccountGate.shown(signingIn, reading: false), false)
  }

  func testTheGoalAGuestMakesOnStartNeverTurnsItIntoTheGate() {
    let box = StartAccountGate.shown(nil, reading: false)

    XCTAssertEqual(StartAccountGate.shown(box, reading: true), false)
  }
}
