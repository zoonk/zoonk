import XCTest

@testable import Zoonk

final class ErrorReportingTests: XCTestCase {
  /// A report names its account, so a path a learner typed into must never reach it.
  func testARequestKeepsOnlyItsOrigin() {
    XCTAssertEqual(
      ErrorReporting.origins(
        in: "GET https://api.zoonk.com/v1/usernames/ana_typed/availability?q=1#top"),
      "GET https://api.zoonk.com")
    XCTAssertEqual(
      ErrorReporting.origins(in: "https://files.example.com:8443/clip.mp3?signature=secret"),
      "https://files.example.com:8443")
    XCTAssertEqual(ErrorReporting.origins(in: "http.client"), "http.client")
  }
}
