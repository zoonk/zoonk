import Foundation
import XCTest

@testable import Zoonk

final class StoryEarnedTests: XCTestCase {
  func testDismissingTheLastOfferReturnsToTheLastEarnedScreenSilently() {
    let ending = Story.Position(index: 1, arrives: true)

    XCTAssertEqual(ending.limited(to: 0), Story.Position(index: 0, arrives: false))
  }

  /// A result with a page of its own (a mock, a call, a test-out) shows the Brain Power total
  /// under its level, as a lesson's story does, from the total the result carries.
  func testALevelReachedOnAResultsOwnPageCarriesItsBrainPower() throws {
    let day = try JSONDecoder().decode(
      DayResult.self,
      from: Data(
        """
        {"ceremony": null, "certificates": [], "missionMoment": null,
         "reached": {"energy": null, "level": {"brainPower": 3501, "color": "yellow", "level": 3}}}
        """.utf8))

    let beats = StoryBeat.earned(from: day, id: "mock:1")

    guard case .level(let level) = try XCTUnwrap(beats.first) else {
      return XCTFail("The level reached isn't the result's first beat")
    }
    XCTAssertEqual(level.brainPower, 3501)
    XCTAssertEqual(level.level, 3)
  }
}
