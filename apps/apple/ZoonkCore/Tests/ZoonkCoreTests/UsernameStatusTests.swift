import XCTest

@testable import ZoonkCore

final class UsernameStatusTests: XCTestCase {
  func testAnotherUsernameIsCheckingUntilItsOwnAnswerArrives() {
    let earlier = UsernameCheck(username: "ana_b", status: .available)

    XCTAssertEqual(UsernameStatus.of("ana_bc", current: "ana", check: nil), .checking)
    XCTAssertEqual(UsernameStatus.of("ana_bc", current: "ana", check: earlier), .checking)
    XCTAssertEqual(UsernameStatus.of("ana_b", current: "ana", check: earlier), .available)
    XCTAssertEqual(
      UsernameStatus.of(
        "bob", current: "ana", check: UsernameCheck(username: "bob", status: .taken)),
      .taken)
  }
}
