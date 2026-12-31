import XCTest

@testable import Zoonk

final class WaitEstimateTests: XCTestCase {
  func testAWaitPastItsUsualTimeShowsNoTimeThoughTheRingStillHasSomeLeft() {
    let since = Date(timeIntervalSince1970: 1_000)
    let seconds = 120.0
    let late = since.addingTimeInterval(130)
    let ring = WaitEstimate.share(since: since, seconds: seconds, at: late)

    XCTAssertEqual(
      WaitEstimate.minutesLeft(
        seconds: seconds, share: 0.1, since: since, at: since.addingTimeInterval(10)), 2)
    XCTAssertNotNil(
      WaitEstimate.minutesLeft(seconds: seconds, share: ring, since: .distantFuture, at: late),
      "the ring alone would still say about 1 min")
    XCTAssertNil(WaitEstimate.minutesLeft(seconds: seconds, share: ring, since: since, at: late))
  }

  func testAWaitInsideItsUsualTimeNeverSaysItIsLateHoweverFullItsRingIs() {
    let since = Date(timeIntervalSince1970: 1_000)

    XCTAssertEqual(
      WaitEstimate.minutesLeft(
        seconds: 60, share: 0.95, since: since, at: since.addingTimeInterval(50)), 1)
  }
}
