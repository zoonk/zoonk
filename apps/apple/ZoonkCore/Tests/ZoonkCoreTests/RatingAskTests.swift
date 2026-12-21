import XCTest

@testable import ZoonkCore

/// A learner asked too often for a rating is nagged; one never asked leaves the app unrated.
final class RatingAskTests: XCTestCase {
  private let start = Date(timeIntervalSince1970: 1_800_000_000)

  func testAsksAfterALessonOnASecondDayOnly() {
    var ask = RatingAsk()

    XCTAssertFalse(ask.lessonFinished(on: "2026-12-20", at: start, version: "1.0"))
    XCTAssertFalse(ask.lessonFinished(on: "2026-12-20", at: start, version: "1.0"))
    XCTAssertTrue(ask.lessonFinished(on: "2026-12-21", at: start, version: "1.0"))
  }

  func testAsksAgainOnlyForANewVersionAfterTheQuietDays() {
    var ask = RatingAsk(firstLessonDay: "2026-12-20")
    ask.asked(at: start, version: "1.0")
    let quietDays = TimeInterval(RatingAsk.quietDays) * 86_400

    XCTAssertFalse(ask.lessonFinished(on: "2026-12-22", at: start + 86_400, version: "1.0"))
    XCTAssertFalse(ask.lessonFinished(on: "2027-06-01", at: start + quietDays, version: "1.0"))
    XCTAssertFalse(ask.lessonFinished(on: "2027-01-02", at: start + 86_400 * 10, version: "1.1"))
    XCTAssertTrue(ask.lessonFinished(on: "2027-06-01", at: start + quietDays, version: "1.1"))
  }
}
